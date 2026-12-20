import type { MenuItem, ModifierSelection, Restaurant } from "../../../server/catalog";
import { getMenuItemUnitPrice, isMenuItemOrderable, normaliseSelections, selectionMinimum, selectionMaximum } from "./menu";
import { selectCustomerPaymentMethod, type CanonicalCustomerPaymentMethod } from "./customerPaymentMethods";
import { basketLineKey, normaliseProductNotes } from "./productNotes";

export type CartLine = { key: string; item: MenuItem; selections: ModifierSelection[]; quantity: number; unitPrice: number; notes?: string };
export type CustomerBasket = { restaurant: Restaurant | null; lines: CartLine[]; invalidReason?: string };
export const emptyBasket: CustomerBasket = { restaurant: null, lines: [] };
export function selectionsAreValid(item: MenuItem, selections: ModifierSelection[]): boolean {
  if (!isMenuItemOrderable(item)) return false;
  const groups = item.modifierGroups || [];
  if (new Set(selections.map(s => s.groupId)).size !== selections.length) return false;
  if (selections.some(s => !groups.some(g => g.id === s.groupId))) return false;
  return groups.every(group => {
    const ids = selections.find(s => s.groupId === group.id)?.optionIds || [];
    return new Set(ids).size === ids.length && ids.length >= selectionMinimum(group) && ids.length <= selectionMaximum(group) &&
      ids.every(id => group.options.some(option => option.id === id && option.available !== false));
  });
}
export function addBasketItem(current: CustomerBasket, restaurant: Restaurant, item: MenuItem, selections: ModifierSelection[], quantity = 1, scheduledReservation = false, notes?: string): CustomerBasket {
  const canonicalItem = restaurant.menu.find(p => p.id === item.id);
  if (!canonicalItem) return current;
  item = canonicalItem;
  if ((restaurant.availabilityStatus !== undefined && restaurant.availabilityStatus !== "available") || (restaurant.canOrder === false && !scheduledReservation) || item.available === false || !selectionsAreValid(item, selections) || !Number.isInteger(quantity) || quantity < 1 || quantity > 20 || !Number.isFinite(item.price) || item.price < 0) return current;
  const cleanNotes = normaliseProductNotes(notes);
  const key = basketLineKey(item.id, selections, cleanNotes);
  const line: CartLine = { key, item, selections: normaliseSelections(selections), quantity, unitPrice: getMenuItemUnitPrice(item, selections), ...(cleanNotes ? { notes: cleanNotes } : {}) };
  const lines = current.restaurant?.id === restaurant.id ? current.lines : [];
  const existing = lines.some(p => p.key === key);
  if ((lines.find(p => p.key === key)?.quantity || 0) + quantity > 20) return current;
  return { restaurant, lines: existing ? lines.map(p => p.key === key ? { ...line, quantity: p.quantity + quantity } : p) : [...lines, line] };
}
export function changeBasketQuantity(current: CustomerBasket, key: string, quantity: number): CustomerBasket {
  if (!Number.isInteger(quantity) || quantity > 20) return current;
  const lines = quantity <= 0 ? current.lines.filter(p => p.key !== key) : current.lines.map(p => p.key === key ? { ...p, quantity } : p);
  return lines.length ? { ...current, lines } : emptyBasket;
}
export function reconcileBasket(current: CustomerBasket, published: readonly Restaurant[], scheduledReservation = false): CustomerBasket {
  if (!current.restaurant || !current.lines.length) return current.lines.length ? emptyBasket : current;
  const restaurant = published.find(p => p.id === current.restaurant!.id);
  if (!restaurant || (restaurant.availabilityStatus !== undefined && restaurant.availabilityStatus !== "available") || (restaurant.canOrder === false && !scheduledReservation)) return { ...current, restaurant: restaurant || current.restaurant, invalidReason: "El comercio ya no está disponible. Revisa o vacía tu cesta." };
  let invalidReason: string | undefined;
  const lines = current.lines.map(line => {
    const item = restaurant.menu.find(p => p.id === line.item.id && p.available !== false);
    if (!item || !selectionsAreValid(item, line.selections) || !Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 20 || !Number.isFinite(item.price) || item.price < 0) {
      invalidReason = "Un producto u opción ya no está disponible. Retíralo y revisa la carta.";
      return line;
    }
    const unitPrice = getMenuItemUnitPrice(item, line.selections);
    if (!Number.isFinite(unitPrice) || unitPrice < 0) { invalidReason = "Precio no válido. Revisa la carta antes de pagar."; return line; }
    return item === line.item && unitPrice === line.unitPrice ? line : { ...line, item, unitPrice };
  });
  if (restaurant === current.restaurant && invalidReason === current.invalidReason && lines.every((p, i) => p === current.lines[i])) return current;
  return { restaurant, lines, invalidReason };
}
export const basketSubtotalCents = (basket: CustomerBasket) => basket.lines.reduce((sum, line) => sum + Math.round(line.unitPrice * 100) * line.quantity, 0);
export function basketQuoteInput(basket: CustomerBasket, deliveryLocation: { latitude: number; longitude: number } | null, paymentMethod: CanonicalCustomerPaymentMethod | null = selectCustomerPaymentMethod(basket.restaurant, "stripe"), scheduledFor?: string | null) {
  return { restaurantId: basket.restaurant?.id || "", items: basket.lines.map(p => ({ id: p.item.id, quantity: p.quantity, selections: normaliseSelections(p.selections), ...(normaliseProductNotes(p.notes) ? { notes: normaliseProductNotes(p.notes) } : {}) })), ...(deliveryLocation ? { deliveryLocation } : {}), ...(paymentMethod ? { paymentMethod } : {}), ...(scheduledFor ? { scheduledFor } : {}) };
}
