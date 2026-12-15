import type { CustomerBasket } from "./customerBasket";
import { serializeBasket } from "./basketPersistence";
import { hasPersistedCustomerOrderId } from "./checkoutSafety";

export const GUEST_ORDER_STORAGE_KEY = "piki-guest-order-v1";
export const GUEST_ORDER_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export type GuestOrderAccess = { version: 1; id: string; guestToken: string; savedAt: number; basketKey: string | null };
function storage(): StorageLike | null {
  // Es una capacidad opaca por pedido, no una sesión de cliente. localStorage
  // permite recuperar el pedido tras cerrar y volver a abrir el navegador.
  try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; }
}
/** La capacidad opaca no es una sesión ni prueba que el pedido esté pagado. */
export function validGuestToken(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);
}
export function basketConfirmationKey(basket: CustomerBasket): string | null {
  const serialized = serializeBasket(basket, 0);
  return serialized ? JSON.stringify({ restaurantId: serialized.restaurantId, lines: serialized.lines }) : null;
}
export function readGuestOrderAccess(store: StorageLike | null = storage(), now = Date.now()): GuestOrderAccess | null {
  if (!store) return null;
  try {
    const raw = store.getItem(GUEST_ORDER_STORAGE_KEY);
    const record = JSON.parse(raw || "null") as GuestOrderAccess | null;
    if (!record || record.version !== 1 || !hasPersistedCustomerOrderId(record.id) || !validGuestToken(record.guestToken)
      || !Number.isFinite(record.savedAt) || now - record.savedAt >= GUEST_ORDER_TOKEN_TTL_MS || record.savedAt > now + 60_000
      || (record.basketKey !== null && typeof record.basketKey !== "string")) {
      if (raw) store.removeItem(GUEST_ORDER_STORAGE_KEY);
      return null;
    }
    return record;
  } catch { return null; }
}
export function saveGuestOrderAccess(record: GuestOrderAccess, store: StorageLike | null = storage()): boolean {
  if (!store || !hasPersistedCustomerOrderId(record.id) || !validGuestToken(record.guestToken)) return false;
  try {
    const serialized = JSON.stringify(record);
    store.setItem(GUEST_ORDER_STORAGE_KEY, serialized);
    return store.getItem(GUEST_ORDER_STORAGE_KEY) === serialized;
  } catch { return false; }
}
export function clearGuestOrderAccess(store: StorageLike | null = storage()): boolean {
  if (!store) return false;
  try { store.removeItem(GUEST_ORDER_STORAGE_KEY); return store.getItem(GUEST_ORDER_STORAGE_KEY) === null; } catch { return false; }
}
export function guestTokenForOrder(record: GuestOrderAccess | null, id: unknown): string | undefined {
  return record && record.id === id && validGuestToken(record.guestToken) ? record.guestToken : undefined;
}
/** Only a matching server response can retire the submitted basket, never return URL flags. */
export function canClearSubmittedBasket(order: { id?: unknown; paymentState?: unknown } | null | undefined, submitted: { id: string; basketKey: string | null } | null, basket: CustomerBasket): boolean {
  return Boolean(order && submitted?.basketKey && order.id === submitted.id && order.paymentState === "paid"
    && basketConfirmationKey(basket) === submitted.basketKey);
}
