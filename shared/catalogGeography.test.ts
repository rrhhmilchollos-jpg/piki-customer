import { describe, expect, it } from "vitest";
import type { Restaurant } from "../server/catalog";
import { mapPublicCataloguePayload } from "../server/publicCatalogAdapter";
import { isRestaurantOrderable } from "./catalogAvailability";
import { catalogueBrowseFilter, catalogueFounderPriority, filterCatalogue, publishedCatalogueLocalities } from "./catalogGeography";

// Synthetic contract fixtures only. These are not imported restaurant/menu records.
const catalogue: Restaurant[] = [
  { id: "fixture-xativa", name: "Partner de prueba Xàtiva", locality: "Xàtiva", postalCode: "46800", category: "Kebab", menu: [] },
  { id: "fixture-kazoku", name: "Kazoku · fixture sintético", locality: "Algemesí", postalCode: "46680", goldenFounder: true, availabilityStatus: "coming_soon", isActive: false, onboardingStatus: "pending_review", canOrder: false, menu: [] },
  { id: "fixture-unknown", name: "Sin localidad", menu: [] },
];

describe("published multi-locality catalogue browsing", () => {
  it("offers only actual API-provided locality labels and never fills in an unknown location", () => {
    expect(publishedCatalogueLocalities(catalogue)).toEqual(["Algemesí", "Xàtiva"]);
    expect(publishedCatalogueLocalities(catalogue.filter((r) => r.id !== "fixture-kazoku"))).toEqual(["Xàtiva"]);
    expect(publishedCatalogueLocalities([])).toEqual([]);
  });

  it("matches accent/case variants without mixing Xàtiva into Algemesí", () => {
    expect(filterCatalogue(catalogue, { locality: "  ALGEMESI  " }).map((r) => r.id)).toEqual(["fixture-kazoku"]);
    expect(filterCatalogue(catalogue, { locality: "xativa", query: "XÀTIVA" }).map((r) => r.id)).toEqual(["fixture-xativa"]);
    expect(filterCatalogue(catalogue, { locality: "Canals" })).toEqual([]);
  });

  it("never lets postal code silently override a contradictory locality", () => {
    expect(filterCatalogue(catalogue, { locality: "Algemesí", postalCode: "46800" })).toEqual([]);
    expect(filterCatalogue(catalogue, { locality: "Algemesí", postalCode: "46680" })).toEqual([catalogue[1]]);
  });

  it("browses a city independently of the delivery address and its postal code", () => {
    expect(catalogueBrowseFilter("Calle de prueba, 46800, Xàtiva", "Algemesí")).toEqual({ locality: "Algemesí" });
    expect(catalogueBrowseFilter("Calle de prueba, 46800, Xàtiva", null)).toEqual({ postalCode: "46800" });
    expect(catalogueBrowseFilter("Calle de prueba, Xàtiva", null)).toEqual({ locality: "Xàtiva" });
  });

  it("keeps every published merchant visible before the customer chooses an address or locality", () => {
    expect(filterCatalogue(catalogue, catalogueBrowseFilter("", null, null))).toEqual(catalogue);
  });

  it("excludes a synthetic pending founder from partner lists without creating menu or coverage", () => {
    const mapped = mapPublicCataloguePayload({ restaurants: [catalogue[1]] }) ?? [];
    expect(mapped).toEqual([]);
    expect(filterCatalogue(mapped, { locality: "Algemesi" })).toEqual([]);
    expect(isRestaurantOrderable(catalogue[1])).toBe(false);
  });

  it("grants founder placement only from API flags, not a name or municipality", () => {
    expect(catalogueFounderPriority(catalogue[1])).toBe(0);
    expect(catalogueFounderPriority({ id: "guess", name: "Mr Rooster Xàtiva", menu: [] })).toBe(1);
    expect(catalogueFounderPriority({ id: "gold", name: "Otro partner", goldFounder: true, menu: [] })).toBe(0);
  });

  it("deduplicates accent variants without introducing new municipalities", () => {
    expect(publishedCatalogueLocalities([catalogue[1], { ...catalogue[1], locality: "Algemesi" }])).toHaveLength(1);
  });
});
