import { afterEach, describe, expect, it, vi } from "vitest";
import { buildReorderBasket, dispatchReorderEvent, onReorderEvent, type ReorderCartPayload } from "./reorderBasket";
import { addBasketItem, emptyBasket } from "./customerBasket";

const restaurant: any = {
  id: "rest-1", slug: "go-tacos", name: "Go Tacos", availabilityStatus: "available", canOrder: true,
  menu: [
    { id: "taco", name: "Taco", price: 3.5, available: true, orderable: true, modifierGroups: [{ id: "salsa", name: "Salsa", minSelections: 0, maxSelections: 1, options: [{ id: "verde", name: "Salsa verde", price: 0, available: true }] }] },
    { id: "burrito", name: "Burrito", price: 8, available: true, orderable: true, modifierGroups: [] },
  ],
};
const payload = (extra: Partial<ReorderCartPayload> = {}): ReorderCartPayload => ({
  restaurant: { id: "rest-1" }, priceChanged: false,
  lines: [{ itemId: "taco", quantity: 2, selections: [{ groupId: "salsa", optionIds: ["verde"] }], notes: "Sin cebolla" }, { itemId: "burrito", quantity: 1 }],
  unavailableItems: [{ itemId: "soup", name: "Sopa", reason: "sold_out" }],
  ...extra,
});

describe("buildReorderBasket (Volver a pedir, offline)", () => {
  it("replaces the basket with the rebuilt order using live catalog items and reports unavailable ones", () => {
    const result = buildReorderBasket([restaurant], payload());
    expect(result.added).toBe(3);
    expect(result.reason).toBeUndefined();
    expect(result.unavailable).toEqual(["Sopa"]);
    expect(result.basket.restaurant).toBe(restaurant);
    expect(result.basket.lines.map(line => [line.item.id, line.quantity, line.notes])).toEqual([["taco", 2, "Sin cebolla"], ["burrito", 1, undefined]]);
    expect(result.basket.lines[0].selections).toEqual([{ groupId: "salsa", optionIds: ["verde"] }]);
  });

  it("never merges into an existing basket of another restaurant", () => {
    const other: any = { ...restaurant, id: "rest-2", menu: [{ id: "taco", name: "Taco", price: 1, available: true, orderable: true, modifierGroups: [] }] };
    const previous = addBasketItem(emptyBasket, other, other.menu[0], [], 4);
    expect(previous.lines).toHaveLength(1);
    const result = buildReorderBasket([restaurant], payload());
    expect(result.basket.restaurant.id).toBe("rest-1");
    expect(result.basket.lines.find(line => line.item.id === "taco")?.quantity).toBe(2);
  });

  it("fails with a stable reason when the restaurant is missing, closed or nothing is orderable", () => {
    expect(buildReorderBasket([], payload()).reason).toBe("restaurant_unavailable");
    expect(buildReorderBasket([{ ...restaurant, availabilityStatus: "unavailable" }], payload()).reason).toBe("restaurant_closed");
    const soldOut: any = { ...restaurant, menu: [{ ...restaurant.menu[0], available: false }] };
    const none = buildReorderBasket([soldOut], payload({ unavailableItems: [] }));
    expect(none.reason).toBe("none_available");
    expect(none.basket).toBe(emptyBasket);
    expect(none.unavailable).toEqual(["Taco"]);
  });

  it("drops lines whose modifiers no longer exist instead of guessing", () => {
    const result = buildReorderBasket([restaurant], payload({ lines: [{ itemId: "taco", quantity: 1, selections: [{ groupId: "salsa", optionIds: ["fantasma"] }] }], unavailableItems: [] }));
    expect(result.added).toBe(0);
    expect(result.reason).toBe("none_available");
  });

  it("carries the price-change notice and ignores malformed payloads safely", () => {
    expect(buildReorderBasket([restaurant], payload({ priceChanged: true })).priceChanged).toBe(true);
    expect(buildReorderBasket([restaurant], payload({ lines: undefined as any })).reason).toBe("none_available");
    expect(buildReorderBasket([restaurant], payload({ unavailableItems: [{ itemId: "", name: "", reason: "removed" }] })).unavailable).toEqual([]);
  });

  it("window event bridge delivers only well-formed carts and unsubscribes cleanly", () => {
    vi.stubGlobal("window", new EventTarget());
    const seen: string[] = [];
    const off = onReorderEvent(detail => seen.push(detail.cart.restaurant.id));
    dispatchReorderEvent({ cart: payload(), orderId: "o-1" });
    window.dispatchEvent(new CustomEvent("piki:reorder", { detail: { cart: { lines: [] } } }));
    off();
    dispatchReorderEvent({ cart: payload(), orderId: "o-2" });
    expect(seen).toEqual(["rest-1"]);
    vi.unstubAllGlobals();
  });
});
