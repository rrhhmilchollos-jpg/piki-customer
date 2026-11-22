import { afterEach, describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import { callCustomerQuadrant } from "./customerApiBridge";

describe("customer quadrant bridge", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
  it("posts the fixed operation with timestamp/nonce/body HMAC headers", async () => {
    vi.stubEnv("PIKI_API_URL", "https://api.example.test/");
    vi.stubEnv("PIKI_CUSTOMER_SYNC_SECRET", "test-secret");
    const fetchMock = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response(JSON.stringify({ zones: [], riders: [], shifts: [] }), { status: 200, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);
    const payload = { operation: "quadrant.read" as const, date: "2026-11-22", actorEmail: "admin@example.test", portalRole: "admin" };
    await expect(callCustomerQuadrant(payload)).resolves.toEqual({ zones: [], riders: [], shifts: [] });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.example.test/api/v1/internal/fleet/quadrant");
    expect(init?.method).toBe("POST");
    expect(init?.body).toBe(JSON.stringify(payload));
    const timestamp = (init?.headers as Record<string, string>)["x-piki-sync-timestamp"];
    const nonce = (init?.headers as Record<string, string>)["x-piki-sync-nonce"];
    expect(nonce).toMatch(/^[0-9a-f-]{36}$/i);
    expect((init?.headers as Record<string, string>)["x-piki-sync-signature"]).toBe(createHmac("sha256", "test-secret").update(`${timestamp}.${nonce}.${init?.body}`).digest("hex"));
  });
  it("fails closed when bridge configuration is absent", async () => {
    vi.stubEnv("PIKI_API_URL", ""); vi.stubEnv("PUBLIC_API_URL", ""); vi.stubEnv("PIKI_CUSTOMER_SYNC_SECRET", "");
    await expect(callCustomerQuadrant({ operation: "shift.cancel", shiftId: "shift-1", actorEmail: "fleet@example.test", portalRole: "fleet_manager" })).rejects.toThrow("Bridge del cuadrante no configurado");
  });
  it("surfaces non-success API responses as bridge errors", async () => {
    vi.stubEnv("PIKI_API_URL", "https://api.example.test"); vi.stubEnv("PIKI_CUSTOMER_SYNC_SECRET", "test-secret");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("not authorized", { status: 403 })));
    await expect(callCustomerQuadrant({ operation: "quadrant.read", date: "2026-11-22", actorEmail: "zone@example.test", portalRole: "zone_manager" })).rejects.toThrow("HTTP 403");
  });
});
