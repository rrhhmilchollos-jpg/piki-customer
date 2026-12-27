import type { Restaurant } from "../../../server/catalog";
import { addBasketItem, emptyBasket, type CustomerBasket } from "./customerBasket";

/** Payload returned by piki-api (via trpc.order.reorder). Prices are advisory: the basket
 *  always re-prices from the live published catalog and checkout re-quotes server-side. */
export type ReorderCartPayload = {
  order?: { id: string; publicCode: string };
  restaurant: { id: string; name?: string };
  lines: Array<{ itemId: string; name?: string; quantity: number; selections?: Array<{ groupId: string; optionIds: string[] }>; notes?: string }>;
  unavailableItems?: Array<{ itemId: string; name: string; reason: string; message?: string }>;
  priceChanged?: boolean;
};

export type ReorderEventDetail = { cart: ReorderCartPayload; orderId: string };
export const REORDER_EVENT = "piki:reorder";

export function dispatchReorderEvent(detail: ReorderEventDetail) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<ReorderEventDetail>(REORDER_EVENT, { detail }));
}
export function onReorderEvent(handler: (detail: ReorderEventDetail) => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  const listener = (event: Event) => {
    const detail = (event as CustomEvent<ReorderEventDetail>).detail;
    if (detail?.cart && detail.cart.restaurant?.id) handler(detail);
  };
  window.addEventListener(REORDER_EVENT, listener);
  return () => window.removeEventListener(REORDER_EVENT, listener);
}

export type ReorderBasketResult = {
  basket: CustomerBasket;
  added: number;
  unavailable: string[];
  priceChanged: boolean;
  reason?: "restaurant_unavailable" | "restaurant_closed" | "none_available";
};

const lineQuantity = (basket: CustomerBasket) => basket.lines.reduce((sum, line) => sum + line.quantity, 0);

/** Replaces (never merges into) the current basket with the rebuilt order. */
export function buildReorderBasket(published: readonly Restaurant[], payload: ReorderCartPayload): ReorderBasketResult {
  const unavailable = Array.from(new Set((payload.unavailableItems ?? []).map(item => String(item.name || "").trim()).filter(Boolean)));
  const priceChanged = Boolean(payload.priceChanged);
  const restaurant = published.find(candidate => candidate.id === payload.restaurant.id);
  if (!restaurant) return { basket: emptyBasket, added: 0, unavailable, priceChanged, reason: "restaurant_unavailable" };
  if (restaurant.availabilityStatus !== undefined && restaurant.availabilityStatus !== "available") return { basket: emptyBasket, added: 0, unavailable, priceChanged, reason: "restaurant_closed" };
  let basket: CustomerBasket = { restaurant, lines: [] };
  let added = 0;
  for (const line of Array.isArray(payload.lines) ? payload.lines : []) {
    const item = restaurant.menu.find(candidate => candidate.id === line.itemId);
    if (!item) continue;
    const before = lineQuantity(basket);
    basket = addBasketItem(basket, restaurant, item as any, line.selections ?? [], line.quantity, false, line.notes);
    if (lineQuantity(basket) > before) added += lineQuantity(basket) - before;
    else if (!unavailable.includes(item.name)) unavailable.push(item.name);
  }
  if (!added) return { basket: emptyBasket, added: 0, unavailable, priceChanged, reason: "none_available" };
  return { basket, added, unavailable, priceChanged };
}
