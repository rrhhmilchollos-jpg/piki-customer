import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { CustomerAnnouncement } from "../lib/customerAnnouncements";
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

describe("Kazoku Customer teaser", () => {
  it("shows both confirmed localities as non-orderable teasers when the API has no data", () => {
    const html = renderToStaticMarkup(createElement(KazokuComingSoon, {
      announcements: [],
      onOpen: vi.fn(),
    }));

    expect(html).toContain("Xàtiva");
    expect(html).toContain("Algemesí");
    expect(html.match(/Próximamente/g)).toHaveLength(2);
    expect(html).toContain("no se admiten pedidos ni pagos");
    expect(html).not.toMatch(/<button\b/i);
  });

  it("keeps an API information card and only teases the other locality", () => {
    const xativa = xativaAnnouncement();
    const html = renderToStaticMarkup(createElement(KazokuComingSoon, {
      announcements: [xativa],
      onOpen: vi.fn(),
    }));

    expect(html.match(/<article\b/g)).toHaveLength(2);
    expect(html).toContain("Xàtiva");
    expect(html).toContain("Algemesí");
  });
});
