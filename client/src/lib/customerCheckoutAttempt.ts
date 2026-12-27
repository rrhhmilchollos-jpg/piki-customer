import { hasApprovedCashWithoutCard, hasPersistedCustomerOrderId, hasVerifiedPayment, isTerminalCustomerCheckout, type CanonicalCustomerOrderPayment } from "./checkoutSafety";
import { validGuestToken } from "./guestOrderAccess";

export const CUSTOMER_CHECKOUT_ATTEMPT_STORAGE_KEY = "piki-customer-checkout-attempt-v1";
const MAX_STORED_LENGTH = 256_000;
const KEY_PATTERN = /^[A-Za-z0-9_-]{32,128}$/;
type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export type CustomerCheckoutAttemptScope = "guest" | `account:${string}`;
export type CheckoutAttemptPersistence = "durable" | "memory";
export type CustomerCheckoutAttempt<T extends object = Record<string, unknown>> = {
  scope: CustomerCheckoutAttemptScope;
  idempotencyKey: string;
  payload: T & { idempotencyKey: string };
};
type StoredAttempt = CustomerCheckoutAttempt & { version: 1; orderId?: string; createdAt?: number };
type BlockReason = "invalid_scope" | "invalid_payload" | "invalid_storage" | "intent_changed" | "secure_random_unavailable" | "attempt_mismatch" | "unverified_completion" | "storage_error";
export type CheckoutAttemptResult<T extends object> =
  | { status: "prepared" | "reused"; attempt: CustomerCheckoutAttempt<T>; persistence: CheckoutAttemptPersistence }
  | { status: "blocked"; reason: BlockReason };
export type CheckoutAttemptLifecycleResult =
  | { status: "preserved"; persistence: CheckoutAttemptPersistence }
  | { status: "completed" }
  | { status: "blocked"; reason: BlockReason };
export type CheckoutAttemptCompletion = {
  /** Respuesta canónica y comprobada en el scope actual; nunca parámetros de una URL. */
  verified: boolean;
  order: CanonicalCustomerOrderPayment;
  /** Para invitados: true SOLO después de saveGuestOrderAccess(...) === true. */
  guestAccessSaved?: boolean;
  guestAccess?: { id: string; guestToken: string } | null;
};

/** Usar el ID de la cuenta verificada, no un email, token ni epoch efímero. */
export function customerCheckoutAttemptScope(accountId: string | number | null): CustomerCheckoutAttemptScope {
  return accountId === null ? "guest" : `account:${String(accountId)}`;
}
function validScope(scope: unknown): scope is CustomerCheckoutAttemptScope {
  return scope === "guest" || (typeof scope === "string" && /^account:[A-Za-z0-9_-]{1,128}$/.test(scope));
}
function sessionStorage(): StorageLike | null {
  try { return typeof window === "undefined" ? null : window.sessionStorage; } catch { return null; }
}
function durableStorage(): StorageLike | null {
  try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; }
}
function secureKey(): string {
  const crypto = globalThis.crypto;
  if (typeof crypto?.randomUUID === "function") return crypto.randomUUID();
  if (typeof crypto?.getRandomValues !== "function") throw new Error("Sin aleatoriedad segura");
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, "0")).join("");
}
function plain(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value)
    && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
}
const SENSITIVE_FIELDS = new Set(["cardNumber", "cardPan", "pan", "cvc", "cvv", "securityCode", "guestToken", "accessToken", "sessionToken", "password"]);
function containsSensitiveField(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(containsSensitiveField);
  if (!plain(value)) return false;
  return Object.entries(value).some(([key, entry]) => SENSITIVE_FIELDS.has(key) || containsSensitiveField(entry));
}
/** Snapshot del transporte JSON: permite undefined SOLO en propiedades omitidas por JSON. */
function snapshot(value: unknown): Record<string, unknown> | null {
  let remaining = 12_000;
  function visit(item: unknown, depth: number): boolean {
    if (--remaining < 0 || depth > 32) return false;
    if (item === null || typeof item === "string" || typeof item === "boolean") return true;
    if (typeof item === "number") return Number.isFinite(item);
    if (Array.isArray(item)) return item.every(entry => visit(entry, depth + 1));
    if (!plain(item)) return false;
    return Object.getOwnPropertySymbols(item).length === 0 && Object.values(Object.getOwnPropertyDescriptors(item)).every(descriptor =>
      "value" in descriptor && (descriptor.value === undefined || visit(descriptor.value, depth + 1)));
  }
  try {
    if (!plain(value) || !visit(value, 0)) return null;
    const raw = JSON.stringify(value);
    const result = raw.length <= MAX_STORED_LENGTH ? JSON.parse(raw) : null;
    return result && !containsSensitiveField(result) ? result : null;
  } catch { return null; }
}
function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (plain(value)) return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${stable(value[key])}`).join(",")}}`;
  return JSON.stringify(value);
}
function intent(payload: Record<string, unknown>): string {
  const { expectation: _expectation, idempotencyKey: _key, ...commercial } = payload;
  return stable(commercial);
}
function parse(raw: string, scope: CustomerCheckoutAttemptScope): StoredAttempt | null {
  try {
    if (!raw || raw.length > MAX_STORED_LENGTH) return null;
    const data = JSON.parse(raw);
    if (!plain(data) || data.version !== 1 || data.scope !== scope || typeof data.idempotencyKey !== "string"
      || !KEY_PATTERN.test(data.idempotencyKey) || Object.keys(data).some(key => !["version", "scope", "idempotencyKey", "payload", "orderId", "createdAt"].includes(key)) || (data.createdAt !== undefined && !Number.isFinite(data.createdAt))) return null;
    const payload = snapshot(data.payload);
    if (!payload || payload.idempotencyKey !== data.idempotencyKey || (data.orderId !== undefined && !hasPersistedCustomerOrderId(data.orderId))) return null;
    return { version: 1, scope, idempotencyKey: data.idempotencyKey, payload: payload as StoredAttempt["payload"], ...(data.orderId ? { orderId: data.orderId as string } : {}), ...(Number.isFinite(data.createdAt) ? { createdAt: data.createdAt as number } : {}) };
  } catch { return null; }
}
function canonicalRecord(record: StoredAttempt): StoredAttempt {
  return { version: record.version, scope: record.scope, idempotencyKey: record.idempotencyKey, payload: record.payload, ...(record.orderId ? { orderId: record.orderId } : {}), ...(record.createdAt !== undefined ? { createdAt: record.createdAt } : {}) };
}
function storedJson(record: StoredAttempt): string { return JSON.stringify(canonicalRecord(record)); }
function publicAttempt<T extends object>(record: StoredAttempt): CustomerCheckoutAttempt<T> {
  // No se comparte la referencia interna: el consumidor no puede cambiar el próximo retry.
  return { scope: record.scope, idempotencyKey: record.idempotencyKey, payload: JSON.parse(JSON.stringify(record.payload)) };
}

/**
 * Una instancia por pestaña. El singleton exportado es la integración normal.
 * localStorage sobrevive recargas y reinicios. Los tokens de invitado y tarjetas no
 * se copian aquí. Sin storage persistente se bloquea el inicio de otro pago; la copia
 * de memoria solo permite revisar el intento actual, nunca prometer durabilidad.
 * No caducan intentos pendientes: perder una respuesta NO prueba que el pedido no exista.
 */
export function createCustomerCheckoutAttemptStore(options: {
  storage?: StorageLike | null | (() => StorageLike | null);
  randomKey?: () => string;
} = {}) {
  const memory = new Map<CustomerCheckoutAttemptScope, { record: StoredAttempt; persisted: boolean }>();
  const corrupt = new Set<CustomerCheckoutAttemptScope>();
  const storage = () => {
    try { return typeof options.storage === "function" ? options.storage() : options.storage === undefined ? durableStorage() : options.storage; } catch { return null; }
  };
  const storageKey = (scope: CustomerCheckoutAttemptScope) => `${CUSTOMER_CHECKOUT_ATTEMPT_STORAGE_KEY}:${scope}`;
  function load(scope: CustomerCheckoutAttemptScope) {
    if (corrupt.has(scope)) return { invalid: true } as const;
    const known = memory.get(scope);
    const store = storage();
    if (store) {
      try {
        let raw = store.getItem(storageKey(scope));
        let migrated = false;
        if (raw === null) {
          const legacy = sessionStorage();
          if (legacy && legacy !== store) raw = legacy.getItem(storageKey(scope));
          migrated = raw !== null;
        }
        if (raw !== null) {
          const record = parse(raw, scope);
          if (!record || (known && (known.record.idempotencyKey !== record.idempotencyKey
            || stable(known.record.payload) !== stable(record.payload)
            || (known.record.orderId && record.orderId && known.record.orderId !== record.orderId)))) {
            corrupt.add(scope);
            return { invalid: true } as const;
          }
          // Una escritura fallida de orderId puede dejar la copia anterior en storage.
          const merged = known?.record.orderId && !record.orderId ? known.record : record;
          const persistence = migrated ? persist(merged) : merged === record ? "durable" : "memory";
          if (!migrated) memory.set(scope, { record: merged, persisted: true });
          if (migrated && persistence === "durable") {
            try { sessionStorage()?.removeItem(storageKey(scope)); } catch { /* La copia local ya es válida. */ }
          }
          return { record: memory.get(scope)!.record, persistence };
        }
      } catch { /* Lectura bloqueada: conservar el mismo intento en esta pestaña. */ }
    }
    return { record: known?.record, persistence: "memory" as const };
  }
  function persist(record: StoredAttempt): CheckoutAttemptPersistence {
    const previous = memory.get(record.scope);
    memory.set(record.scope, { record, persisted: previous?.persisted ?? false });
    const store = storage();
    if (store) {
      // Incluso una escritura que lanza podría haber llegado al almacenamiento.
      memory.set(record.scope, { record, persisted: true });
      try {
        store.setItem(storageKey(record.scope), storedJson(record));
        // Algunos WebViews ignoran escrituras sin lanzar excepción.
        if (store.getItem(storageKey(record.scope)) === storedJson(record)) {
          memory.set(record.scope, { record, persisted: true });
          return "durable";
        }
      } catch { /* Sin storage: no rotar nunca la clave de memoria. */ }
    }
    return "memory";
  }
  function matching(attempt: CustomerCheckoutAttempt) {
    if (!attempt || !validScope(attempt.scope)) return null;
    const loaded = load(attempt.scope);
    if (loaded.invalid || !loaded.record || loaded.record.idempotencyKey !== attempt.idempotencyKey) return null;
    const payload = snapshot(attempt.payload);
    return payload && stable(payload) === stable(loaded.record.payload) ? loaded : null;
  }
  return {
    /** Un timeout sin orderId también es pendiente. Lecturas desconocidas fallan cerrado. */
    hasPending(scope: CustomerCheckoutAttemptScope): boolean {
      if (!validScope(scope)) return true;
      const loaded = load(scope);
      if (loaded.invalid || loaded.record) return true;
      const store = storage();
      if (!store) return true;
      try { return store.getItem(storageKey(scope)) !== null; } catch { return true; }
    },
    /** Solo devuelve una referencia de este scope, sin el snapshot comercial ni tokens. */
    resume(scope: CustomerCheckoutAttemptScope): { orderId: string | null; persistence: CheckoutAttemptPersistence } {
      const loaded = validScope(scope) && !corrupt.has(scope) ? load(scope) : null;
      return {
        orderId: loaded && "record" in loaded && loaded.record?.orderId ? loaded.record.orderId : null,
        persistence: loaded && "persistence" in loaded && (loaded.persistence === "durable" || loaded.persistence === "memory") ? loaded.persistence : "memory",
      };
    },
    forOrder(scope: CustomerCheckoutAttemptScope, orderId: string): CustomerCheckoutAttempt | null {
      if (!validScope(scope) || !hasPersistedCustomerOrderId(orderId)) return null;
      const loaded = load(scope);
      return loaded.record?.orderId === orderId ? publicAttempt(loaded.record) : null;
    },
    prepare<T extends object>(scope: CustomerCheckoutAttemptScope, payload: T): CheckoutAttemptResult<T> {
      if (!validScope(scope)) return { status: "blocked", reason: "invalid_scope" };
      const clean = snapshot(payload);
      if (!clean || Object.hasOwn(clean, "idempotencyKey")) return { status: "blocked", reason: "invalid_payload" };
      const loaded = load(scope);
      if (loaded.invalid) return { status: "blocked", reason: "invalid_storage" };
      if (loaded.record) {
        if (intent(loaded.record.payload) !== intent(clean)) return { status: "blocked", reason: "intent_changed" };
        return { status: "reused", attempt: publicAttempt<T>(loaded.record), persistence: loaded.persistence };
      }
      let key: string;
      try { key = (options.randomKey ?? secureKey)(); } catch { return { status: "blocked", reason: "secure_random_unavailable" }; }
      if (typeof key !== "string" || !KEY_PATTERN.test(key)) return { status: "blocked", reason: "secure_random_unavailable" };
      const record: StoredAttempt = canonicalRecord({ version: 1, scope, idempotencyKey: key, payload: { ...clean, idempotencyKey: key }, createdAt: Date.now() });
      if (JSON.stringify(record).length > MAX_STORED_LENGTH) return { status: "blocked", reason: "invalid_payload" };
      const persistence = persist(record);
      return { status: "prepared", attempt: publicAttempt<T>(record), persistence };
    },
    /** Llamar también ante errores, respuesta perdida, URL online o estado incierto. Nunca borra nada. */
    preserve(attempt: CustomerCheckoutAttempt, order?: CanonicalCustomerOrderPayment): CheckoutAttemptLifecycleResult {
      const loaded = matching(attempt);
      if (!loaded?.record) return { status: "blocked", reason: "attempt_mismatch" };
      const id = order?.orderId ?? order?.id;
      if (order && (!hasPersistedCustomerOrderId(id) || (loaded.record.orderId && loaded.record.orderId !== id))) return { status: "blocked", reason: "attempt_mismatch" };
      const record: StoredAttempt = id ? canonicalRecord({ ...loaded.record, orderId: id as string }) : loaded.record;
      return { status: "preserved", persistence: persist(record) };
    },
    /** Solo metadata de error de la API central; nunca texto, URL o un timeout. */
    /** Reemplaza un intento NUNCA enviado cuyo contenido cambió (p. ej. el cliente edita método o datos
     * tras un intento fallido). Un intento con pedido asociado nunca se reemplaza. Solo tras la gracia. */
    replaceUnsubmitted<T extends object>(scope: CustomerCheckoutAttemptScope, payload: T, options: { maxAgeMs?: number } = {}): CheckoutAttemptResult<T> {
      if (!validScope(scope)) return { status: "blocked", reason: "invalid_scope" };
      const loaded = load(scope);
      if (!loaded || loaded.invalid || !loaded.record) return tabAttempts.prepare(scope, payload);
      if (loaded.record.orderId) return { status: "blocked", reason: "intent_changed" };
      if (loaded.record.createdAt !== undefined && Date.now() - loaded.record.createdAt < (options.maxAgeMs ?? 90_000)) return { status: "blocked", reason: "intent_changed" };
      const store = storage();
      if (store) {
        try { store.removeItem(storageKey(scope)); if (store.getItem(storageKey(scope)) !== null) return { status: "blocked", reason: "storage_error" }; } catch { return { status: "blocked", reason: "storage_error" }; }
      } else if (memory.get(scope)?.persisted) return { status: "blocked", reason: "storage_error" };
      memory.delete(scope);
      return tabAttempts.prepare(scope, payload);
    },
    rejectNotCreated(attempt: CustomerCheckoutAttempt, metadata: { checkoutNotCreated?: unknown } | null): CheckoutAttemptLifecycleResult {
      const loaded = matching(attempt);
      if (!loaded?.record || loaded.record.orderId || metadata?.checkoutNotCreated !== true) return { status: "blocked", reason: "unverified_completion" };
      const store = storage();
      if (store) {
        try {
          store.removeItem(storageKey(attempt.scope));
          if (store.getItem(storageKey(attempt.scope)) !== null) return { status: "blocked", reason: "storage_error" };
        } catch { return { status: "blocked", reason: "storage_error" }; }
      } else if (memory.get(attempt.scope)?.persisted) return { status: "blocked", reason: "storage_error" };
      memory.delete(attempt.scope);
      return { status: "completed" };
    },
    /** Solo retira ESTE intento; nunca cesta, acceso invitado ni otras claves de storage. */
    complete(attempt: CustomerCheckoutAttempt, completion: CheckoutAttemptCompletion): CheckoutAttemptLifecycleResult {
      const loaded = matching(attempt);
      if (!loaded?.record) return { status: "blocked", reason: "attempt_mismatch" };
      const { order } = completion;
      const id = order?.orderId ?? order?.id;
      const method = loaded.record.payload.paymentMethod;
      const guestSaved = attempt.scope !== "guest" || (completion.guestAccessSaved === true && completion.guestAccess?.id === id && validGuestToken(completion.guestAccess?.guestToken));
      if (completion.verified !== true || !hasPersistedCustomerOrderId(id) || (loaded.record.orderId && loaded.record.orderId !== id) || !guestSaved) return { status: "blocked", reason: "unverified_completion" };
      // Un fallo/cancelación canónico puede cerrar un intento sin borrar la cesta.
      // «authorized», success en URL y errores de transporte siguen siendo ambiguos.
      const terminalFailure = isTerminalCustomerCheckout(order) && !hasVerifiedPayment(order.paymentState)
        && order.paymentState !== "paid" && order.paymentState !== "refunded";
      const final = terminalFailure || (method === "cash" ? hasApprovedCashWithoutCard(order)
        : (method === "stripe" || method === "bizum") && order?.paymentMethod === method && order?.paymentState === "paid");
      if (!final) return { status: "blocked", reason: "unverified_completion" };
      const store = storage();
      if (store) {
        try {
          store.removeItem(storageKey(attempt.scope));
          if (store.getItem(storageKey(attempt.scope)) !== null) return { status: "blocked", reason: "storage_error" };
        } catch { return { status: "blocked", reason: "storage_error" }; }
      } else if (memory.get(attempt.scope)?.persisted) {
        return { status: "blocked", reason: "storage_error" };
      }
      memory.delete(attempt.scope);
      return { status: "completed" };
    },
  };
}
const tabAttempts = createCustomerCheckoutAttemptStore();
export const prepareCustomerCheckoutAttempt = tabAttempts.prepare;
export const preserveCustomerCheckoutAttempt = tabAttempts.preserve;
export const resumeCustomerCheckoutAttempt = tabAttempts.resume;
export const completeCustomerCheckoutAttempt = tabAttempts.complete;
export const customerCheckoutAttemptForOrder = tabAttempts.forOrder;
export const rejectUncreatedCustomerCheckoutAttempt = tabAttempts.rejectNotCreated;
export const replaceUnsubmittedCustomerCheckoutAttempt = tabAttempts.replaceUnsubmitted;
export const hasPendingCustomerCheckoutAttempt = tabAttempts.hasPending;
