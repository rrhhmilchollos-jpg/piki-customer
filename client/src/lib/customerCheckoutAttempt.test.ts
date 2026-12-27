import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import {
  CUSTOMER_CHECKOUT_ATTEMPT_STORAGE_KEY,
  createCustomerCheckoutAttemptStore,
  customerCheckoutAttemptScope,
  type CheckoutAttemptResult,
  type CustomerCheckoutAttempt,
} from "./customerCheckoutAttempt";

const key = "00000000-0000-4000-8000-000000000001";
const secondKey = "00000000-0000-4000-8000-000000000002";
const guestToken = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopq";
const guestStorageKey = `${CUSTOMER_CHECKOUT_ATTEMPT_STORAGE_KEY}:guest`;
function fakeStorage() {
  const values = new Map<string, string>();
  return {
    values,
    getItem: vi.fn((name: string) => values.get(name) ?? null),
    setItem: vi.fn((name: string, value: string) => { values.set(name, value); }),
    removeItem: vi.fn((name: string) => { values.delete(name); }),
  };
}
function payload() {
  return {
    restaurantId: "r", items: [{ id: "p", quantity: 1, selections: [{ groupId: "g", optionIds: ["o"] }] }],
    address: "Calle prueba 1", deliveryLocation: { latitude: 38.99, longitude: -0.5 }, deliveryNote: "Portal A",
    recipientName: "Ana", recipientPhone: "+34600000000", customerEmail: "ana@example.test",
    paymentMethod: "stripe", paymentPreference: "card", total: 13.49, origin: "https://example.test",
    expectation: { quoteToken: "original", totalCents: 1349, expiresAt: 100 },
  };
}
function ready<T extends object>(result: CheckoutAttemptResult<T>): CustomerCheckoutAttempt<T> {
  if (result.status === "blocked") throw new Error(`Intento bloqueado: ${result.reason}`);
  return result.attempt;
}
function fixture(storage: ReturnType<typeof fakeStorage> | null = fakeStorage()) {
  const randomKey = vi.fn().mockReturnValueOnce(key).mockReturnValue(secondKey);
  const attempts = createCustomerCheckoutAttemptStore({ storage, randomKey });
  return { storage, randomKey, attempts };
}
function browserFixture() {
  const storage = fakeStorage(); const legacy = fakeStorage();
  vi.stubGlobal("window", { localStorage: storage, sessionStorage: legacy });
  const randomKey = vi.fn().mockReturnValueOnce(key).mockReturnValue(secondKey);
  return { storage, legacy, randomKey, attempts: createCustomerCheckoutAttemptStore({ randomKey }) };
}
const paid = { orderId: "canonical-order", paymentMethod: "stripe", paymentState: "paid" };
const guestAccess = { id: paid.orderId, guestToken };
afterEach(() => vi.unstubAllGlobals());

describe("protección de cambio de cesta con intento pendiente", () => {
  it("no bloquea al invitado sin intento y no crea claves al consultar", () => {
    const f = fixture();
    expect(f.attempts.hasPending("guest")).toBe(false);
    expect(f.randomKey).not.toHaveBeenCalled(); expect(f.storage!.setItem).not.toHaveBeenCalled();
  });
  it("un intento sin orderId sigue pendiente tras recarga y no contamina otra cuenta", () => {
    const f = fixture(); ready(f.attempts.prepare("guest", payload()));
    const reloaded = createCustomerCheckoutAttemptStore({ storage: f.storage });
    for (const store of [f.attempts, reloaded]) {
      expect(store.resume("guest").orderId).toBeNull();
      expect(store.hasPending("guest")).toBe(true);
      expect(store.hasPending("account:A")).toBe(false);
    }
    expect(f.storage!.removeItem).not.toHaveBeenCalled(); expect(f.randomKey).toHaveBeenCalledOnce();
  });
  it("solo un rechazo canónico explícito que se retira durablemente desbloquea ese intento", () => {
    const f = fixture(); const attempt = ready(f.attempts.prepare("guest", payload()));
    f.attempts.rejectNotCreated(attempt, { checkoutNotCreated: false });
    expect(f.attempts.hasPending("guest")).toBe(true);
    expect(f.attempts.rejectNotCreated(attempt, { checkoutNotCreated: true }).status).toBe("completed");
    expect(f.attempts.hasPending("guest")).toBe(false);
  });
  it.each(["absent", "read error", "corrupt"])("storage desconocido %s bloquea sustitución sin borrarlo", failure => {
    const f = fixture(failure === "absent" ? null : fakeStorage());
    if (failure === "read error") f.storage!.getItem.mockImplementation(() => { throw new Error("blocked"); });
    if (failure === "corrupt") f.storage!.setItem(guestStorageKey, "{}");
    expect(f.attempts.hasPending("guest")).toBe(true);
    expect(f.randomKey).not.toHaveBeenCalled();
    if (f.storage) expect(f.storage.removeItem).not.toHaveBeenCalled();
  });
});

describe("intento checkout idempotente: snapshot original y scope", () => {
  it.each([undefined, null, {}, { checkoutNotCreated: undefined }, { checkoutNotCreated: "true" }, { checkoutNotCreated: false }])("metadata ausente o no booleana true nunca retira el intento: %j", metadata => {
    const f = fixture(); const attempt = ready(f.attempts.prepare("guest", payload()));
    const stored = f.storage!.getItem(guestStorageKey);
    expect(f.attempts.rejectNotCreated(attempt, metadata!)).toEqual({ status: "blocked", reason: "unverified_completion" });
    expect(f.storage!.getItem(guestStorageKey)).toBe(stored);
    expect(f.storage!.removeItem).not.toHaveBeenCalled();
    const reloaded = createCustomerCheckoutAttemptStore({ storage: f.storage, randomKey: f.randomKey });
    for (const store of [f.attempts, reloaded]) {
      expect(ready(store.prepare("guest", { ...payload(), expectation: { ...payload().expectation, quoteToken: "renovado" } }))).toStrictEqual(attempt);
    }
    expect(f.randomKey).toHaveBeenCalledOnce();
  });
  it("true sin pedido retira solo ese scope y permite otra clave con cotización e importe nuevos", () => {
    const f = fixture(); const attempt = ready(f.attempts.prepare("guest", payload()));
    const account = ready(f.attempts.prepare("account:A", payload()));
    f.storage!.setItem("piki-basket-v1", "cesta"); f.storage!.setItem("piki-guest-order-v1", "acceso");
    expect(f.attempts.rejectNotCreated(attempt, { checkoutNotCreated: true })).toEqual({ status: "completed" });
    expect(f.storage!.removeItem).toHaveBeenCalledExactlyOnceWith(guestStorageKey);
    expect(f.storage!.getItem(guestStorageKey)).toBeNull();
    expect(f.storage!.getItem("piki-basket-v1")).toBe("cesta"); expect(f.storage!.getItem("piki-guest-order-v1")).toBe("acceso");
    expect(ready(f.attempts.prepare("account:A", payload()))).toStrictEqual(account);
    const input = { ...payload(), total: 14.49, expectation: { ...payload().expectation, totalCents: 1449, quoteToken: "renovado" } };
    const next = f.attempts.prepare("guest", input);
    expect(next.status).toBe("prepared");
    expect(ready(next)).toMatchObject({ scope: "guest", idempotencyKey: secondKey, payload: { ...input, idempotencyKey: secondKey } });
    const reloaded = createCustomerCheckoutAttemptStore({ storage: f.storage, randomKey: f.randomKey });
    expect(ready(reloaded.prepare("guest", input))).toStrictEqual(ready(next));
    expect(f.randomKey).toHaveBeenCalledTimes(3);
  });
  it.each([false, true])("nunca descarta por rechazo un intento ligado a un pedido canónico, recarga=%s", reload => {
    const f = fixture(); const attempt = ready(f.attempts.prepare("guest", payload()));
    expect(f.attempts.preserve(attempt, paid).status).toBe("preserved");
    const stored = f.storage!.getItem(guestStorageKey);
    const store = reload ? createCustomerCheckoutAttemptStore({ storage: f.storage, randomKey: f.randomKey }) : f.attempts;
    expect(store.rejectNotCreated(attempt, { checkoutNotCreated: true })).toEqual({ status: "blocked", reason: "unverified_completion" });
    expect(store.forOrder("guest", paid.orderId)).toStrictEqual(attempt);
    expect(ready(store.prepare("guest", payload()))).toStrictEqual(attempt);
    expect(f.storage!.getItem(guestStorageKey)).toBe(stored);
    expect(f.storage!.removeItem).not.toHaveBeenCalled(); expect(f.randomKey).toHaveBeenCalledOnce();
  });
  it("recupera para completar tras recarga solo el pedido canónico ya asociado y su scope", () => {
    const f = fixture();
    const attempt = ready(f.attempts.prepare("guest", payload()));
    expect(f.attempts.forOrder("guest", paid.orderId)).toBeNull();
    f.attempts.preserve(attempt, paid);
    const reloaded = createCustomerCheckoutAttemptStore({ storage: f.storage });
    expect(reloaded.forOrder("guest", paid.orderId)).toStrictEqual(attempt);
    expect(reloaded.forOrder("guest", "other-order")).toBeNull();
    expect(reloaded.forOrder("account:A", paid.orderId)).toBeNull();
    expect(reloaded.complete(attempt, { verified: true, order: paid, guestAccessSaved: true, guestAccess }).status).toBe("completed");
    expect(reloaded.forOrder("guest", paid.orderId)).toBeNull();
  });
  it("persiste antes de devolver la solicitud y reusa exactamente clave y payload tras recargar", () => {
    const f = fixture(); const input = payload();
    const first = f.attempts.prepare("guest", input);
    expect(first.status).toBe("prepared");
    expect(first).toHaveProperty("persistence", "durable");
    const attempt = ready(first);
    expect(attempt.idempotencyKey).toMatch(/^[A-Za-z0-9_-]{32,128}$/);
    expect(attempt.payload).toStrictEqual({ ...input, idempotencyKey: key });
    expect(JSON.parse(f.storage!.getItem(guestStorageKey)!)).toMatchObject({ version: 1, scope: "guest", idempotencyKey: key, payload: attempt.payload });
    const reloadRandom = vi.fn(() => secondKey);
    const reloaded = createCustomerCheckoutAttemptStore({ storage: f.storage, randomKey: reloadRandom });
    const retry = reloaded.prepare("guest", { ...input, expectation: { ...input.expectation, quoteToken: "renovado", expiresAt: 999 } });
    expect(retry.status).toBe("reused");
    expect(ready(retry)).toStrictEqual(attempt);
    expect(reloadRandom).not.toHaveBeenCalled(); expect(f.randomKey).toHaveBeenCalledOnce();
  });
  it("recupera referencia y clave de localStorage tras recarga, sin crear otra solicitud", () => {
    const f = browserFixture(); const attempt = ready(f.attempts.prepare("account:A", payload()));
    expect(f.attempts.preserve(attempt, paid)).toEqual({ status: "preserved", persistence: "durable" });
    const reloadRandom = vi.fn(() => secondKey);
    const reloaded = createCustomerCheckoutAttemptStore({ randomKey: reloadRandom });
    expect(reloaded.resume("account:A")).toEqual({ orderId: paid.orderId, persistence: "durable" });
    expect(reloaded.resume("guest").orderId).toBeNull();
    expect(reloaded.forOrder("account:A", paid.orderId)).toStrictEqual(attempt);
    expect(ready(reloaded.prepare("account:A", { ...payload(), expectation: null }))).toStrictEqual(attempt);
    expect(reloadRandom).not.toHaveBeenCalled(); expect(f.randomKey).toHaveBeenCalledOnce();
    expect(f.storage.getItem(guestStorageKey)).toBeNull(); expect(f.legacy.values.size).toBe(0);
  });
  it("migra sessionStorage a localStorage conservando exactamente clave, pedido y payload", () => {
    const f = browserFixture(); const original = payload();
    const legacyAttempt = ready(createCustomerCheckoutAttemptStore({ storage: f.legacy, randomKey: () => key }).prepare("guest", original));
    createCustomerCheckoutAttemptStore({ storage: f.legacy }).preserve(legacyAttempt, paid);
    const legacyRaw = f.legacy.getItem(guestStorageKey);
    expect(f.attempts.resume("guest")).toEqual({ orderId: paid.orderId, persistence: "durable" });
    expect(f.storage.getItem(guestStorageKey)).toBe(legacyRaw);
    expect(f.legacy.getItem(guestStorageKey)).toBeNull();
    expect(ready(f.attempts.prepare("guest", original))).toStrictEqual(legacyAttempt);
    expect(f.randomKey).not.toHaveBeenCalled();
  });
  it("si localStorage está corrupto no sustituye por el intento antiguo ni genera otra clave", () => {
    const f = browserFixture(); f.storage.setItem(guestStorageKey, "{}");
    f.legacy.setItem(guestStorageKey, JSON.stringify({ version: 1, scope: "guest", idempotencyKey: key, payload: { ...payload(), idempotencyKey: key } }));
    expect(f.attempts.prepare("guest", payload())).toEqual({ status: "blocked", reason: "invalid_storage" });
    expect(f.storage.getItem(guestStorageKey)).toBe("{}"); expect(f.randomKey).not.toHaveBeenCalled();
  });
  it("si falla la migración conserva memoria y el legacy, nunca promete durabilidad", () => {
    const f = browserFixture(); const attempt = ready(createCustomerCheckoutAttemptStore({ storage: f.legacy, randomKey: () => key }).prepare("guest", payload()));
    createCustomerCheckoutAttemptStore({ storage: f.legacy }).preserve(attempt, paid);
    const legacyRaw = f.legacy.getItem(guestStorageKey);
    f.storage.setItem.mockImplementation(() => { throw new Error("quota"); });
    expect(f.attempts.resume("guest")).toEqual({ orderId: paid.orderId, persistence: "memory" });
    expect(f.legacy.getItem(guestStorageKey)).toBe(legacyRaw);
    expect(ready(f.attempts.prepare("guest", payload()))).toStrictEqual(attempt);
  });
  it("errores, respuesta perdida, transacción desconocida y URL online nunca rotan la clave", () => {
    const f = fixture(); const attempt = ready(f.attempts.prepare("guest", payload()));
    for (let retry = 0; retry < 4; retry++) {
      expect(f.attempts.preserve(attempt).status).toBe("preserved");
      expect(ready(f.attempts.prepare("guest", payload()))).toStrictEqual(attempt);
    }
    expect(f.randomKey).toHaveBeenCalledOnce(); expect(f.storage!.removeItem).not.toHaveBeenCalled();
  });
  it("el llamador no puede mutar el snapshot original ni alterar un retry cambiando el resultado", () => {
    const f = fixture(); const original = payload(); const expected = structuredClone(original);
    const attempt = ready(f.attempts.prepare("guest", original));
    original.items[0].quantity = 10;
    attempt.payload.items[0].quantity = 20; attempt.payload.expectation.quoteToken = "manipulado";
    const retry = ready(f.attempts.prepare("guest", expected));
    expect(retry.payload).toStrictEqual({ ...expected, idempotencyKey: key });
    expect(f.attempts.preserve(attempt)).toEqual({ status: "blocked", reason: "attempt_mismatch" });
  });
  it("compara objetos por contenido sin reordenar arrays ni normalizar datos comerciales", () => {
    const f = fixture(); const p = payload(); const first = ready(f.attempts.prepare("guest", p));
    const { recipientName, ...rest } = p;
    expect(ready(f.attempts.prepare("guest", { recipientName, ...rest }))).toStrictEqual(first);
    expect(f.attempts.prepare("guest", { ...p, recipientName: " Ana " })).toEqual({ status: "blocked", reason: "intent_changed" });
  });
  const changes = [
    { restaurantId: "other" }, { items: [{ id: "p", quantity: 2, selections: [] }] },
    { items: [{ id: "different", quantity: 1, selections: [] }] },
    { items: [{ id: "p", quantity: 1, selections: [{ groupId: "g", optionIds: ["other"] }] }] },
    { recipientName: "Otra" }, { recipientPhone: "+34600000001" }, { customerEmail: "otra@example.test" },
    { address: "Otra calle" }, { deliveryLocation: { latitude: 39, longitude: -0.5 } }, { deliveryNote: "Otro portal" },
    { paymentMethod: "bizum" }, { paymentPreference: "other" }, { total: 14 }, { origin: "https://other.test" },
    { scheduledFor: "2099-01-01" }, { campaign: "other" },
  ];
  it.each(changes)("bloquea intención comercial cambiada sin borrar ni generar clave: %j", change => {
    const f = fixture(); const first = ready(f.attempts.prepare("guest", payload()));
    const stored = f.storage!.getItem(guestStorageKey);
    expect(f.attempts.prepare("guest", { ...payload(), ...change })).toEqual({ status: "blocked", reason: "intent_changed" });
    expect(f.storage!.getItem(guestStorageKey)).toBe(stored);
    expect(ready(f.attempts.prepare("guest", payload()))).toStrictEqual(first);
    expect(f.randomKey).toHaveBeenCalledOnce(); expect(f.storage!.removeItem).not.toHaveBeenCalled();
  });
  it("no caduca el intento aunque expectation sea antigua; omitir o renovar expectation conserva la original", () => {
    const f = fixture(); const original = payload(); const attempt = ready(f.attempts.prepare("guest", original));
    const { expectation: _old, ...withoutExpectation } = original;
    expect(ready(f.attempts.prepare("guest", withoutExpectation))).toStrictEqual(attempt);
    expect(ready(f.attempts.prepare("guest", { ...original, expectation: null }))).toStrictEqual(attempt);
  });
  it("separa invitados y cuentas sin reutilizar credenciales y recupera al volver al scope anterior", () => {
    const f = fixture(); const guest = ready(f.attempts.prepare("guest", payload()));
    const account = ready(f.attempts.prepare(customerCheckoutAttemptScope(123), payload()));
    expect(account.scope).toBe("account:123"); expect(account.idempotencyKey).not.toBe(guest.idempotencyKey);
    expect(ready(f.attempts.prepare("guest", payload()))).toStrictEqual(guest);
    expect(customerCheckoutAttemptScope(null)).toBe("guest");
    expect(f.storage!.values.size).toBe(2);
    expect(f.attempts.preserve({ ...guest, scope: "account:123" })).toEqual({ status: "blocked", reason: "attempt_mismatch" });
  });
});

describe("almacenamiento no disponible o corrupto: fail-safe", () => {
  it.each(["remove throws", "remove ignored", "verification throws", "unavailable"])("rechazo explícito con fallo storage no retira ni rota: %s", failure => {
    const storage = fakeStorage(); let available = true;
    const randomKey = vi.fn().mockReturnValueOnce(key).mockReturnValue(secondKey);
    const attempts = createCustomerCheckoutAttemptStore({ storage: () => available ? storage : null, randomKey });
    const attempt = ready(attempts.prepare("guest", payload()));
    if (failure === "remove throws") storage.removeItem.mockImplementation(() => { throw new Error("bloqueado"); });
    if (failure === "remove ignored") storage.removeItem.mockImplementation(() => {});
    if (failure === "verification throws") storage.removeItem.mockImplementation((name: string) => {
      storage.values.delete(name);
      storage.getItem.mockImplementationOnce(() => { throw new Error("lectura bloqueada"); });
    });
    if (failure === "unavailable") available = false;
    expect(attempts.rejectNotCreated(attempt, { checkoutNotCreated: true })).toEqual({ status: "blocked", reason: "storage_error" });
    const retry = attempts.prepare("guest", { ...payload(), expectation: { ...payload().expectation, quoteToken: "renovado" } });
    expect(retry.status).toBe("reused"); expect(ready(retry)).toStrictEqual(attempt);
    expect(attempts.prepare("guest", { ...payload(), total: 14.49 })).toEqual({ status: "blocked", reason: "intent_changed" });
    expect(randomKey).toHaveBeenCalledOnce();
  });
  it.each(["absent", "read", "write", "silent"])("fallback memory explícito y estable en la misma pestaña: %s", failure => {
    const storage = fakeStorage();
    if (failure === "read") storage.getItem.mockImplementation(() => { throw new Error("bloqueado"); });
    if (failure === "write") storage.setItem.mockImplementation(() => { throw new Error("lleno"); });
    if (failure === "silent") storage.setItem.mockImplementation(() => {});
    const f = fixture(failure === "absent" ? null : storage);
    const first = f.attempts.prepare("guest", payload());
    expect(first).toHaveProperty("persistence", "memory");
    expect(f.attempts.prepare("guest", payload())).toStrictEqual({ status: "reused", attempt: ready(first), persistence: "memory" });
    expect(f.attempts.prepare("guest", { ...payload(), address: "Otra" })).toEqual({ status: "blocked", reason: "intent_changed" });
    expect(f.randomKey).toHaveBeenCalledOnce();
  });
  it("tolera acceso a localStorage bloqueado y conserva el singleton de pestaña", () => {
    const win = Object.defineProperty({}, "localStorage", { get() { throw new Error("SecurityError"); } });
    vi.stubGlobal("window", win);
    const attempts = createCustomerCheckoutAttemptStore({ randomKey: () => key });
    expect(attempts.prepare("guest", payload())).toHaveProperty("persistence", "memory");
    expect(attempts.prepare("guest", payload()).status).toBe("reused");
  });
  it.each(["", "{", "null", "[]", "{}", "x".repeat(256_001), JSON.stringify({ version: 999 }), JSON.stringify({ version: 1, scope: "guest", idempotencyKey: "short", payload: {} })])("registro malformado bloquea sin borrarlo ni crear otra clave %#", raw => {
    const f = fixture(); f.storage!.setItem(guestStorageKey, raw);
    expect(f.attempts.prepare("guest", payload())).toEqual({ status: "blocked", reason: "invalid_storage" });
    expect(f.storage!.getItem(guestStorageKey)).toBe(raw);
    expect(f.randomKey).not.toHaveBeenCalled(); expect(f.storage!.removeItem).not.toHaveBeenCalled();
    f.storage!.values.delete(guestStorageKey);
    expect(f.attempts.prepare("guest", payload())).toEqual({ status: "blocked", reason: "invalid_storage" });
  });
  it.each(["scope", "payloadKey", "orderId", "extra"])("rechaza registro estructuralmente inconsistente %s", field => {
    const f = fixture(); ready(f.attempts.prepare("guest", payload()));
    const record = JSON.parse(f.storage!.getItem(guestStorageKey)!);
    if (field === "scope") record.scope = "account:A";
    if (field === "payloadKey") record.payload.idempotencyKey = secondKey;
    if (field === "orderId") record.orderId = " ";
    if (field === "extra") record.extra = true;
    f.storage!.setItem(guestStorageKey, JSON.stringify(record));
    const reloadRandom = vi.fn(() => secondKey);
    const reloaded = createCustomerCheckoutAttemptStore({ storage: f.storage, randomKey: reloadRandom });
    expect(reloaded.prepare("guest", payload())).toEqual({ status: "blocked", reason: "invalid_storage" });
    expect(reloadRandom).not.toHaveBeenCalled();
  });
  it("si desaparece storage no reemplaza un intento de memoria; si cambia externamente bloquea", () => {
    const f = fixture(); const attempt = ready(f.attempts.prepare("guest", payload()));
    f.storage!.values.delete(guestStorageKey);
    expect(ready(f.attempts.prepare("guest", payload()))).toStrictEqual(attempt);
    f.storage!.setItem(guestStorageKey, "{}");
    expect(f.attempts.prepare("guest", payload())).toEqual({ status: "blocked", reason: "invalid_storage" });
    expect(f.randomKey).toHaveBeenCalledOnce();
  });
  it("fallar la escritura del ID canónico conserva el snapshot y la asociación de memoria", () => {
    const f = fixture(); const attempt = ready(f.attempts.prepare("guest", payload()));
    f.storage!.setItem.mockImplementation(() => { throw new Error("lleno"); });
    expect(f.attempts.preserve(attempt, paid)).toEqual({ status: "preserved", persistence: "memory" });
    expect(f.attempts.prepare("guest", payload())).toStrictEqual({ status: "reused", attempt, persistence: "memory" });
    expect(f.attempts.preserve(attempt, { ...paid, orderId: "other" })).toEqual({ status: "blocked", reason: "attempt_mismatch" });
    expect(f.randomKey).toHaveBeenCalledOnce();
  });
  it.each([null, [], { x: NaN }, { x: Infinity }, { x: 1n }, { x: new Date() }, { x: () => 1 }, { x: Symbol() }, { idempotencyKey: key }, { x: "x".repeat(256_001) }])("rechaza payload no transportable o excesivo %#", input => {
    const f = fixture();
    expect(f.attempts.prepare("guest", input as object)).toEqual({ status: "blocked", reason: "invalid_payload" });
    expect(f.randomKey).not.toHaveBeenCalled();
  });
  it.each(["cardNumber", "cardPan", "pan", "cvc", "cvv", "securityCode", "guestToken", "accessToken", "sessionToken", "password"])("rechaza persistir datos sensibles %s, también anidados", field => {
    const f = browserFixture();
    expect(f.attempts.prepare("guest", { ...payload(), payment: { nested: { [field]: "NEVER_PERSIST" } } })).toEqual({ status: "blocked", reason: "invalid_payload" });
    expect(f.storage.setItem).not.toHaveBeenCalled(); expect(f.randomKey).not.toHaveBeenCalled();
  });
  it("rechaza ciclos, profundidad desmedida y getters sin ejecutarlos", () => {
    const f = fixture(); const cyclic: any = {}; cyclic.self = cyclic;
    const deep: any = {}; let node = deep; for (let n = 0; n < 40; n++) node = node.next = {};
    const getter = vi.fn(() => "secret"); const accessor = Object.defineProperty({}, "contact", { get: getter, enumerable: true });
    for (const input of [cyclic, deep, accessor]) expect(f.attempts.prepare("guest", input)).toEqual({ status: "blocked", reason: "invalid_payload" });
    expect(getter).not.toHaveBeenCalled(); expect(f.randomKey).not.toHaveBeenCalled();
  });
  it("omite undefined igual que el transporte y no confunde ausencia con null", () => {
    const f = fixture(); const first = ready(f.attempts.prepare("guest", { ...payload(), optional: undefined }));
    expect(first.payload).not.toHaveProperty("optional");
    expect(f.attempts.prepare("guest", { ...payload(), optional: null })).toEqual({ status: "blocked", reason: "intent_changed" });
  });
  it.each(["", "account:", "account:a/b", "guest:other", "account:" + "a".repeat(129)])("scope inválido no accede al storage %s", scope => {
    const f = fixture(); expect(f.attempts.prepare(scope as "guest", payload())).toEqual({ status: "blocked", reason: "invalid_scope" });
    expect(f.storage!.getItem).not.toHaveBeenCalled(); expect(f.randomKey).not.toHaveBeenCalled();
  });
});

describe("aleatoriedad segura y contrato ASCII", () => {
  it("usa crypto.randomUUID del navegador", () => {
    const randomUUID = vi.fn(() => key); vi.stubGlobal("crypto", { randomUUID });
    const attempts = createCustomerCheckoutAttemptStore({ storage: null });
    expect(ready(attempts.prepare("guest", payload())).idempotencyKey).toBe(key); expect(randomUUID).toHaveBeenCalledOnce();
  });
  it("fallback de crypto.getRandomValues genera 64 caracteres ASCII sin Math.random", () => {
    const getRandomValues = vi.fn((bytes: Uint8Array) => { bytes.fill(171); return bytes; });
    vi.stubGlobal("crypto", { getRandomValues });
    const attempts = createCustomerCheckoutAttemptStore({ storage: null });
    expect(ready(attempts.prepare("guest", payload())).idempotencyKey).toBe("ab".repeat(32));
    expect(getRandomValues).toHaveBeenCalledOnce();
  });
  it.each([undefined, {}, { randomUUID: () => { throw new Error("no"); } }])("sin crypto segura bloquea, no usa reloj ni generador inseguro %#", crypto => {
    vi.stubGlobal("crypto", crypto);
    expect(createCustomerCheckoutAttemptStore({ storage: null }).prepare("guest", payload())).toEqual({ status: "blocked", reason: "secure_random_unavailable" });
  });
  it.each(["a".repeat(31), "a".repeat(129), "á".repeat(32), " ".repeat(32), "a/".repeat(20)])("rechaza generador que incumple contrato %#", invalid => {
    expect(createCustomerCheckoutAttemptStore({ storage: null, randomKey: () => invalid }).prepare("guest", payload())).toEqual({ status: "blocked", reason: "secure_random_unavailable" });
  });
  it.each([32, 128])("acepta límite ASCII %i", length => {
    expect(ready(createCustomerCheckoutAttemptStore({ storage: null, randomKey: () => "a".repeat(length) }).prepare("guest", payload())).idempotencyKey).toHaveLength(length);
  });
});

describe("preserve/complete: acceso canónico primero y solo final seguro", () => {
  it.each(["success", "pending_payment", "pending", "authorized", "refunded", undefined])("URL o estado online %s no retira retry ni cesta", paymentState => {
    const f = fixture(); const attempt = ready(f.attempts.prepare("guest", payload()));
    expect(f.attempts.preserve(attempt, paid).status).toBe("preserved");
    expect(f.attempts.complete(attempt, { verified: true, order: { ...paid, paymentState }, guestAccessSaved: true, guestAccess }).status).toBe("blocked");
    expect(f.storage!.getItem(guestStorageKey)).not.toBeNull(); expect(f.storage!.removeItem).not.toHaveBeenCalled();
    expect(ready(f.attempts.prepare("guest", payload()))).toStrictEqual(attempt);
  });
  it.each(["failed", "cancelled"])("fallo/cancelación canónico %s elimina el intento pero conserva cesta y acceso", paymentState => {
    const f = fixture(); const attempt = ready(f.attempts.prepare("guest", payload()));
    expect(f.attempts.preserve(attempt, paid).status).toBe("preserved");
    expect(f.attempts.complete(attempt, { verified: true, order: { ...paid, paymentState }, guestAccessSaved: true, guestAccess })).toEqual({ status: "completed" });
    expect(f.storage!.getItem(guestStorageKey)).toBeNull(); expect(f.randomKey).toHaveBeenCalledOnce();
  });
  it.each(["failed", "cancelled", "canceled"])("pedido terminal %s sin paymentState elimina el intento de cuenta", status => {
    const f = fixture(); const attempt = ready(f.attempts.prepare("account:A", payload()));
    expect(f.attempts.preserve(attempt, paid).status).toBe("preserved");
    expect(f.attempts.complete(attempt, { verified: true, order: { ...paid, status, paymentState: undefined } })).toEqual({ status: "completed" });
  });
  it("cancelar una autorización no retira el intento sin conciliación final", () => {
    const f = fixture(); const attempt = ready(f.attempts.prepare("guest", payload()));
    expect(f.attempts.complete(attempt, { verified: true, order: { ...paid, status: "cancelled", paymentState: "authorized" }, guestAccessSaved: true, guestAccess }).status).toBe("blocked");
    expect(f.storage!.getItem(guestStorageKey)).not.toBeNull();
  });
  it.each([
    { verified: false }, { guestAccessSaved: false }, { guestAccess: null },
    { guestAccess: { id: "different", guestToken } }, { guestAccess: { id: paid.orderId, guestToken: "short" } },
    { order: { ...paid, orderId: "different" } }, { order: { ...paid, paymentMethod: "bizum" } }, { order: { ...paid, orderId: "" } },
  ])("invitado no retira intento sin evidencia canónica y acceso ya guardado %#", changes => {
    const f = fixture(); const attempt = ready(f.attempts.prepare("guest", payload())); f.attempts.preserve(attempt, paid);
    expect(f.attempts.complete(attempt, { verified: true, order: paid, guestAccessSaved: true, guestAccess, ...changes }).status).toBe("blocked");
    expect(f.storage!.removeItem).not.toHaveBeenCalled();
  });
  it("tras paid canónico y acceso guardado elimina SOLO el intento de ese scope", () => {
    const f = fixture(); f.storage!.setItem("piki-basket-v1", "cesta"); f.storage!.setItem("piki-guest-order-v1", "acceso");
    const guest = ready(f.attempts.prepare("guest", payload())); const account = ready(f.attempts.prepare("account:A", payload()));
    f.attempts.preserve(guest, paid);
    expect(f.attempts.complete(guest, { verified: true, order: paid, guestAccessSaved: true, guestAccess })).toEqual({ status: "completed" });
    expect(f.storage!.removeItem).toHaveBeenCalledExactlyOnceWith(guestStorageKey);
    expect(f.storage!.getItem("piki-basket-v1")).toBe("cesta"); expect(f.storage!.getItem("piki-guest-order-v1")).toBe("acceso");
    expect(ready(f.attempts.prepare("account:A", payload()))).toStrictEqual(account);
    expect(f.attempts.prepare("guest", payload()).status).toBe("prepared");
  });
  it("cuenta verificada no requiere acceso invitado, pero sí estado final propio", () => {
    const f = fixture(); const account = ready(f.attempts.prepare("account:A", payload()));
    expect(f.attempts.complete(account, { verified: true, order: paid })).toEqual({ status: "completed" });
  });
  it("cash solo termina con aprobación persistida sin tarjeta y acceso invitado ya guardado", () => {
    const f = fixture(); const attempt = ready(f.attempts.prepare("guest", { ...payload(), paymentMethod: "cash", paymentPreference: undefined }));
    const cash = { ...paid, paymentMethod: "cash", paymentState: "pending_cash_collection", cashWithoutCardApproved: true };
    for (const change of [{ cashWithoutCardApproved: false }, { cashWithoutCardApproved: "true" }, { paymentState: "paid" }, { paymentState: "authorized" }, { paymentMethod: "stripe" }]) {
      expect(f.attempts.complete(attempt, { verified: true, order: { ...cash, ...change }, guestAccessSaved: true, guestAccess }).status).toBe("blocked");
    }
    expect(f.attempts.complete(attempt, { verified: true, order: cash, guestAccessSaved: false, guestAccess }).status).toBe("blocked");
    expect(f.attempts.complete(attempt, { verified: true, order: cash, guestAccessSaved: true, guestAccess })).toEqual({ status: "completed" });
  });
  it("rechaza completar o asociar otro pedido/clave/scope; sobrevive a recargas la asociación canónica", () => {
    const f = fixture(); const attempt = ready(f.attempts.prepare("guest", payload())); f.attempts.preserve(attempt, paid);
    const reloaded = createCustomerCheckoutAttemptStore({ storage: f.storage, randomKey: () => secondKey });
    expect(reloaded.preserve(attempt, { ...paid, orderId: "other" })).toEqual({ status: "blocked", reason: "attempt_mismatch" });
    expect(reloaded.complete({ ...attempt, idempotencyKey: secondKey }, { verified: true, order: paid, guestAccessSaved: true, guestAccess })).toEqual({ status: "blocked", reason: "attempt_mismatch" });
    expect(reloaded.complete(attempt, { verified: true, order: { ...paid, orderId: "other" }, guestAccessSaved: true, guestAccess: { ...guestAccess, id: "other" } }).status).toBe("blocked");
    expect(reloaded.complete(attempt, { verified: true, order: paid, guestAccessSaved: true, guestAccess })).toEqual({ status: "completed" });
  });
  it("si falla el borrado del storage conserva intento, sin simular finalización", () => {
    const f = fixture(); const attempt = ready(f.attempts.prepare("account:A", payload()));
    f.storage!.removeItem.mockImplementation(() => { throw new Error("bloqueado"); });
    expect(f.attempts.complete(attempt, { verified: true, order: paid })).toEqual({ status: "blocked", reason: "storage_error" });
    expect(f.attempts.prepare("account:A", payload()).status).toBe("reused");
  });
  it("puede terminar intento puramente en memoria; no borra uno persistido si storage desaparece", () => {
    const f = fixture(null); const attempt = ready(f.attempts.prepare("account:A", payload()));
    expect(f.attempts.complete(attempt, { verified: true, order: paid })).toEqual({ status: "completed" });
    const storage = fakeStorage(); let available = true;
    const persisted = createCustomerCheckoutAttemptStore({ storage: () => available ? storage : null, randomKey: () => key });
    const previous = ready(persisted.prepare("account:A", payload())); available = false;
    expect(persisted.complete(previous, { verified: true, order: paid })).toEqual({ status: "blocked", reason: "storage_error" });
  });
  it("helper sin red, URL, logs ni generador inseguro y snapshot sin tarjetas", () => {
    const source = readFileSync(new URL("./customerCheckoutAttempt.ts", import.meta.url), "utf8");
    expect(source).toContain("window.localStorage");
    expect(source).toContain("window.sessionStorage");
    expect(source).not.toMatch(/Math\.random|console\.|fetch\(|location\.|URLSearchParams/);
  });
});

describe("replaceUnsubmitted", () => {
  it("reemplaza un intento nunca enviado y antiguo con el nuevo payload", () => {
    const store = fakeStorage();
    const attempts = createCustomerCheckoutAttemptStore({ storage: store, randomKey: () => key });
    expect(attempts.prepare("guest", payload()).status).toBe("prepared");
    const old = JSON.parse(store.values.get(guestStorageKey)!); old.createdAt = Date.now() - 120_000; store.values.set(guestStorageKey, JSON.stringify(old));
    const replaced = attempts.replaceUnsubmitted("guest", { ...payload(), recipientName: "Luis" }, { maxAgeMs: 90_000 });
    expect(replaced.status).toBe("prepared");
    if (replaced.status === "prepared") expect((replaced.attempt.payload as { recipientName: string }).recipientName).toBe("Luis");
  });
  it("no reemplaza dentro del periodo de gracia ni si ya tiene pedido", () => {
    const store = fakeStorage();
    const attempts = createCustomerCheckoutAttemptStore({ storage: store, randomKey: () => key });
    attempts.prepare("guest", payload());
    expect(attempts.replaceUnsubmitted("guest", { ...payload(), recipientName: "Luis" }, { maxAgeMs: 90_000 })).toEqual({ status: "blocked", reason: "intent_changed" });
    const rec = JSON.parse(store.values.get(guestStorageKey)!); rec.orderId = "123456"; rec.createdAt = 1; store.values.set(guestStorageKey, JSON.stringify(rec));
    expect(attempts.replaceUnsubmitted("guest", { ...payload(), recipientName: "Luis" }, { maxAgeMs: 90_000 })).toEqual({ status: "blocked", reason: "intent_changed" });
  });
});
