import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement, isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { parsePartnerInformation, loadPartnerInformation, partnerCatalogueLocalities, visibleAnnouncements } from "./customerAnnouncements";
import { InformationalCatalogueLinks, InformationalMenu } from "../components/KazokuPartners";
import { isRestaurantOrderable } from "../../../shared/catalogAvailability";
import type { Restaurant } from "../../../server/catalog";
import { publishedCatalogueLocalities } from "../../../shared/catalogGeography";
import { isCustomerVisibleRestaurant } from "./customerCatalogPolicy";

function payload() {
  return { partners: [
    { id: "6af3dac6508226eb18543af6", slug: "kazoku-xativa", name: "Kazoku Xàtiva", locality: "Xàtiva", address: "Stored X address", phone: "Stored X phone" },
    { id: "6af5b418579fe6af2a8bb834", slug: "kazoku-algemesi", name: "Kazoku Algemesí", locality: "Algemesí", address: "Stored Alg address", phone: "Stored Alg phone" },
  ].map(identity => ({ ...identity, province: "Valencia", postalCode: null, category: "Japonesa", cuisine: "Japonesa", listingType: "official_partner", informational: true, canOrder: false, orderable: false, menuStatus: "pending_validation", message: "Pedidos todavía no habilitados.", deliveryFeeCents: 399, openingHours: { timeZone: "Europe/Madrid", regular: { lunes: [{ open: "11:30", close: "16:30", endsNextDay: false }, { open: "19:30", close: "00:00", endsNextDay: true }] }, overrides: [] }, menuRevision: 1, sourceItemCount: 3, omittedItemIds: ["kazoku-43"], menu: [
    { id: "kazoku-01", name: `Stored dish ${identity.slug}`, description: "Stored description", category: "Ensalada", price: 8.15, allergens: null, informationPending: false, available: false, orderable: false },
    { id: "kazoku-18", name: "Stored ambiguous dish", description: null, category: "Platos fritos", price: 4.72, allergens: null, informationPending: true, available: false, orderable: false },
  ] })) };
}
afterEach(() => vi.unstubAllGlobals());

describe("public Kazoku read-only information", () => {
  it("fetches only the fixed public endpoint and uses no static menus or contact substitution", async () => {
    const value = payload();
    const fetch = vi.fn(async () => ({ ok: true, json: async () => value }));
    vi.stubGlobal("fetch", fetch);
    const controller = new AbortController();
    const information = await loadPartnerInformation("https://api.example.test", controller.signal);
    expect(fetch).toHaveBeenCalledExactlyOnceWith("https://api.example.test/api/v1/catalog/partner-information", { signal: controller.signal, headers: { Accept: "application/json" } });
    expect(information.map(row => row.phone)).toEqual(["Stored X phone", "Stored Alg phone"]);
    expect(information.map(row => row.menu[0].name)).toEqual(["Stored dish kazoku-xativa", "Stored dish kazoku-algemesi"]);
    expect(information.every(row => !isRestaurantOrderable(row))).toBe(true);
    expect(information[0].menu[0].allergens).toBeNull();
  });
  it("fails closed on HTTP errors, malformed payload, unauthorized IDs and orderable flags", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false })));
    await expect(loadPartnerInformation("https://api.example.test")).rejects.toThrow();
    for (const override of [{ id: "other-id" }, { informational: false }, { canOrder: true }, { orderable: true }, { listingType: "local_directory" }, { locality: null }, { menu: [{ available: true }] }]) {
      const value = payload(); Object.assign(value.partners[0], override);
      expect(() => parsePartnerInformation(value)).toThrow();
    }
    expect(() => parsePartnerInformation({ partners: [payload().partners[0], payload().partners[0]] })).toThrow(/Duplicate/);
    expect(() => parsePartnerInformation({ restaurants: [] })).toThrow();
    expect(parsePartnerInformation({ partners: [] })).toEqual([]);
  });
  it("rejects duplicate slugs even for distinct authorized IDs before resolving the current selection", async () => {
    const value = payload();
    value.partners[1].slug = value.partners[0].slug;
    expect(value.partners[0].id).not.toBe(value.partners[1].id);
    expect(() => parsePartnerInformation(value)).toThrow(/Duplicate informational partner slug/);
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => value })));
    await expect(loadPartnerInformation("https://api.example.test")).rejects.toThrow(/Duplicate.*slug/);
    const current = parsePartnerInformation(payload());
    expect(current.find(row => row.slug === "kazoku-algemesi")?.id).toBe("6af5b418579fe6af2a8bb834");
  });
  it("includes both API-only localities without a static fallback or commercial records", () => {
    const information = parsePartnerInformation(payload());
    const before = JSON.stringify(information);
    expect(partnerCatalogueLocalities([], information)).toEqual(["Algemesí", "Xàtiva"]);
    expect(partnerCatalogueLocalities([], information.slice(1))).toEqual(["Algemesí"]);
    expect(partnerCatalogueLocalities([], [])).toEqual([]);
    expect(information.every(row => !isRestaurantOrderable(row))).toBe(true);
    expect(JSON.stringify(information)).toBe(before);
  });
  it("merges locality labels accent-insensitively, excludes unpublished commerce and never mutates menus", () => {
    const information = parsePartnerInformation(payload());
    const normal: Restaurant = { id: "synthetic-partner", slug: "synthetic-partner", name: "Partner sintético", locality: "Xativa", listingType: "official_partner", isActive: true, onboardingStatus: "approved", availabilityStatus: "available", canOrder: true, menu: [{ id: "ready", name: "Plato sintético", description: "", price: 5 }] };
    const published = [normal, { ...normal, id: "synthetic-hidden", locality: "Madrid", onboardingStatus: "pending_review" }];
    const before = JSON.stringify({ published, information });
    const labels = publishedCatalogueLocalities(published.filter(isCustomerVisibleRestaurant));
    expect(partnerCatalogueLocalities(labels, visibleAnnouncements(published, null, "", undefined, information))).toEqual(["Algemesí", "Xativa"]);
    expect(partnerCatalogueLocalities(labels, [])).toEqual(["Xativa"]);
    expect(JSON.stringify({ published, information })).toBe(before);
    expect(published[0].menu[0].price).toBe(5);
  });
  it("offers both API-only explore links without implicit example-address selection and respects explicit Algemesí", () => {
    const information = parsePartnerInformation(payload());
    const announcements = visibleAnnouncements([], null, "", "Todos", information);
    const onOpen = vi.fn();
    const element = InformationalCatalogueLinks({ announcements, onOpen });
    const html = renderToStaticMarkup(element);
    expect(html.match(/<button/g)).toHaveLength(2);
    expect(html).toContain("Kazoku Xàtiva · Xàtiva");
    expect(html).toContain("Kazoku Algemesí · Algemesí");
    expect(html).toContain("Sólo lectura");
    expect(html).not.toMatch(/Añadir|carrito|checkout|href=|exclusiv|Ya disponible/i);
    const visit = (node: ReactNode): void => {
      if (Array.isArray(node)) { node.forEach(visit); return; }
      if (!isValidElement<{ children?: ReactNode; onClick?: () => void }>(node)) return;
      if (node.type === "button") node.props.onClick?.();
      visit(node.props.children);
    };
    visit(element);
    expect(onOpen.mock.calls.map(([row]) => row.slug)).toEqual(["kazoku-xativa", "kazoku-algemesi"]);
    const selected = visibleAnnouncements([], { name: "Algemesi", province: "Valencia" }, "", "Todos", information);
    const selectedHtml = renderToStaticMarkup(createElement(InformationalCatalogueLinks, { announcements: selected, onOpen }));
    expect(selectedHtml).toContain("Kazoku Algemesí");
    expect(selectedHtml).not.toContain("Kazoku Xàtiva");
    expect(renderToStaticMarkup(createElement(InformationalCatalogueLinks, { announcements: [], onOpen }))).toBe("");
  });
  it("filters explicit municipalities, accents, search and cuisine, and suppresses the normal lane", () => {
    const information = parsePartnerInformation(payload());
    expect(visibleAnnouncements([], null, "", "Todos", information)).toHaveLength(2);
    expect(visibleAnnouncements([], { code: "46145", name: "Xativa" }, "", "Japonesa", information).map(row => row.slug)).toEqual(["kazoku-xativa"]);
    expect(visibleAnnouncements([], { name: "Algemesi" }, "kazoku", "Todos", information).map(row => row.slug)).toEqual(["kazoku-algemesi"]);
    expect(visibleAnnouncements([], { name: "Madrid" }, "", "Todos", information)).toEqual([]);
    expect(visibleAnnouncements([], null, "no match", "Todos", information)).toEqual([]);
    expect(visibleAnnouncements([], null, "", "Pizza", information)).toEqual([]);
    const normal = { id: information[0].id, slug: information[0].slug, name: information[0].name, menu: [{ id: "ready", name: "Ready", description: "", price: 5 }], isActive: true, onboardingStatus: "approved", availabilityStatus: "available", listingType: "official_partner" };
    expect(visibleAnnouncements([normal], null, "", "Todos", information).map(row => row.slug)).toEqual(["kazoku-algemesi"]);
  });
  it("renders only source text and final price, pending allergens, exclusions and no add-to-cart controls", () => {
    const announcement = parsePartnerInformation(payload())[0];
    const html = renderToStaticMarkup(createElement(InformationalMenu, { announcement }));
    expect(html).toContain("Stored dish kazoku-xativa"); expect(html).toContain("Stored description");
    expect(html).toContain("8,15"); expect(html).toContain("3,99"); expect(html).not.toMatch(/18\s*%|comisión|commissionRateBps|tasa|deal/i);
    expect(html).toContain("Producto 43 excluido"); expect(html).toContain("pendiente de aclaración");
    expect(html).toContain("no significa ausencia de alérgenos"); expect(html).toContain("19:30–00:00 (día siguiente)");
    expect(html).not.toMatch(/<button|Añadir|Ya disponible|activo operativo|Próximamente|muy pronto|checkout|href=/i);
    announcement.menu.push({ ...announcement.menu[0], id: "kazoku-43", name: "PRIVATE_ILLEGIBLE_SENTINEL" });
    expect(renderToStaticMarkup(createElement(InformationalMenu, { announcement }))).not.toContain("PRIVATE_ILLEGIBLE_SENTINEL");
  });
  it("preserves source-confirmed names/descriptions for 18/42 while food information and null allergens remain pending", () => {
    const announcement = parsePartnerInformation(payload())[0];
    Object.assign(announcement.menu[1], { name: "SOURCE_CONFIRMED_NAME_18", description: "SOURCE_CONFIRMED_DESCRIPTION_18" });
    announcement.menu.push({ ...announcement.menu[1], id: "kazoku-42", name: "SOURCE_CONFIRMED_NAME_42", description: "SOURCE_CONFIRMED_DESCRIPTION_42" });
    const before = JSON.stringify(announcement);
    const html = renderToStaticMarkup(createElement(InformationalMenu, { announcement }));
    for (const id of [18, 42]) {
      expect(html).toContain(`SOURCE_CONFIRMED_NAME_${id}`);
      expect(html).toContain(`SOURCE_CONFIRMED_DESCRIPTION_${id}`);
    }
    expect(html.match(/Información alimentaria y alérgenos pendientes de validación;/g)).toHaveLength(1);
    expect(html).toContain("los alérgenos declarados aparecen junto a cada producto cuando el local los ha facilitado");
    expect(html).toContain("no significa ausencia de alérgenos");
    expect(html).not.toMatch(/Nombre o composición pendiente|nombre incorrecto|sin alérgenos|seguro para/i);
    expect(announcement.menu.filter(item => ["kazoku-18", "kazoku-42"].includes(item.id)).every(item => item.allergens === null && item.informationPending)).toBe(true);
    expect(JSON.stringify(announcement)).toBe(before);
  });
  it("requires no private commission rate, strips legacy rates and never recomputes final menu prices", () => {
    const value = payload();
    const baseline = parsePartnerInformation(value);
    expect(baseline.map(row => row.menu.map(item => item.price))).toEqual([[8.15, 4.72], [8.15, 4.72]]);
    for (const rate of [0, 1800, 2000]) {
      Object.assign(value.partners[0], { commissionRateBps: rate });
      const parsed = parsePartnerInformation(value);
      expect(parsed).toEqual(baseline);
      expect(parsed.every(row => !("commissionRateBps" in row))).toBe(true);
      const html = renderToStaticMarkup(createElement(InformationalMenu, { announcement: parsed[0] }));
      expect(html).toContain("8,15");
      expect(html).toContain("4,72");
      expect(html).not.toMatch(/comisión|commissionRateBps|18\s*%|tasa|deal/i);
    }
  });
  it("preserves null vs explicit arrays and strips unexpected private fields", () => {
    const value = payload();
    Object.assign(value.partners[0], { token: "PRIVATE_SENTINEL", bank: "PRIVATE_SENTINEL", partnerProfile: { legalName: "PRIVATE_SENTINEL" } });
    Object.assign(value.partners[0].menu[0], { account: "PRIVATE_SENTINEL" });
    const json = JSON.stringify(parsePartnerInformation(value));
    expect(json).not.toContain("PRIVATE_SENTINEL");
    expect(parsePartnerInformation(value)[0].menu[0].allergens).toBeNull();
    Object.assign(value.partners[0].menu[0], { allergens: [] });
    expect(parsePartnerInformation(value)[0].menu[0].allergens).toEqual([]);
  });
  it("home keeps informational records out of all cart/order inputs and clears stale info on query failure", () => {
    const home = readFileSync(new URL("../pages/Home.tsx", import.meta.url), "utf8");
    expect(home).toContain("loadPartnerInformation(API_URL, signal)");
    expect(home).toContain("partnerInformationQuery.isError ? []");
    expect(home).toContain('visibleAnnouncements(publishedRestaurants || [], catalogueMunicipality, "", undefined, partnerInformation)');
    expect(home).toContain("const selectedAnnouncement = currentInformation.find");
    expect(home).not.toContain("onOpen={announcement => setSelectedAnnouncementSlug(announcement.slug)}");
    expect(home).not.toContain("const catalogueLocalities = useMemo(() => partnerCatalogueLocalities(");
    expect(home).not.toContain("publishedCatalogueLocalities(");
    expect(home).not.toContain("<InformationalCatalogueLinks");
    expect(home).not.toContain("<KazokuPartners");
    expect(home).toContain("const raw = deliveryMunicipality || browseMunicipality;");
    expect(home).not.toContain("currentMunicipality || (catalogInput.locality");
    expect(home).not.toContain("kazokuAnnouncements");
    expect(home).not.toMatch(/setBasket\([^;]*partnerInformation|setSelectedRestaurant\(announcement|reconcileBasket\([^;]*partnerInformation/);
    const component = readFileSync(new URL("../components/KazokuPartners.tsx", import.meta.url), "utf8");
    expect(component).toContain("<Dialog open");
    expect(component).not.toMatch(/addBasketItem|basketQuoteInput|checkoutMutation|ProductCustomizer/);
  });
});
