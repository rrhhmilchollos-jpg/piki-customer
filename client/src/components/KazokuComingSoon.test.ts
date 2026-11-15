import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { CustomerAnnouncement } from "../lib/customerAnnouncements";
import type { Restaurant } from "../../../server/catalog";
import { KazokuComingSoon } from "./KazokuComingSoon";

function xativaAnnouncement(): CustomerAnnouncement {
  return {
    id: "6af3dac6508226eb18543af6",
    slug: "kazoku-xativa",
    name: "Kazoku",
    locality: "Xàtiva",
    province: "Valencia",
    postalCode: null,
    address: null,
    phone: null,
    cuisine: null,
    category: null,
    listingType: "official_partner",
    informational: true,
    canOrder: false,
    orderable: false,
    menuStatus: "pending_validation",
    message: "Carta informativa; pedidos no habilitados.",
    deliveryFeeCents: null,
    openingHours: null,
    menuRevision: null,
    sourceItemCount: 0,
    omittedItemIds: [],
    menu: [],
    municipality: { name: "Xàtiva", province: "Valencia" },
  };
}

function algemesiRestaurant(): Restaurant {
  return {
    id: "6af5b418579fe6af2a8bb834",
    slug: "kazoku-algemesi",
    name: "Kazoku",
    locality: "Algemesí",
    listingType: "official_partner",
    menu: [{ id: "ramen-1", name: "Ramen", description: "", price: 12 }],
    availabilityStatus: "available",
    onboardingStatus: "approved",
    isActive: true,
    isOpen: true,
    withinHours: true,
    canOrder: true,
    orderable: true,
  };
}

describe("Kazoku Customer cards", () => {
  it("shows both confirmed localities as non-orderable teasers when the catalogue is empty", () => {
    const html = renderToStaticMarkup(createElement(KazokuComingSoon, {
      announcements: [],
      onOpen: vi.fn(),
      onOpenRestaurant: vi.fn(),
    }));

    expect(html).toContain("Xàtiva");
    expect(html).toContain("Algemesí");
    expect(html.match(/Próximamente/g)).toHaveLength(2);
    expect(html).toContain("no se admiten pedidos ni pagos");
    expect(html).not.toMatch(/<button\b/i);
  });

  it("keeps Xàtiva informational and renders active Algemesí from the public catalogue", () => {
    const html = renderToStaticMarkup(createElement(KazokuComingSoon, {
      announcements: [xativaAnnouncement()],
      activeRestaurants: [algemesiRestaurant()],
      catalogLoaded: true,
      onOpen: vi.fn(),
      onOpenRestaurant: vi.fn(),
    }));

    expect(html.match(/<article\b/g)).toHaveLength(2);
    expect(html).toContain("Xàtiva");
    expect(html).toContain("Algemesí");
    expect(html).toContain("Carta activa");
    expect(html).toContain("Ver carta de Kazoku · Algemesí");
    expect(html).toContain("la carta de Algemesí está activa");
    expect(html).not.toContain("Próximamente");
    expect(html).not.toContain("próxima apertura");
  });

  it("does not claim Algemesí is coming soon while the catalogue has not loaded", () => {
    const html = renderToStaticMarkup(createElement(KazokuComingSoon, {
      announcements: [xativaAnnouncement()],
      activeRestaurants: [],
      catalogLoaded: false,
      onOpen: vi.fn(),
      onOpenRestaurant: vi.fn(),
    }));

    expect(html).toContain("Xàtiva");
    expect(html).not.toContain("Algemesí, próxima apertura");
    expect(html).not.toContain("Próximamente");
  });
});
