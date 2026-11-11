import { describe, expect, expectTypeOf, it } from "vitest";
import type { MenuItem, Restaurant } from "../server/catalog";
import { normalizeMenuAllergens, type MenuAllergens } from "./menuAllergens";

describe("allergen declarations · shared contract", () => {
  it("accepts null, undefined and legacy arrays in the public product DTO", () => {
    expectTypeOf<MenuItem["allergens"]>().toEqualTypeOf<string[] | null | undefined>();
    expectTypeOf<MenuAllergens>().toEqualTypeOf<string[] | null>();
    const base = { id: "fixture", name: "Fixture sintético", description: "", price: 7.5 };
    const menu: MenuItem[] = [
      { ...base, allergens: null },
      { ...base, allergens: undefined },
      { ...base },
      { ...base, allergens: [] },
      { ...base, allergens: ["Gluten", "Leche"] },
    ];
    const restaurant: Restaurant = { id: "fixture", name: "Fixture sintético", menu };
    expect(restaurant.menu).toHaveLength(5);
    // @ts-expect-error Allergen declarations cannot contain non-string values.
    const invalid: MenuItem["allergens"] = [42];
    expect(invalid).toEqual([42]);
  });

  it.each([null, undefined, "Gluten", {}, ["Gluten", null], ["Gluten", 42], [""], ["  "]])(
    "keeps missing/malformed declarations unknown (%j)", value => {
      expect(normalizeMenuAllergens(value)).toBeNull();
    }
  );

  it("preserves an explicitly empty legacy array without treating it as a safety claim", () => {
    expect(normalizeMenuAllergens([])).toEqual([]);
  });

  it("preserves every supplied name, its order, casing, whitespace and duplicates exactly", () => {
    const declared = ["Leche", "Gluten", "SÉSAMO", " Leche ", "Leche"];
    const mapped = normalizeMenuAllergens(declared);
    expect(mapped).toEqual(declared);
    expect(mapped).not.toBe(declared);
    expect(declared).toEqual(["Leche", "Gluten", "SÉSAMO", " Leche ", "Leche"]);
  });
});
