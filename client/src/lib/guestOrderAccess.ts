import type { CustomerBasket } from "./customerBasket";
import { serializeBasket } from "./basketPersistence";
import { hasPersistedCustomerOrderId } from "./checkoutSafety";

export const GUEST_ORDER_STORAGE_KEY = "piki-guest-order-v1";
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export type GuestOrderAccess = { version: 1; id: string; guestToken: string; savedAt: number; basketKey: string | null };
function storage(): StorageLike | null {
  // Keep the bearer token only for the current tab/session (including the Stripe return),
  // rather than persisting it across browser restarts in localStorage.
  try { return typeof window === "undefined" ? null : window.sessionStorage; } catch { return null; }
}
/** The token is a bearer credential, not proof that an order exists or is paid. */
export function validGuestToken(value: unknown): value is string {
  return typeof value === "string" && value.length >= 16 && value.length <= 2048 && !/[\s\u0000-\u001f\u007f]/.test(value);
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
      || !Number.isFinite(record.savedAt) || now - record.savedAt > MAX_AGE_MS || record.savedAt > now + 60_000
      || (record.basketKey !== null && typeof record.basketKey !== "string")) {
      if (raw) store.removeItem(GUEST_ORDER_STORAGE_KEY);
      return null;
    }
    return record;
  } catch { return null; }
}
export function saveGuestOrderAccess(record: GuestOrderAccess, store: StorageLike | null = storage()): boolean {
  if (!store || !hasPersistedCustomerOrderId(record.id) || !validGuestToken(record.guestToken)) return false;
  try { store.setItem(GUEST_ORDER_STORAGE_KEY, JSON.stringify(record)); return true; } catch { return false; }
}
export function guestTokenForOrder(record: GuestOrderAccess | null, id: unknown): string | undefined {
  return record && record.id === id && validGuestToken(record.guestToken) ? record.guestToken : undefined;
}
/** Only a matching server response can retire the submitted basket, never return URL flags. */
export function canClearSubmittedBasket(order: { id?: unknown; paymentState?: unknown } | null | undefined, submitted: { id: string; basketKey: string | null } | null, basket: CustomerBasket): boolean {
  return Boolean(order && submitted?.basketKey && order.id === submitted.id && order.paymentState === "paid"
    && basketConfirmationKey(basket) === submitted.basketKey);
}
