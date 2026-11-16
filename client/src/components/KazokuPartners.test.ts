import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { CustomerAnnouncement } from "../lib/customerAnnouncements";
import type { Restaurant } from "../../../server/catalog";
import { KazokuPartners } from "./KazokuPartners";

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

function xativaRestaurant(): Restaurant {
  return {
    id: "6af3dac6508226eb18543af6",
    slug: "kazoku-xativa-mwbj9yzr",
    name: "Kazoku Xàtiva",
    locality: "Xàtiva",
    listingType: "official_partner",
    menu: [{ id: "ramen-xativa", name: "Ramen", description: "", price: 12, available: true }],
    availabilityStatus: "available",
    onboardingStatus: "approved",
    isActive: true,
    isOpen: true,
    withinHours: true,
    canOrder: true,
    orderable: true,
  };
}

function algemesiRestaurant(): Restaurant {
  return {
    id: "6af5b418579fe6af2a8bb834",
    slug: "kazoku-algemesi-mwdjf1zd",
    name: "Kazoku Algemesí",
    locality: "Algemesí",
    listingType: "official_partner",
    menu: [{ id: "ramen-1", name: "Ramen", description: "", price: 12, available: true }],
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
  it("does not fabricate teaser cards when the public catalog has no Kazoku rows", () => {
    const html = renderToStaticMarkup(createElement(KazokuPartners, {
      announcements: [],
      onOpen: vi.fn(),
      onOpenRestaurant: vi.fn(),
    }));

    expect(html).toBe("");
    expect(html).not.toContain("Próximamente");
    expect(html).not.toContain("Xàtiva");
    expect(html).not.toContain("Algemesí");
  });

  it("shows Xàtiva as information and active Algemesí from the canonical catalog without teaser copy", () => {
    const html = renderToStaticMarkup(createElement(KazokuPartners, {
      announcements: [xativaAnnouncement()],
      activeRestaurants: [algemesiRestaurant()],
      onOpen: vi.fn(),
      onOpenRestaurant: vi.fn(),
    }));

    expect(html.match(/<article\b/g)).toHaveLength(2);
    expect(html).toContain("Xàtiva");
    expect(html).toContain("Algemesí");
    expect(html).toContain("Carta activa");
    expect(html).toContain("Ver carta de Kazoku Algemesí · Algemesí");
    expect(html).toContain("Las sedes con carta activa admiten pedidos");
    expect(html).not.toContain("Próximamente");
    expect(html).not.toContain("próxima apertura");
  });

  it("renders both official orderable Kazoku restaurants and suppresses their stale informational duplicate", () => {
    const html = renderToStaticMarkup(createElement(KazokuPartners, {
      announcements: [xativaAnnouncement()],
      activeRestaurants: [xativaRestaurant(), algemesiRestaurant()],
      onOpen: vi.fn(),
      onOpenRestaurant: vi.fn(),
    }));

    expect(html.match(/<article\b/g)).toHaveLength(2);
    expect(html.match(/Carta activa/g)).toHaveLength(2);
    expect(html).toContain("Kazoku · Xàtiva y Algemesí");
    expect(html).toContain("Ver carta de Kazoku Xàtiva · Xàtiva");
    expect(html).toContain("Ver carta de Kazoku Algemesí · Algemesí");
    expect(html).not.toContain("Consultar carta · sólo lectura");
    expect(html).not.toContain("Próximamente");
  });

  it("shows only the information actually returned while the orderable catalog has no Kazoku row", () => {
    const html = renderToStaticMarkup(createElement(KazokuPartners, {
      announcements: [xativaAnnouncement()],
      activeRestaurants: [],
      onOpen: vi.fn(),
      onOpenRestaurant: vi.fn(),
    }));

    expect(html).toContain("Xàtiva");
    expect(html).not.toContain("Algemesí");
    expect(html).not.toContain("Próximamente");
    expect(html).not.toContain("próxima apertura");
  });
});
