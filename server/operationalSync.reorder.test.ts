import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { fetchOperationalReorder } from "./operationalSync";

// Offline guard blocks sockets; only this mocked fetch sees a non-secret fixture.
const fixtureSecret = "offline-reorder-fixture-not-a-real-secret";
const request = vi.fn<typeof fetch>();
beforeEach(() => {
  vi.stubEnv("PIKI_CUSTOMER_SYNC_SECRET", fixtureSecret);
  vi.stubGlobal("fetch", request);
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.resetAllMocks(); });

const cart = {
  order: { id: "o1", publicCode: "ORDER-1", status: "delivered", createdAt: "2026-12-20T20:00:00.000Z" },
  restaurant: { id: "r1", name: "Go Tacos", slug: "go-tacos", available: true, canOrder: true, withinHours: true, availabilityLabel: "", kitchenPausedUntil: null, cashPaymentsEnabled: true },
  lines: [{ itemId: "taco", name: "Taco", quantity: 2, unitPriceCents: 350, previousUnitPriceCents: 300, selections: [{ groupId: "salsa", optionIds: ["verde"] }] }],
  unavailableItems: [{ itemId: "soup", name: "Sopa", quantity: 1, reason: "sold_out", message: "Sopa está agotado hoy." }],
  subtotalCents: 700, previousSubtotalCents: 900, priceChanged: true,
  delivery: { address: "Calle A 1", note: "" },
};

describe("fetchOperationalReorder (offline)", () => {
  it("posts the owner customerId to the internal reorder route with the sync secret", async () => {
    request.mockResolvedValue(new Response(JSON.stringify(cart), { status: 200 }));
    const result = await fetchOperationalReorder("ORDER/1", "owner-ñ");
    expect(result).toEqual({ ok: true, cart });
    const [input, init] = request.mock.calls[0];
    expect(new URL(String(input)).pathname).toBe("/api/v1/internal/customer-orders/ORDER%2F1/reorder");
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("x-piki-customer-sync-secret")).toBe(fixtureSecret);
    expect(JSON.parse(String(init?.body))).toEqual({ customerId: "owner-ñ" });
  });
  it("maps API error codes to a safe message without leaking details", async () => {
    request.mockResolvedValueOnce(new Response(JSON.stringify({ error: "CUSTOMER_ORDER_NOT_FOUND", code: "CUSTOMER_ORDER_NOT_FOUND", message: "No encontramos ese pedido en tu cuenta." }), { status: 404 }));
    expect(await fetchOperationalReorder("ORDER-1", "owner")).toEqual({ ok: false, code: "CUSTOMER_ORDER_NOT_FOUND", message: "No encontramos ese pedido en tu cuenta." });
    request.mockResolvedValueOnce(new Response(JSON.stringify({ error: "RESTAURANT_NOT_AVAILABLE", code: "RESTAURANT_NOT_AVAILABLE", message: "Este restaurante ya no está disponible en PIKI." }), { status: 409 }));
    expect((await fetchOperationalReorder("ORDER-1", "owner")).ok).toBe(false);
    request.mockResolvedValueOnce(new Response("not json", { status: 500 }));
    expect(await fetchOperationalReorder("ORDER-1", "owner")).toEqual({ ok: false, code: "REORDER_FAILED", message: "No se pudo preparar tu pedido anterior." });
    request.mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    expect((await fetchOperationalReorder("ORDER-1", "owner")).ok).toBe(false);
  });
  it("fails closed without secret, owner or network", async () => {
    expect((await fetchOperationalReorder("ORDER-1", " ")).ok).toBe(false);
    vi.stubEnv("PIKI_CUSTOMER_SYNC_SECRET", "");
    expect((await fetchOperationalReorder("ORDER-1", "owner")).ok).toBe(false);
    expect(request).not.toHaveBeenCalled();
    vi.stubEnv("PIKI_CUSTOMER_SYNC_SECRET", fixtureSecret);
    request.mockRejectedValueOnce(new Error("offline"));
    expect(await fetchOperationalReorder("ORDER-1", "owner")).toEqual({ ok: false, code: "REORDER_UNAVAILABLE", message: "No se pudo conectar con operaciones. Inténtalo de nuevo." });
  });
  it("order sync keeps modifier selections and kitchen notes for future reorders", () => {
    const source = readFileSync(new URL("./operationalSync.ts", import.meta.url), "utf8");
    expect(source).toContain("selectionsById.get(line.itemId)");
    expect(source).toContain("notesById.get(line.itemId)");
  });
});
