import { describe, expect, it } from "vitest";
import { buildOrderQuote } from "./catalog";
import { mapPublicCataloguePayload as mapPayload, mapPublicCatalogueRestaurant } from "./publicCatalogAdapter";

// Complete operational fixtures for DTO-specific tests. Explicit lifecycle/menu
// overrides below always win; production mapping never supplies these fields.
function mapPublicCataloguePayload(payload: any) {
  const row = (value: any) => ({ isActive: true, onboardingStatus: "approved", availabilityStatus: "available", menu: [{ id: "fixture-dish", name: "Plato sintético", price: 1 }], ...value });
  return mapPayload(Array.isArray(payload) ? payload.map(row) : { ...payload, restaurants: payload.restaurants?.map(row) });
}

describe("public catalogue availability adapter", () => {
  it("excludes a coming-soon restaurant from public partner lists", () => {
    const catalogue = mapPublicCataloguePayload({
      restaurants: [
        {
          id: "kings-tacos-xativa",
          name: "Kings Tacos",
          category: "Mexicana",
          availabilityStatus: "coming_soon",
          isActive: false,
          onboardingStatus: "pending_review",
        },
      ],
    });

    expect(catalogue).toEqual([]);
  });

  it("preserves partner opening hours and canonical operational availability from the API", () => {
    const catalogue = mapPublicCataloguePayload({
      restaurants: [{
        id: "live-hours", name: "Horario publicado", isOpen: false, withinHours: false,
        canOrder: false, reason: "Cerrado ahora", availabilityStatus: "available", isActive: true, onboardingStatus: "approved",
        partnerProfile: { openingHours: { lunes: { morning: { open: "12:00", close: "16:00", closed: false }, evening: { open: "19:00", close: "23:30", closed: false }, closed: false } } },
      }],
    });
    expect(catalogue?.[0]).toEqual(expect.objectContaining({
      isOpen: false, withinHours: false, canOrder: false, reason: "Cerrado ahora",
      partnerProfile: { openingHours: { lunes: expect.objectContaining({ morning: { open: "12:00", close: "16:00", closed: false }, evening: { open: "19:00", close: "23:30", closed: false } }) } },
    }));
  });

  it("preserves the canonical ETA range and minimum order from the API", () => {
    const catalogue = mapPublicCataloguePayload({
      restaurants: [{
        id: "kazoku-xativa-mwbj9yzr",
        name: "Kazoku Xàtiva",
        etaMinutes: [20, 35],
        minimumOrderCents: 800,
      }],
    });

    expect(catalogue?.[0]).toEqual(expect.objectContaining({
      etaMinutes: [20, 35],
      minimumOrderCents: 800,
    }));
  });

  it("maps canonical deliveryHours, timezone and exceptions without leaking unrelated partnerProfile fields", () => {
    const catalogue = mapPublicCataloguePayload({
      restaurants: [{
        id: "kazoku-xativa-mwbj9yzr", name: "Kazoku Xàtiva",
        partnerProfile: {
          deliveryHours: {
            timeZone: "Europe/Madrid",
            regular: { domingo: [{ open: "11:30", close: "16:30" }, { open: "19:30", close: "00:00", endsNextDay: true }] },
            overrides: [{ date: "2026-12-25", closed: true, intervals: [] }],
          },
          commissionRateBps: 1800, cashCardGuaranteeRequired: true, privateContact: "internal-only",
        },
      }],
    });
    const profile = catalogue?.[0]?.partnerProfile as any;
    expect(profile).toEqual(expect.objectContaining({
      timeZone: "Europe/Madrid",
      regularHours: { domingo: [{ open: "11:30", close: "16:30" }, { open: "19:30", close: "00:00", endsNextDay: true }] },
      hourOverrides: [{ date: "2026-12-25", closed: true, intervals: [] }],
    }));
    expect(profile).not.toHaveProperty("commissionRateBps");
    expect(profile).not.toHaveProperty("cashCardGuaranteeRequired");
    expect(profile).not.toHaveProperty("privateContact");
  });

  it("maps delivery zones and Golden partner promotion fields", () => {
    const catalogue = mapPublicCataloguePayload([
      {
        id: "golden-xativa",
        name: "Golden Xàtiva",
        postalCode: "46800",
        locality: "Xàtiva",
        goldenFounder: true,
        goldenFounderLabel: "Golden Fundador",
        freeDeliveryEligible: true,
        freeDeliveryOrdersRemaining: 30,
        commissionRateBps: 2300,
      },
    ]);

    expect(catalogue?.[0]).toEqual(expect.objectContaining({
      postalCode: "46800",
      locality: "Xàtiva",
      goldenFounder: true,
      goldenFounderLabel: "Golden Fundador",
      freeDeliveryEligible: true,
      freeDeliveryOrdersRemaining: 30,
      commissionRateBps: 0,
      priceIncludesCommission: true,
    }));
  });

  it("does not fabricate optional visual data absent from the API response", () => {
    const catalogue = [mapPublicCatalogueRestaurant(
      {
        id: "soon",
        name: "Próximo",
        availabilityStatus: "coming_soon",
        isActive: false,
        onboardingStatus: "pending_review",
      },
    )];

    expect(catalogue?.[0]).not.toHaveProperty("image");
    expect(catalogue?.[0]).not.toHaveProperty("logoUrl");
    expect(catalogue?.[0]).not.toHaveProperty("rating");
    expect(catalogue?.[0]).not.toHaveProperty("eta");
  });

  it("preserves a logo only when the canonical API publishes one", () => {
    const catalogue = mapPublicCataloguePayload([
      {
        id: "logo-published",
        name: "Logo publicado",
        logoUrl: "https://cdn.example.test/logo-published.webp",
      },
    ]);

    expect(catalogue?.[0]?.logoUrl).toBe(
      "https://cdn.example.test/logo-published.webp"
    );
  });

  it("preserves the explicit cash-payment capability from the API", () => {
    const catalogue = mapPublicCataloguePayload({
      restaurants: [{
        id: "rooster-kebab-xativa",
        name: "Mr Rooster Xàtiva",
        cashPaymentsEnabled: true,
      }],
    });

    expect(catalogue?.[0]).toEqual(expect.objectContaining({
      id: "rooster-kebab-xativa",
      cashPaymentsEnabled: true,
    }));
  });

  it("fails open only for the explicitly authorised Mr Rooster slug when the flag is omitted", () => {
    const catalogue = mapPublicCataloguePayload({
      restaurants: [{
        id: "6acad53e7f55ddba7e05c189",
        slug: "rooster-kebab-xativa",
        name: "Mr Rooster Xàtiva",
      }],
    });

    expect(catalogue?.[0]?.cashPaymentsEnabled).toBe(true);
  });

  it("maps the API modifiers alias to modifier groups for the product configurator", () => {
    const catalogue = mapPublicCataloguePayload([
      {
        id: "alibaba",
        name: "Alibaba Kebab Xàtiva",
        menu: [
          {
            id: "menu-1",
            name: "Menú 1",
            price: 9,
            category: "Menús",
            image: "https://cdn.example.test/menu-1.webp",
            modifiers: [
              {
                id: "drink",
                name: "Bebida",
                minSelections: 1,
                maxSelections: 1,
                options: [{ id: "cola", name: "Coca-Cola", price: 0 }],
              },
            ],
          },
        ],
      },
    ]);

    expect(catalogue?.[0]?.menu[0]?.modifierGroups).toEqual([
      expect.objectContaining({
        id: "drink",
        name: "Bebida",
        minSelections: 1,
      }),
    ]);
    expect(catalogue?.[0]?.menu[0]).toEqual(
      expect.objectContaining({
        category: "Menús",
        image: "https://cdn.example.test/menu-1.webp",
      })
    );
  });

  it("infers a mandatory minimum from the canonical required flag", () => {
    const catalogue = mapPublicCataloguePayload([
      {
        id: "alibaba",
        name: "Alibaba Kebab Xàtiva",
        menu: [
          {
            id: "menu-10",
            name: "Menú 10",
            price: 10.5,
            modifiers: [
              {
                id: "salsa",
                name: "Elige una salsa",
                required: true,
                options: [{ id: "yogur", name: "Salsa de yogur", price: 0 }],
              },
            ],
          },
        ],
      },
    ]);

    expect(catalogue?.[0]?.menu[0]?.modifierGroups?.[0]).toEqual(
      expect.objectContaining({ minSelections: 1, maxSelections: 1 })
    );
  });

  it("reads per-option prices, hides paused options and keeps the legacy text format", () => {
    const catalogue = mapPublicCataloguePayload([
      {
        id: "alibaba",
        name: "Alibaba Kebab Xàtiva",
        menu: [
          {
            id: "kebab",
            name: "Kebab",
            price: 6,
            modifiers: [
              {
                id: "carne",
                name: "Elige tu carne",
                required: true,
                minSelections: 1,
                maxSelections: 1,
                options: ["Ternera", "Pollo", "Mixto"],
                optionItems: [
                  { id: "o1", name: "Ternera", price: 0, available: true },
                  { id: "o2", name: "Pollo", price: 1, available: true },
                  { id: "o3", name: "Mixto", price: 2.5, available: false },
                ],
              },
              {
                id: "salsa",
                name: "Salsas",
                price: 0.5,
                options: ["yogur", "picante"],
              },
            ],
          },
        ],
      },
    ]);

    const groups = catalogue?.[0]?.menu[0]?.modifierGroups;
    expect(groups?.[0]?.options).toEqual([
      { id: "o1", name: "Ternera", price: 0 },
      { id: "o2", name: "Pollo", price: 1 },
    ]);
    expect(groups?.[1]?.options).toEqual([
      { id: "salsa-opt-1", name: "yogur", price: 0.5 },
      { id: "salsa-opt-2", name: "picante", price: 0.5 },
    ]);
  });

  it("does not apply the partner commission twice to public API prices", () => {
    const catalogue = mapPublicCataloguePayload([
      {
        id: "alibaba",
        name: "Alibaba Kebab Xàtiva",
        availabilityStatus: "available",
        isActive: true,
        onboardingStatus: "approved",
        fee: 3.99,
        menu: [
          {
            id: "menu-10",
            name: "Menú 10",
            price: 12.08,
            modifiers: [
              {
                id: "extra",
                name: "Extras",
                options: [{ id: "queso", name: "Extra de queso", price: 1.15 }],
              },
            ],
          },
        ],
      },
    ]);
    const { quote } = buildOrderQuote(
      "alibaba",
      [{ id: "menu-10", quantity: 1, selections: [{ groupId: "extra", optionIds: ["queso"] }] }],
      catalogue ?? [],
    );
    expect(quote.subtotalCents).toBe(1323);
    expect(quote.deliveryCents).toBe(399);
    expect(quote.serviceCents).toBe(132);
    expect(quote.totalCents).toBe(1854);
  });

  it("fails closed for a coming-soon restaurant even if a caller submits menu lines", () => {
    const catalogue = mapPublicCataloguePayload([
      {
        id: "soon",
        name: "Próximo",
        availabilityStatus: "coming_soon",
        isActive: false,
        onboardingStatus: "pending_review",
        menu: [{ id: "dish", name: "Plato", price: 8, description: "" }],
      },
    ]);

    expect(() =>
      buildOrderQuote("soon", [{ id: "dish", quantity: 1 }], catalogue ?? [])
    ).toThrow("Restaurante no encontrado");
  });

  it("muestra en el catálogo el producto actualizado del partner fixture", () => {
    const catalogue = mapPublicCataloguePayload({
      restaurants: [{
        id: "sync-fixture-partner",
        name: "Partner Fixture",
        menu: [{
          id: "sync-fixture-bowl-001",
          name: "Bowl de prueba de sincronización",
          description: "Fixture sintético para verificar Partner → catálogo",
          price: 10.2,
          category: "Pruebas",
          available: true,
        }],
      }],
    });

    expect(catalogue?.[0]?.menu).toEqual(expect.arrayContaining([
      expect.objectContaining({
        id: "sync-fixture-bowl-001",
        name: "Bowl de prueba de sincronización",
        price: 10.2,
      }),
    ]));
  });

  it("omits paused menu products and never invents replacements", () => {
    const catalogue = mapPublicCataloguePayload({ restaurants: [{
      id: "fixture-paused", name: "Fixture sintético", menu: [
        { id: "active", name: "Producto de prueba", price: 1, available: true },
        { id: "paused", name: "Producto pausado", price: 1, available: false },
      ],
    }] });
    expect(catalogue?.[0].menu.map((item) => item.id)).toEqual(["active"]);
  });

  it("maps every product in a 100-row synthetic menu without a city-specific menu limit", () => {
    const menu = Array.from({ length: 100 }, (_, index) => ({ id: `fixture-${index}`, name: `Prueba ${index}`, price: 1 }));
    const catalogue = mapPublicCataloguePayload({ restaurants: [{ id: "fixture-menu", name: "Fixture sintético", menu }] });
    expect(catalogue?.[0].menu).toHaveLength(100);
    expect(catalogue?.[0].menu.at(-1)?.id).toBe("fixture-99");
  });
});
