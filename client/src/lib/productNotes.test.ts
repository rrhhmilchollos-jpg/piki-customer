import { describe, expect, it } from "vitest";
import type { Restaurant } from "../../../server/catalog";
import { addBasketItem, basketQuoteInput, basketSubtotalCents, emptyBasket, reconcileBasket } from "./customerBasket";
import { parseStoredBasket, restoreStoredBasket, serializeBasket } from "./basketPersistence";
import { basketLineKey, normaliseProductNotes, RESTAURANT_NOTE_LABEL } from "./productNotes";
import { selectionKey } from "./menu";

const restaurant: Restaurant = { id: "fixture", name: "Partner de prueba", availabilityStatus: "available", canOrder: true, menu: [{ id: "p", name: "Plato", description: "", price: 9.21 }] };

describe("instrucciones para cocina", () => {
  it("conserva el texto solicitado y límites", () => {
    expect(RESTAURANT_NOTE_LABEL).toBe("¿Alguna instrucción para el restaurante? (ej. sin cebolla, salsa aparte...)");
    expect(normaliseProductNotes("  sin cebolla  ")).toBe("sin cebolla");
    expect(normaliseProductNotes("x".repeat(700))).toHaveLength(500);
    expect(normaliseProductNotes(null)).toBe("");
    expect(basketLineKey("p", [], "")).toBe(selectionKey("p", []));
  });
  it("separa productos con instrucciones diferentes y agrupa iguales", () => {
    let basket = addBasketItem(emptyBasket, restaurant, restaurant.menu[0], [], 2, false, "sin cebolla");
    basket = addBasketItem(basket, restaurant, restaurant.menu[0], [], 1, false, "salsa aparte");
    basket = addBasketItem(basket, restaurant, restaurant.menu[0], [], 1, false, " sin cebolla ");
    expect(basket.lines.map(line => [line.quantity, line.notes])).toEqual([[3, "sin cebolla"], [1, "salsa aparte"]]);
    expect(basketSubtotalCents(basket)).toBe(3684);
    const payload = basketQuoteInput(basket, null, "stripe");
    expect(payload.items).toEqual([{ id: "p", quantity: 3, selections: [], notes: "sin cebolla" }, { id: "p", quantity: 1, selections: [], notes: "salsa aparte" }]);
    expect(JSON.stringify(payload)).not.toMatch(/unitPrice|9\.21|deliveryNote/);
    const stored = parseStoredBasket(JSON.stringify(serializeBasket(basket)))!;
    const restored = restoreStoredBasket(stored, [{ ...restaurant, menu: [{ ...restaurant.menu[0], price: 10 }] }]);
    expect(restored.status).toBe("restored");
    if (restored.status === "restored") { expect(restored.basket.lines.map(line => line.notes)).toEqual(["sin cebolla", "salsa aparte"]); expect(basketSubtotalCents(restored.basket)).toBe(4000); }
    expect(reconcileBasket(basket, [restaurant]).lines[0].notes).toBe("sin cebolla");
  });
  it("rechaza notas manipuladas en storage sin aceptar tipos ni longitudes arbitrarios", () => {
    const stored = serializeBasket(addBasketItem(emptyBasket, restaurant, restaurant.menu[0], []))!;
    for (const notes of [5, "x".repeat(501)]) expect(parseStoredBasket(JSON.stringify({ ...stored, lines: [{ ...stored.lines[0], notes }] }))).toBeNull();
  });
});
