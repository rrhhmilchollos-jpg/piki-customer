import { describe, expect, it } from "vitest";
import { buildOrderQuote, isRestaurantOrderable } from "./catalog";
import { mapPublicCataloguePayload } from "./publicCatalogAdapter";
import { filterCatalogue } from "../shared/catalogGeography";
import { getMenuItemUnitPrice, selectedOptionNames } from "../client/src/lib/menu";

const states = [
  { label: "null", fields: { allergens: null }, expected: null },
  { label: "undefined", fields: { allergens: undefined }, expected: null },
  { label: "absent", fields: {}, expected: null },
  { label: "empty legacy array", fields: { allergens: [] }, expected: [] },
  { label: "declared legacy array", fields: { allergens: ["Leche", "Gluten", "SÉSAMO", "Leche"] }, expected: ["Leche", "Gluten", "SÉSAMO", "Leche"] },
];
const modifierGroups = [
  { id: "size", name: "Tamaño", minSelections: 1, maxSelections: 1, options: [
    { id: "small", name: "Pequeño", price: 0 },
    { id: "large", name: "Grande", price: 2.15 },
  ] },
  { id: "extra", name: "Extras", maxSelections: 1, options: [
    { id: "sauce", name: "Salsa", price: 0.35 },
  ] },
];
// The adapter canonicalises an omitted optional minimum to zero. Keep the
// legacy input above unchanged and compare the full DTO, including exact prices.
const expectedModifierGroups = [
  { id: "size", name: "Tamaño", minSelections: 1, maxSelections: 1, options: [
    { id: "small", name: "Pequeño", price: 0 },
    { id: "large", name: "Grande", price: 2.15 },
  ] },
  { id: "extra", name: "Extras", minSelections: 0, maxSelections: 1, options: [
    { id: "sauce", name: "Salsa", price: 0.35 },
  ] },
];
function source(fields: Record<string, unknown>) {
  return {
    id: "fixture", name: "Restaurante sintético", locality: "Xàtiva", postalCode: "46800",
    category: "Hamburguesas", availabilityStatus: "available", isActive: true,
    onboardingStatus: "approved", isOpen: true, withinHours: true, canOrder: true,
    fee: 3.99, // Explicit fixture metadata; the adapter must never invent it.
    menu: [{ id: "dish", name: "Plato sintético", description: "Pollo, yogur y sésamo: no son una declaración de alérgenos.", price: 7.5, modifierGroups, ...fields }],
  };
}

describe("public catalogue · unknown allergen preservation", () => {
  it.each(states)("preserves $label across envelopes and public JSON DTOs", ({ fields, expected }) => {
    const restaurant = source(fields);
    for (const envelope of [[restaurant], { restaurants: [restaurant] }, { data: { restaurants: [restaurant] } }]) {
      const result = mapPublicCataloguePayload(envelope)!;
      expect(result[0].menu[0]).toHaveProperty("allergens", expected);
      expect(JSON.parse(JSON.stringify(result))[0].menu[0].allergens).toEqual(expected);
      expect(result[0].menu[0]).not.toHaveProperty("vegetarian");
      expect(result[0].menu[0]).not.toHaveProperty("popular");
      expect(result[0].menu[0]).not.toHaveProperty("tags");
    }
  });

  it("does not retain a stale declaration when a subsequent payload says unknown", () => {
    expect(mapPublicCataloguePayload([source({ allergens: ["Gluten"] })])![0].menu[0].allergens).toEqual(["Gluten"]);
    expect(mapPublicCataloguePayload([source({ allergens: null })])![0].menu[0].allergens).toBeNull();
  });

  it("fails unknown for malformed input instead of publishing a misleading partial list", () => {
    expect(mapPublicCataloguePayload([source({ allergens: ["Gluten", null] })])![0].menu[0].allergens).toBeNull();
  });

  it.each(states)("keeps exact variant/modifier amounts and quote criteria for $label", ({ fields, expected }) => {
    const catalogue = mapPublicCataloguePayload([source(fields)])!;
    const restaurant = catalogue[0];
    const item = restaurant.menu[0];
    expect(item.price).toBe(7.5);
    expect(item.modifierGroups).toEqual(expectedModifierGroups);
    expect(item.allergens).toEqual(expected);
    expect(isRestaurantOrderable(restaurant)).toBe(true);
    expect(filterCatalogue(catalogue, { locality: "Xàtiva", postalCode: "46800", category: "Hamburguesas" })).toEqual(catalogue);
    expect(filterCatalogue(catalogue, { locality: "Alzira" })).toEqual([]);
    expect(() => buildOrderQuote("fixture", [{ id: "dish", quantity: 1 }], catalogue)).toThrow("Selecciona al menos 1");
    const selections = [{ groupId: "size", optionIds: ["large"] }, { groupId: "extra", optionIds: ["sauce"] }];
    const quote = buildOrderQuote("fixture", [{ id: "dish", quantity: 2, selections }], catalogue).quote;
    expect(getMenuItemUnitPrice(item, selections)).toBe(10);
    expect(selectedOptionNames(item, selections)).toEqual(["Salsa", "Grande"]);
    expect(quote.displayLines[0].partnerUnitCents).toBe(1000);
    expect(quote.subtotalCents).toBe(2000);
    expect(quote.commissionCents).toBe(0);
    expect(quote.deliveryCents).toBe(399);
    expect(quote.serviceCents).toBe(200);
    expect(quote.totalCents).toBe(2599);
    expect(() => buildOrderQuote("fixture", [{ id: "dish", quantity: 1, selections: [{ groupId: "size", optionIds: ["small", "large"] }] }], catalogue)).toThrow("Puedes elegir hasta 1");
    for (const veto of [{ canOrder: false }, { isOpen: false }, { isActive: false }, { availabilityStatus: "coming_soon" }, { onboardingStatus: "pending_review" }]) {
      const mapped = mapPublicCataloguePayload([{ ...source(fields), ...veto }])!;
      if ("availabilityStatus" in veto) { expect(mapped).toHaveLength(1); expect(mapped[0].menu.length).toBeGreaterThan(0); expect(mapped[0].menu.every((item: any) => item.orderable === false && item.available === false)).toBe(true); expect(isRestaurantOrderable(mapped[0])).toBe(false); }
      else if ("isActive" in veto || "onboardingStatus" in veto) expect(mapped).toEqual([]);
      else expect(isRestaurantOrderable(mapped[0])).toBe(false);
    }
  });

  it("keeps explicit diet/popularity flags but never derives them from unknown allergens", () => {
    const result = mapPublicCataloguePayload([source({ allergens: null, vegetarian: false, popular: true })])![0].menu[0];
    expect(result).toMatchObject({ allergens: null, vegetarian: false, popular: true });
  });

  it.each(states)("keeps paused products excluded and never supplies fallback products for $label", ({ fields }) => {
    const restaurant = source(fields);
    const paused = { ...restaurant.menu[0], available: false };
    expect(mapPublicCataloguePayload([{ ...restaurant, menu: [paused] }])).toEqual([]);
    expect(mapPublicCataloguePayload([{ ...restaurant, menu: [] }])).toEqual([]);
    expect(mapPublicCataloguePayload({})).toBeNull();
  });
});
