import { isRestaurantOrderable } from "../../../shared/catalogAvailability";
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { catalogueWithLinkedRestaurant, GO_TACOS_CANALS, restaurantIdentifierFromSearch, restaurantLinkIdentifier, restaurantMatchesIdentifier } from "./restaurantLinks";
import { findRestaurant, type Restaurant } from "../../../server/catalog";
import { addBasketItem, emptyBasket, reconcileBasket } from "./customerBasket";

const fixture = (id: string, slug: string, locality: string): Restaurant => ({ id, slug, locality, name: slug, listingType: "official_partner", isActive: true, onboardingStatus: "approved", availabilityStatus: "available", canOrder: true,
  menu: [{ id: "dish", name: "Plato offline", description: "", price: 10 }] });
const canals = fixture("6b16d1cf367d11fe992221d6", GO_TACOS_CANALS, "Canals");
const xativa = fixture("6af3dac6508226eb18543af6", "kazoku-xativa-mwbj9yzr", "Xàtiva");
const algemesi = fixture("6af5b418579fe6af2a8bb834", "kazoku-algemesi-mwdjf1zd", "Algemesí");

describe("cartas públicas con identidad exacta", () => {
  it.each([canals, xativa, algemesi])("resolves the public id and exact slug for $locality without names", restaurant => {
    expect(restaurantIdentifierFromSearch(`?restaurant=${restaurant.slug}&category=sushi`)).toBe(restaurant.slug);
    expect(restaurantIdentifierFromSearch(`?restaurant=${restaurant.id}`)).toBe(restaurant.id);
    expect(restaurantMatchesIdentifier(restaurant, restaurant.slug!)).toBe(true);
    expect(restaurantMatchesIdentifier(restaurant, restaurant.id)).toBe(true);
    expect(findRestaurant(restaurant.slug!, [canals, xativa, algemesi])).toBe(restaurant);
    expect(findRestaurant(restaurant.id, [canals, xativa, algemesi])).toBe(restaurant);
  });
  it.each([null, "", "../kazoku", "Go Tacos", "kazoku?foo=1", "<script>", "a".repeat(161)])("rejects unsafe identifiers %j", identifier => {
    expect(restaurantLinkIdentifier(identifier)).toBeNull();
  });
  it("does not match a different branch, partial slug or display name", () => {
    expect(findRestaurant("kazoku", [xativa, algemesi])).toBeUndefined();
    expect(restaurantMatchesIdentifier(xativa, algemesi.slug!)).toBe(false);
    expect(restaurantMatchesIdentifier(xativa, "Kazoku Xàtiva")).toBe(false);
    expect(restaurantMatchesIdentifier(null, "missing")).toBe(false);
  });
  it.each([{ isActive: false }, { onboardingStatus: "pending_review" as const }, { name: "Nakama Sushi Xàtiva" }])("never opens an unpublished/hidden restaurant: %j", patch => {
    expect(restaurantMatchesIdentifier({ ...canals, ...patch }, canals.slug!)).toBe(false);
  });
  it("opens a coming-soon partner card but never as an orderable target", () => {
    const soon = { ...canals, availabilityStatus: "coming_soon" as const, canOrder: false, orderable: false, menu: [] };
    expect(restaurantMatchesIdentifier(soon, canals.slug!)).toBe(true);
    expect(isRestaurantOrderable(soon)).toBe(false);
  });
  it("adds a direct public menu outside default Xàtiva without changing rows, address, quantities or existing basket", () => {
    const catalogue = [xativa]; const address = { label: "Dirección de prueba", latitude: 39, longitude: -.5 };
    const basket = addBasketItem(emptyBasket, xativa, xativa.menu[0], [], 2);
    const snapshot = JSON.stringify({ catalogue, basket, address });
    const merged = catalogueWithLinkedRestaurant(catalogue, canals)!;
    expect(merged).toEqual([xativa, canals]);
    expect(reconcileBasket(basket, merged)).toBe(basket);
    expect(JSON.stringify({ catalogue, basket, address })).toBe(snapshot);
    expect(catalogueWithLinkedRestaurant(undefined, canals)).toBeUndefined();
    const scoped = { ...canals, canOrder: false, fee: 7 };
    expect(catalogueWithLinkedRestaurant([scoped], canals)).toEqual([scoped]);
  });
  it("wires canonical byId, independent modal refresh and existing basket/quote safeguards", () => {
    const home = readFileSync(new URL("../pages/Home.tsx", import.meta.url), "utf8");
    const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
    expect(home).toContain("trpc.catalog.byId.useQuery({ id: restaurantLink.identifier");
    expect(home).toContain("const refreshed = direct ? linkedRestaurant : restaurants.find");
    // La Home de referencia no lleva banners/CTAs duplicados de Go Tacos sobre las ciudades ni bajo categorías.
    expect(home).not.toContain("onClick={() => openRestaurantLink(GO_TACOS_CANALS)}");
    expect(home).toContain("useRestaurantLink()");
    expect(home).toContain("restoreStoredBasket(stored, menuCatalogue || publishedRestaurants)");
    expect(home).toContain("quoteReadyForCheckout");
    expect(home).toContain("expectation: submittedQuote.expectation");
    expect(app).toContain("default: module.LiveLocalSeoPage");
  });
});
