import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchOperationalTracking } from "./operationalSync";

// The existing offline guard blocks sockets, DNS and .env reads. Only this mocked
// fetch sees this non-secret fixture; environment and fetch are restored per test.
const fixtureSecret = "offline-tracking-fixture-not-a-real-secret";
const request = vi.fn<typeof fetch>();
beforeEach(() => {
  vi.stubEnv("PIKI_CUSTOMER_SYNC_SECRET", fixtureSecret);
  vi.stubGlobal("fetch", request);
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.resetAllMocks(); });

describe("fetchOperationalTracking owner boundary (offline)", () => {
  it("includes the actual customerId as an encoded query, not the rider/viewer ID", async () => {
    const tracking = { publicCode: "ORDER/A?B", status: "picked_up", riderId: "rider-a", locationAvailable: false };
    request.mockResolvedValue(new Response(JSON.stringify(tracking), { status: 200 }));
    const ownerId = "owner A&other=wrong+ñ";
    expect(await fetchOperationalTracking(tracking.publicCode, ownerId)).toEqual(tracking);
    expect(request).toHaveBeenCalledTimes(1);
    const [input, init] = request.mock.calls[0];
    const url = new URL(String(input));
    expect(url.pathname).toBe("/api/v1/internal/customer-orders/ORDER%2FA%3FB/tracking");
    expect([...url.searchParams.entries()]).toEqual([["customerId", ownerId]]);
    expect(new Headers(init?.headers).get("x-piki-customer-sync-secret")).toBe(fixtureSecret);
  });
  it.each(["", " ", "\t\n"])("rejects blank customerId %j before any fetch", async customerId => {
    expect(await fetchOperationalTracking("ORDER-A", customerId)).toBeNull();
    expect(request).not.toHaveBeenCalled();
  });
  it("fails closed without the internal secret", async () => {
    vi.stubEnv("PIKI_CUSTOMER_SYNC_SECRET", "");
    expect(await fetchOperationalTracking("ORDER-A", "owner-a")).toBeNull();
    expect(request).not.toHaveBeenCalled();
  });
  it("returns no tracking on rejected ownership or offline request", async () => {
    request.mockResolvedValueOnce(new Response("", { status: 403 }));
    expect(await fetchOperationalTracking("ORDER-A", "owner-a")).toBeNull();
    request.mockRejectedValueOnce(new Error("offline fixture"));
    expect(await fetchOperationalTracking("ORDER-A", "owner-a")).toBeNull();
  });
});
