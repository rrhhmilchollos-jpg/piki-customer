import { describe, expect, it, vi } from "vitest";
import { createElement, isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import type { Restaurant } from "../../../server/catalog";
import { findRestaurant } from "../../../server/catalog";
import { isRestaurantOrderable } from "../../../shared/catalogAvailability";
import { mapPublicCataloguePayload } from "../../../server/publicCatalogAdapter";
import { isCustomerVisibleRestaurant } from "./customerCatalogPolicy";
import { visibleAnnouncements, parsePartnerInformation } from "./customerAnnouncements";
import { InformationalMenu, KazokuPartners } from "../components/KazokuPartners";
const fixture: Restaurant = {
  id: "synthetic-partner", name: "Partner sintético", slug: "synthetic-partner", listingType: "official_partner",
  isActive: true, onboardingStatus: "approved", availabilityStatus: "available", canOrder: true,
  menu: [{ id: "dish", name: "Plato", description: "", price: 7.5 }],
};
describe("public partner publication across Customer lists and details", () => {
  it.each(["official_partner", "restaurant", undefined])("keeps an approved operational %s partner without double markup", listingType => {
    const row = { ...fixture, listingType };
    if (listingType === undefined) delete row.listingType;
    expect(isCustomerVisibleRestaurant(row)).toBe(true);
    const catalogue = mapPublicCataloguePayload([row])!;
    expect(catalogue).toHaveLength(1);
    expect(findRestaurant(row.id, catalogue)?.menu[0].price).toBe(7.5);
    expect(isRestaurantOrderable(catalogue[0])).toBe(true);
  });
  it.each([
    { listingType: "local_directory" }, { listingType: "local_directory", canOrder: true, orderable: true },
    { listingType: "unknown" }, { listingType: null }, { fulfillmentMode: "assisted_purchase" },
    { isActive: false }, { onboardingStatus: "draft" }, { onboardingStatus: "pending_review" },
    { onboardingStatus: "suspended" }, { onboardingStatus: undefined }, { availabilityStatus: "coming_soon", isActive: false },
    { availabilityStatus: undefined }, { menu: [] }, { menu: undefined }, { internalDemo: true }, { slug: "partner-test" },
  ])("excludes unsafe lifecycle %j from list, detail and UI", override => {
    const row = { ...fixture, ...override };
    expect(isCustomerVisibleRestaurant(row as Restaurant)).toBe(false);
    for (const payload of [[row], { restaurants: [row] }, { data: { restaurants: [row] } }]) {
      const catalogue = mapPublicCataloguePayload(payload)!;
      expect(catalogue).toEqual([]);
      expect(findRestaurant(fixture.id, catalogue)).toBeUndefined();
    }
  });
  it("lists coming_soon partners as visible but never orderable", () => {
    const row = { ...fixture, availabilityStatus: "coming_soon" as const, canOrder: false, orderable: false, menu: [], upcomingMessage: "Próximamente en PIKI Delivery" };
    expect(isCustomerVisibleRestaurant(row)).toBe(true);
    for (const payload of [[row], { restaurants: [row] }, { data: { restaurants: [row] } }]) {
      const catalogue = mapPublicCataloguePayload(payload)!;
      expect(catalogue).toHaveLength(1);
      expect(findRestaurant(fixture.id, catalogue)?.availabilityStatus).toBe("coming_soon");
      expect(isRestaurantOrderable(catalogue[0])).toBe(false);
    }
  });
});
const information = parsePartnerInformation({ partners: [
  { id: "6af3dac6508226eb18543af6", slug: "kazoku-xativa", locality: "Xàtiva" },
  { id: "6af5b418579fe6af2a8bb834", slug: "kazoku-algemesi", locality: "Algemesí" },
].map(identity => ({ ...identity, name: "Kazoku", province: "Valencia", postalCode: null, address: null, phone: null, category: "Japonesa", cuisine: "Japonesa", listingType: "official_partner", informational: true, canOrder: false, orderable: false, menuStatus: "pending_validation", message: "Pedidos todavía no habilitados. Carta informativa pendiente de validación.", deliveryFeeCents: 399, openingHours: null, menuRevision: 1, sourceItemCount: 1, omittedItemIds: [], menu: [{ id: "synthetic-dish", name: "Plato sintético", description: null, category: "Entrantes", price: 5.9, allergens: null, informationPending: false, available: false, orderable: false }] })) });
describe("real API Kazoku information, never a checkout target", () => {
  it("shows only API informational partners; no static fallback or duplicate normal lane", () => {
    const pending = { ...fixture, slug: "kazoku-xativa", name: "Kazoku", locality: "Xàtiva", isActive: false, menu: [] };
    expect(visibleAnnouncements([pending], null)).toEqual([]);
    expect(visibleAnnouncements([pending], null, "", "Todos", information)).toHaveLength(2);
    expect(visibleAnnouncements([{ ...fixture, listingType: "local_directory" }], null, "", "Todos", information)).toEqual(information);
    expect(visibleAnnouncements([{ ...fixture, slug: "kazoku-xativa", locality: "Xàtiva" }], null, "", "Todos", information).map(a => a.slug)).toEqual(["kazoku-algemesi"]);
    for (const announcement of information) {
      expect(announcement.canOrder).toBe(false);
      expect(announcement.menu.every(item => item.available === false && item.orderable === false)).toBe(true);
      expect(isRestaurantOrderable(announcement)).toBe(false);
    }
  });
  it("renders neutral labels and an information-only button without soon, activation or request promises", () => {
    const onOpen = vi.fn();
    const element = KazokuPartners({ announcements: information, onOpen, onOpenRestaurant: vi.fn() });
    const html = renderToStaticMarkup(element);
    expect(html).toContain("Partner PIKI · Xàtiva");
    expect(html).toContain("Partner PIKI · Algemesí");
    expect(html).toContain("Pedidos todavía no habilitados");
    expect(html).toContain("Consultar carta · sólo lectura");
    expect(html).not.toMatch(/Próximamente|muy pronto|próxima apertura|Ya disponible|Solicitar PIKI/i);
    const visit = (node: ReactNode): void => {
      if (Array.isArray(node)) { node.forEach(visit); return; }
      if (!isValidElement<{ children?: ReactNode; onClick?: () => void }>(node)) return;
      if (node.type === "button") node.props.onClick?.();
      visit(node.props.children);
    };
    visit(element);
    expect(onOpen.mock.calls.map(([a]) => a.slug)).toEqual(information.map(a => a.slug));
    for (const announcement of information) {
      const detail = renderToStaticMarkup(createElement(InformationalMenu, { announcement }));
      expect(detail).toContain("Pedidos todavía no habilitados");
      expect(detail).toContain("Plato sintético");
      expect(detail).not.toMatch(/Solicitar PIKI|Próximamente|muy pronto|Ya disponible|Añadir|href=/i);
    }
  });
  it("removes the generic soon banner and unconfirmed static brands, preserving partner detail guards", () => {
    const home = readFileSync(new URL("../pages/Home.tsx", import.meta.url), "utf8");
    expect(home).not.toContain("Disponible muy pronto en más zonas");
    expect(home).not.toContain("Quiero enterarme primero");
    expect(home).not.toMatch(/expandingPartners|Leroy Merlin|Decathlon|Sprinter/);
    expect(home).toContain("selectedRestaurant && isCustomerVisibleRestaurant(selectedRestaurant)");
  });
});
