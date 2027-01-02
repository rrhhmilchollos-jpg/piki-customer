import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Restaurant } from "../../../server/catalog";
import { mapPublicCataloguePayload } from "../../../server/publicCatalogAdapter";
import { catalogueBrowseFilter } from "@shared/catalogGeography";
import { isRestaurantOrderable } from "@shared/catalogAvailability";
import { canScheduleCustomerRestaurant, customerCatalogueUnavailableLabel, municipalCustomerCatalogue, strictOperationalZoneCatalogue, visibleCustomerCatalogue } from "./customerCatalogueView";
import { hasPublishedOrderAvailability } from "./customerCardSignals";
import { expansionAddressCandidate, expansionMunicipality, type ExpansionResolution } from "./expansion";
import { loadOfficialMunicipalities, type Municipality } from "./municipalities";
import { publishedHoursLabel } from "./publishedOpeningHours";
import { addBasketItem, emptyBasket, reconcileBasket } from "./customerBasket";

const resolution: ExpansionResolution = { resolutionToken: "fixture-only", city: "Xàtiva", localityCode: "46145", postalCode: "46800", province: "Valencia/València", label: "46800 · Xàtiva", precision: "postal", coverage: "address_required", latitude: 38.99, longitude: -0.52 };
const place: Municipality = expansionMunicipality(resolution);
const input = catalogueBrowseFilter("", place.name, null);
const atSunday1840 = new Date("2026-11-29T18:40:00+01:00");
function restaurant(id: string, extra: Partial<Restaurant> = {}): Restaurant {
  return { id: `fixture-${id}`, name: id, locality: "Xàtiva", postalCode: "46800", listingType: "official_partner", isActive: true, onboardingStatus: "approved", availabilityStatus: "available", isOpen: false, withinHours: false, canOrder: false, reason: "closed", category: "Kebab", menu: [{ id: `dish-${id}`, name: "Producto sintético", description: "", price: 10 }], partnerProfile: { timeZone: "Europe/Madrid", regularHours: { domingo: [{ open: "19:00", close: "23:30", endsNextDay: false }] }, hourOverrides: [] }, ...extra };
}
const shops = [
  restaurant("Alibaba Kebab Xàtiva", { isOpen: true, withinHours: true, canOrder: true, reason: "open", goldFounder: true, partnerProfile: { timeZone: "Europe/Madrid", regularHours: { domingo: [{ open: "18:00", close: "00:00", endsNextDay: true }] }, hourOverrides: [] } }),
  restaurant("Mr Rooster Xàtiva", { goldFounder: true }),
  restaurant("Kazoku Xàtiva", { category: "Japonesa", partnerProfile: { timeZone: "Europe/Madrid", regularHours: { domingo: [{ open: "19:30", close: "23:59", endsNextDay: false }] }, hourOverrides: [] } }),
  restaurant("Eleven Burgers Xàtiva", { category: "Hamburguesas", isOpen: undefined, withinHours: undefined, canOrder: undefined, reason: undefined }),
  restaurant("Kings Tacos Xàtiva", { category: "Tacos", postalCode: undefined }),
];

describe("46800 municipal catalogue: discovery is independent of runtime orderability", () => {
  it("retains >=3 real municipal business identities including closed and undefined states after public adaptation", async () => {
    const official = await loadOfficialMunicipalities();
    const mapped = mapPublicCataloguePayload({ restaurants: [...shops, restaurant("Kazoku Algemesí", { locality: "Algemesí", postalCode: "46680" })] })!;
    const visible = visibleCustomerCatalogue(municipalCustomerCatalogue(mapped, input, place, official));
    expect(visible).toHaveLength(5);
    expect(visible[0].name).toBe("Alibaba Kebab Xàtiva");
    expect(visible.map(row => row.name)).toEqual(expect.arrayContaining(shops.map(row => row.name)));
    expect(visible.map(row => row.name)).not.toContain("Kazoku Algemesí");
    expect(visible.find(row => row.name === "Eleven Burgers Xàtiva")?.canOrder).toBeUndefined();
    expect(visible.find(row => row.name === "Mr Rooster Xàtiva")?.canOrder).toBe(false);
  });
  it("a resolved CP uses municipality context, not strict postal metadata or centroid/pin confirmation", async () => {
    expect(input).toEqual({ locality: "Xàtiva" });
    expect(input).not.toHaveProperty("postalCode");
    expect(input).not.toHaveProperty("deliveryLocation");
    expect(expansionAddressCandidate(resolution)).toBeNull();
    const official = await loadOfficialMunicipalities();
    expect(municipalCustomerCatalogue(shops, input, place, official).map(row => row.name)).toContain("Kings Tacos Xàtiva");
    expect(municipalCustomerCatalogue(shops, { postalCode: "46800" }, place, official)).toHaveLength(4);
  });
  it("keeps all closed shops when there is no open business; does not turn this into a missing-coverage result", async () => {
    const closed = shops.map(row => ({ ...row, isOpen: false, withinHours: false, canOrder: false, reason: "closed" }));
    const visible = visibleCustomerCatalogue(municipalCustomerCatalogue(closed, input, place, await loadOfficialMunicipalities()));
    expect(visible).toHaveLength(5);
    expect(visible.every(row => !hasPublishedOrderAvailability(row))).toBe(true);
    expect(resolution.coverage).toBe("address_required");
  });
  it("shows the schedule of a closed shop and a distinct unavailable label for undefined runtime flags", () => {
    expect(customerCatalogueUnavailableLabel(shops[1])).toBe("Cerrado ahora");
    expect(publishedHoursLabel(shops[1], atSunday1840)).toContain("19:00");
    expect(customerCatalogueUnavailableLabel(shops[3])).toBe("Disponibilidad por confirmar");
    expect(hasPublishedOrderAvailability(shops[3])).toBe(false);
    expect(canScheduleCustomerRestaurant(shops[3])).toBe(false);
  });
  it.each([{ isOpen: false }, { withinHours: false }, { canOrder: false }, { canOrder: undefined }, { canOrder: undefined, orderable: true }])("never advertises immediate ordering with veto/unknown aggregate %j", change => {
    const candidate = { ...shops[0], ...change };
    expect(hasPublishedOrderAvailability(candidate)).toBe(false);
  });
  it.each([{ isOpen: undefined }, { withinHours: undefined }, { isOpen: undefined, withinHours: undefined }])("does not demand redundant legacy flags when canonical canOrder is positive %j", change => {
    expect(hasPublishedOrderAvailability({ ...shops[0], ...change })).toBe(true);
  });
  it("closed shops cannot create an immediate basket or retain a valid current basket", () => {
    expect(isRestaurantOrderable(shops[1])).toBe(false);
    expect(addBasketItem(emptyBasket, shops[1], shops[1].menu[0], [])).toBe(emptyBasket);
    const basket = addBasketItem(emptyBasket, shops[0], shops[0].menu[0], []);
    expect(reconcileBasket(basket, [{ ...shops[0], canOrder: false, isOpen: false, withinHours: false }]).invalidReason).toBeTruthy();
  });
  it("manual pause/inactive lifecycle is never bypassed by discovery or future schedule", async () => {
    const paused = { ...shops[0], isActive: false, canOrder: false, reason: "paused", withinHours: true };
    expect(municipalCustomerCatalogue([paused], input, place, await loadOfficialMunicipalities())).toEqual([]);
    expect(canScheduleCustomerRestaurant(paused)).toBe(false);
    expect(customerCatalogueUnavailableLabel(paused)).toBe("Pedidos pausados");
    expect(canScheduleCustomerRestaurant({ ...shops[1], reason: "paused" })).toBe(false);
    expect(canScheduleCustomerRestaurant(shops[0])).toBe(true); // Open partners may also accept future reservations.
    expect(canScheduleCustomerRestaurant(shops[1])).toBe(true); // Closed partners retain future-slot flow, not immediate ordering.
  });
  it("applies category/text filters to closed and undefined shops without accent-dependent name exclusion", async () => {
    const municipal = municipalCustomerCatalogue(shops, input, place, await loadOfficialMunicipalities());
    expect(visibleCustomerCatalogue(municipal, "rooster xativa", "Kebab").map(row => row.name)).toEqual(["Mr Rooster Xàtiva"]);
    expect(visibleCustomerCatalogue(municipal, "", "Hamburguesas").map(row => row.name)).toEqual(["Eleven Burgers Xàtiva"]);
    expect(visibleCustomerCatalogue(municipal, "kazoku", "Tacos")).toEqual([]);
    expect(visibleCustomerCatalogue(municipal)).toHaveLength(5);
  });
  it("municipality INE wins over an alias while a conflicting code/name or namesake province is excluded", () => {
    const alias = { ...shops[0], locality: "Játiva", localityCode: "46145" };
    const otherCode = { ...shops[1], localityCode: "46029" };
    const namesake = { ...shops[2], postalCode: "28001", provinceCode: "28", localityCode: undefined };
    expect(municipalCustomerCatalogue([alias, otherCode, namesake], input, place).map(row => row.id)).toEqual([alias.id]);
  });
  it.each(["array", "restaurants", "data.restaurants"])("does not truncate the API list after a visual first page or filter before considering later matches: %s", envelope => {
    // Current API is unpaginated. >20 records guards against first-page slice/limit regressions.
    const rows = Array.from({ length: 24 }, (_, index) => restaurant(`Tienda ${index}`, { localityCode: "46145", category: index === 23 ? "Última página" : "Kebab" }));
    const payload = envelope === "array" ? rows : envelope === "restaurants" ? { restaurants: rows } : { data: { restaurants: rows } };
    const mapped = mapPublicCataloguePayload(payload)!;
    const municipal = municipalCustomerCatalogue(mapped, input, place);
    expect(visibleCustomerCatalogue(municipal)).toHaveLength(24);
    expect(visibleCustomerCatalogue(municipal, "Tienda 23", "Última página").map(row => row.name)).toEqual(["Tienda 23"]);
  });
  it("open-first priority precedes founder/ETA, and does not mutate the published rows or flags", () => {
    const closedFounder = { ...shops[1], goldFounder: true, eta: "1 min" };
    const openNonFounder = { ...shops[0], goldFounder: false, eta: "50 min" };
    const source = [closedFounder, shops[3], openNonFounder];
    const snapshot = JSON.stringify(source);
    expect(visibleCustomerCatalogue(source)[0]).toBe(openNonFounder);
    expect(JSON.stringify(source)).toBe(snapshot);
  });
  it("separa el polígono COSTERA-CORREDOR y excluye Kazoku Algemesí", () => {
    const costera = strictOperationalZoneCatalogue([
      ...shops,
      restaurant("Kazoku Algemesí", { locality: "Algemesí", postalCode: "46680" }),
      restaurant("Otro local", { locality: "Canals" }),
      restaurant("Restaurante Chino Hong FaFa", { locality: "Canals", postalCode: "46650", category: "Cocina china" }),
      restaurant("Döner Kebab Canals", { locality: "Canals", postalCode: "46650", category: "Kebab" }),
      restaurant("Go Tacos", { locality: "Canals", postalCode: "46650", category: "FRENCH TACOS" }),
    ], { code: "46145", name: "Xàtiva", province: "Valencia/València" });
    expect(costera.map(row => row.name)).toEqual(expect.arrayContaining(["Alibaba Kebab Xàtiva", "Mr Rooster Xàtiva", "Kazoku Xàtiva", "Eleven Burgers Xàtiva", "Kings Tacos Xàtiva", "Restaurante Chino Hong FaFa", "Döner Kebab Canals", "Go Tacos"]));
    expect(costera.map(row => row.name)).not.toContain("Kazoku Algemesí");
    expect(costera.map(row => row.name)).not.toContain("Otro local");
  });
  it("mantiene Algemesí aislado y no aplica el filtro de nombres a una dirección exacta", () => {
    const algemesi = strictOperationalZoneCatalogue([
      restaurant("Kazoku Algemesí", { locality: "Algemesí" }),
      restaurant("Local Algemesí", { locality: "Algemesí" }),
      shops[0],
    ], { code: "46029", name: "Algemesí", province: "Valencia/València" });
    expect(algemesi.map(row => row.name)).toEqual(["Kazoku Algemesí", "Local Algemesí"]);
    expect(strictOperationalZoneCatalogue([shops[0]], { code: "46145", name: "Xàtiva", province: "Valencia/València" }, true)).toEqual([shops[0]]);
  });
  it("Home wires the tested view, does not apply an expansion-open visibility filter, and keeps pre-mutation positive ordering/pin guards", () => {
    const home = readFileSync(new URL("../pages/Home.tsx", import.meta.url), "utf8");
    expect(home).toContain("municipalCustomerCatalogue(publishedRestaurants, catalogInput, currentMunicipality, officialMunicipalities)");
    // Editorial home categories filter by their key without restoring the legacy search field.
    expect(home).toContain('visibleCustomerCatalogue(orderedRestaurants, "", categoryFilter)');
    expect(home).toContain("matchesHomeFoodCategory(restaurant, homeCategoryKey)");
    expect(home).not.toContain("&& (!expansionSelection || isExpansionRestaurantOpen(r))");
    expect(home).toContain("hasPublishedOrderAvailability as isRestaurantOrderable");
    expect(home).toContain("!isRestaurantOrderable(currentRestaurant) && !hasValidScheduledSlot(currentRestaurant)");
    expect(home).toContain("addressConfirmationMatches(draftConfirmation, verifiedLocation");
    const selection = home.slice(home.indexOf("const selectExpansionResolution"), home.indexOf("const applyReverseCandidate"));
    expect(selection).not.toContain("setDeliveryLocation(");
    expect(selection).not.toContain("setDeliveryAddressReviewed(true)");
  });
});
