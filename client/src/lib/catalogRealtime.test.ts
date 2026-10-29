import { describe, expect, it } from "vitest";
import {
  catalogEventsUrl,
  matchesCatalogUpdateQuery,
  parsePublicCatalogEvent,
} from "./catalogRealtime";

const listKey = [["catalog", "list"], { input: { category: "Mediterránea" }, type: "query" }] as const;
const roosterDetailKey = [["catalog", "byId"], { input: { id: "mr-rooster-kebab-xativa" }, type: "query" }] as const;
const otherDetailKey = [["catalog", "byId"], { input: { id: "other-restaurant" }, type: "query" }] as const;
const roosterQuoteKey = [["catalog", "quote"], { input: { restaurantId: "mr-rooster-kebab-xativa", items: [] }, type: "query" }] as const;
const orderKey = [["order", "get"], { input: { id: "private-order" }, type: "query" }] as const;

describe("public catalogue realtime contract", () => {
  it("uses same-origin on web and the production API on native Android", () => {
    expect(catalogEventsUrl(false)).toBe("/api/v1/catalog/events");
    expect(catalogEventsUrl(true)).toBe("https://piki-api-37nr.onrender.com/api/v1/catalog/events");
    expect(catalogEventsUrl(true, "https://api.example.test/")).toBe("https://api.example.test/api/v1/catalog/events");
  });
  it("accepts and sanitizes the documented public update payload", () => {
    expect(parsePublicCatalogEvent(JSON.stringify({
      type: "catalog.updated",
      payload: {
        restaurantId: "mr-rooster-kebab-xativa",
        slug: "mr-rooster-kebab-xativa",
        reason: "menu.changed",
        customerEmail: "must-not-be-propagated@example.test",
      },
    }))).toEqual({
      type: "catalog.updated",
      payload: {
        restaurantId: "mr-rooster-kebab-xativa",
        slug: "mr-rooster-kebab-xativa",
        reason: "menu.changed",
      },
    });
  });

  it("supports ready and ignores malformed or non-public messages", () => {
    expect(parsePublicCatalogEvent('{"type":"ready","payload":{}}')).toEqual({ type: "ready" });
    expect(parsePublicCatalogEvent('{"type":"catalog.updated","payload":{"restaurantId":"x"}}')).toBeNull();
    expect(parsePublicCatalogEvent('{"type":"order.status_changed","payload":{"reason":"x"}}')).toBeNull();
  });

  it("invalidates only the changed restaurant detail/quote plus catalogue lists", () => {
    const payload = { restaurantId: "mr-rooster-kebab-xativa", slug: "mr-rooster-kebab-xativa" };
    expect(matchesCatalogUpdateQuery(listKey, payload)).toBe(true);
    expect(matchesCatalogUpdateQuery(roosterDetailKey, payload)).toBe(true);
    expect(matchesCatalogUpdateQuery(roosterQuoteKey, payload)).toBe(true);
    expect(matchesCatalogUpdateQuery(otherDetailKey, payload)).toBe(false);
    expect(matchesCatalogUpdateQuery(orderKey, payload)).toBe(false);
  });

  it("revalida listas y detalle del partner fixture tras publicar un cambio de menú", () => {
    const event = parsePublicCatalogEvent(JSON.stringify({
      type: "catalog.updated",
      payload: {
        restaurantId: "sync-fixture-partner",
        slug: "sync-fixture-partner",
        reason: "partner.menu.updated",
      },
    }));
    expect(event?.type).toBe("catalog.updated");
    if (event?.type !== "catalog.updated") throw new Error("Expected public catalogue update");

    expect(matchesCatalogUpdateQuery(listKey, event.payload)).toBe(true);
    expect(matchesCatalogUpdateQuery(
      [["catalog", "byId"], { input: { id: "sync-fixture-partner" }, type: "query" }],
      event.payload,
    )).toBe(true);
    expect(matchesCatalogUpdateQuery(otherDetailKey, event.payload)).toBe(false);
  });

  it("invalidates every catalogue record when a removal has no public identifier", () => {
    expect(matchesCatalogUpdateQuery(roosterDetailKey, {})).toBe(true);
    expect(matchesCatalogUpdateQuery(otherDetailKey, {})).toBe(true);
    expect(matchesCatalogUpdateQuery(orderKey, {})).toBe(false);
  });
});
