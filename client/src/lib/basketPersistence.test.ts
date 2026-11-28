import { describe, expect, it } from "vitest";
import type { MenuItem, Restaurant } from "../../../server/catalog";
import { addBasketItem, changeBasketQuantity, emptyBasket } from "./customerBasket";
import { BASKET_MAX_AGE_MS, BASKET_STORAGE_KEY, parseStoredBasket, readStoredBasket, restoreStoredBasket, serializeBasket, writeStoredBasket } from "./basketPersistence";

const item = (id: string, price: number, extra: Partial<MenuItem> = {}) => ({ id, name: id, description: "", price, available: true, ...extra }) as unknown as MenuItem;
const restaurant = (menu: MenuItem[], extra: Record<string, unknown> = {}) => ({ id: "r1", name: "Kazoku", menu, availabilityStatus: "available", canOrder: true, ...extra }) as unknown as Restaurant;
const memory = () => {
  const data = new Map<string, string>();
  return { data, getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value), removeItem: (key: string) => void data.delete(key) };
};

describe("persistencia de la cesta del cliente", () => {
  it("guarda solo identificadores y cantidades, nunca precios ni textos del producto", () => {
    const shop = restaurant([item("a", 9.21)]);
    const basket = addBasketItem(emptyBasket, shop, shop.menu[0], [], 2);
    const stored = serializeBasket(basket, 1_000)!;
    expect(stored).toEqual({ version: 1, savedAt: 1_000, restaurantId: "r1", lines: [{ itemId: "a", selections: [], quantity: 2 }] });
    expect(JSON.stringify(stored)).not.toMatch(/9\.21|price|name/);
  });

  it("restaura la cesta con los precios actuales del catálogo, no con los guardados", () => {
    const before = restaurant([item("a", 9.21)]);
    const stored = serializeBasket(addBasketItem(emptyBasket, before, before.menu[0], [], 2))!;
    const after = restaurant([item("a", 10.5)]);
    const restored = restoreStoredBasket(stored, [after]);
    expect(restored.status).toBe("restored");
    if (restored.status === "restored") {
      expect(restored.basket.lines[0].quantity).toBe(2);
      expect(restored.basket.lines[0].unitPrice).toBe(10.5);
    }
  });

  it("conserva la cesta aunque el restaurante esté cerrado ahora y descarta solo productos retirados", () => {
    const open = restaurant([item("a", 5), item("b", 6)]);
    let basket = addBasketItem(emptyBasket, open, open.menu[0], [], 1);
    basket = addBasketItem(basket, open, open.menu[1], [], 3);
    const stored = serializeBasket(basket)!;
    const closed = restaurant([item("a", 5)], { canOrder: false, isOpen: false });
    const restored = restoreStoredBasket(stored, [closed]);
    expect(restored.status).toBe("restored");
    if (restored.status === "restored") expect(restored.basket.lines.map(line => line.item.id)).toEqual(["a"]);
  });

  it("espera si el restaurante aún no está en la lista y avisa si ya no queda nada válido", () => {
    const shop = restaurant([item("a", 5)]);
    const stored = serializeBasket(addBasketItem(emptyBasket, shop, shop.menu[0], [], 1))!;
    expect(restoreStoredBasket(stored, [])).toEqual({ status: "waiting" });
    expect(restoreStoredBasket(stored, [restaurant([item("z", 1)])])).toEqual({ status: "empty" });
  });

  it("rechaza datos manipulados, caducados o de otra versión", () => {
    const valid = { version: 1, savedAt: 1_000, restaurantId: "r1", lines: [{ itemId: "a", selections: [], quantity: 1 }] };
    expect(parseStoredBasket(JSON.stringify(valid), 2_000)).not.toBeNull();
    expect(parseStoredBasket(JSON.stringify(valid), 1_000 + BASKET_MAX_AGE_MS + 1)).toBeNull();
    expect(parseStoredBasket(JSON.stringify({ ...valid, version: 2 }), 2_000)).toBeNull();
    expect(parseStoredBasket(JSON.stringify({ ...valid, lines: [{ itemId: "a", selections: [], quantity: 99 }] }), 2_000)).toBeNull();
    expect(parseStoredBasket(JSON.stringify({ ...valid, lines: [{ itemId: 7, selections: [], quantity: 1 }] }), 2_000)).toBeNull();
    expect(parseStoredBasket("{no es json", 2_000)).toBeNull();
    expect(parseStoredBasket(null, 2_000)).toBeNull();
  });

  it("borra la clave cuando el cliente vacía la cesta y limpia datos corruptos", () => {
    const storage = memory();
    const shop = restaurant([item("a", 5)]);
    const basket = addBasketItem(emptyBasket, shop, shop.menu[0], [], 1);
    writeStoredBasket(basket, storage, 5_000);
    expect(storage.data.has(BASKET_STORAGE_KEY)).toBe(true);
    expect(readStoredBasket(storage, 6_000)?.restaurantId).toBe("r1");
    writeStoredBasket(changeBasketQuantity(basket, basket.lines[0].key, 0), storage, 7_000);
    expect(storage.data.has(BASKET_STORAGE_KEY)).toBe(false);
    storage.setItem(BASKET_STORAGE_KEY, "basura");
    expect(readStoredBasket(storage)).toBeNull();
    expect(storage.data.has(BASKET_STORAGE_KEY)).toBe(false);
  });

  it("no rompe la cesta si el almacenamiento está bloqueado", () => {
    const blocked = { getItem: () => { throw new Error("bloqueado"); }, setItem: () => { throw new Error("bloqueado"); }, removeItem: () => { throw new Error("bloqueado"); } };
    expect(() => writeStoredBasket(emptyBasket, blocked)).not.toThrow();
    expect(readStoredBasket(blocked)).toBeNull();
  });
});
