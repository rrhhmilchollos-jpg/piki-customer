import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { mapPublicCatalogueRestaurant } from "../../../server/publicCatalogAdapter";
import { commonProductImage, isIllustrativeCommonProductImage } from "./productImages";

describe("fotografías comunes · todos los partners", () => {
  it.each([
    ["Coca-Cola", "coca-cola"], ["Coca Cola Zero 33cl", "coca-cola-zero"], ["COCACOLA sin azúcar", "coca-cola-zero"],
    ["Fanta Naranja", "fanta-naranja"], ["Fanta limón", "fanta-limon"], ["Nestea Limón", "nestea-limon"],
    ["Aquarius", "aquarius-limon"], ["Aquarius naranja", "aquarius-naranja"], ["Agua pequeña", "agua"],
    ["Patatas fritas", "patatas"], ["Mayonesa", "mayonesa"], ["Salsa ketchup", "salsa"],
  ])("%s selecciona una foto local real", (name, file) => {
    const path = commonProductImage(name);
    expect(path).toBe(`/images/customizer/${file}.webp`);
    expect(existsSync(new URL(`../../public${path}`, import.meta.url))).toBe(true);
  });
  it.each([
    ["Salsa picante", "salsa-picante"], ["Salsa hot", "salsa-picante"], ["Salsa barbacoa", "salsa-barbacoa"],
    ["Sin salsa", "sin-salsa"], ["Extra de queso", "extra-queso"], ["Queso cheddar", "extra-queso"],
    ["Extra de carne", "extra-carne"], ["Carne extra", "extra-carne"],
  ])("resuelve una referencia segura para %s", (name, file) => {
    const path = commonProductImage(name);
    expect(path).toBe(`/images/customizer/${file}.jpg`);
    expect(existsSync(new URL(`../../public${path}`, import.meta.url))).toBe(true);
    expect(isIllustrativeCommonProductImage(path)).toBe(true);
  });
  it.each(["Pepsi", "Refresco de cola", "Hamburguesa de la casa", "Pizza agua de mar", "Salsa especial", "Zumo de naranja", "Pollo Coca-Cola", "Coca-Cola light", "Coca-Cola Zero sin cafeína", "Fanta Zero", "Fanta fresa", "Nestea melocotón", "Aquarius Zero", "Agua con gas"])("no inventa marca/foto para %s", name => {
    expect(commonProductImage(name)).toBeUndefined();
  });
  it.each(["image", "imageUrl", "photoUrl"])("conserva la foto propia %s sin modificar precio ni mínimos", field => {
    const raw = { id: "partner", name: "Partner sintético", menu: [{ id: "p", name: "Producto", description: "", price: 9.21, modifiers: [{ id: "g", name: "Bebida", required: true, minSelections: 1, maxSelections: 1, optionItems: [{ id: "o", name: "Coca-Cola", price: 1, [field]: "/partner-photo.webp" }] }] }] };
    const before = JSON.stringify(raw);
    const item = mapPublicCatalogueRestaurant(raw)!.menu[0];
    expect(item.modifierGroups![0].options[0]).toMatchObject({ id: "o", image: "/partner-photo.webp", price: 1 });
    expect(item.modifierGroups![0].minSelections).toBe(1);
    expect(JSON.stringify(raw)).toBe(before);
  });
});
