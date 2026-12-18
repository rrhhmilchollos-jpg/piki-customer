import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchRiderPresence, isRiderPresenceOwner, RIDER_PRESENCE_OWNER_EMAIL } from "./riderPresence";

afterEach(() => vi.unstubAllGlobals());

describe("presencia de riders: autorización y puente privado", () => {
  it("autoriza solo la identidad admin normalizada del propietario", () => {
    expect(isRiderPresenceOwner({ email: RIDER_PRESENCE_OWNER_EMAIL, role: "admin" })).toBe(true);
    expect(isRiderPresenceOwner({ email: ` ${RIDER_PRESENCE_OWNER_EMAIL.toUpperCase()} `, role: "admin" })).toBe(true);
    expect(isRiderPresenceOwner({ email: "administracion@pikydelivery.com", role: "admin" })).toBe(true);
    expect(isRiderPresenceOwner({ email: RIDER_PRESENCE_OWNER_EMAIL, role: "fleet_manager" })).toBe(false);
    expect(isRiderPresenceOwner({ email: "otro@pikydelivery.com", role: "admin" })).toBe(false);
    expect(isRiderPresenceOwner(null)).toBe(false);
  });

  it("consulta el API central por HTTPS sin exponer el secreto en URL o respuesta", async () => {
    const request = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response(JSON.stringify({
      refreshedAt: "2026-12-16T12:00:00.000Z",
      thresholds: { freshGpsSeconds: 90, missedStartGraceMinutes: 10, connectionHeartbeatSeconds: 120 },
      summary: { total: 0, connected: 0, online: 0, onShift: 0, alerts: 0 },
      alerts: [], riders: [],
    }), { status: 200, headers: { "content-type": "application/json" } }));
    const result = await fetchRiderPresence(request as typeof fetch, "https://api.pikidelivery.com", "server-only-secret");
    expect(request).toHaveBeenCalledOnce();
    const [url, init] = request.mock.calls[0];
    expect(url).toBe("https://api.pikidelivery.com/api/v1/internal/admin/riders/presence");
    expect(init?.method).toBe("GET");
    expect(init?.cache).toBe("no-store");
    expect(new Headers(init?.headers).get("x-piki-customer-sync-secret")).toBe("server-only-secret");
    expect(result.summary.total).toBe(0);
    expect(JSON.stringify(result)).not.toContain("server-only-secret");
  });

  it("falla cerrada si falta el secreto o la URL no es HTTPS", async () => {
    const request = vi.fn();
    await expect(fetchRiderPresence(request as typeof fetch, "https://api.pikidelivery.com", "")).rejects.toThrow("RIDER_PRESENCE_SYNC_NOT_CONFIGURED");
    await expect(fetchRiderPresence(request as typeof fetch, "http://api.pikidelivery.com", "secret")).rejects.toThrow("RIDER_PRESENCE_API_INVALID");
    expect(request).not.toHaveBeenCalled();
  });

  it("no convierte errores del API central en datos vacíos falsamente exitosos", async () => {
    const request = vi.fn(async () => new Response("{}", { status: 403 }));
    await expect(fetchRiderPresence(request as typeof fetch, "https://api.pikidelivery.com", "secret")).rejects.toThrow("RIDER_PRESENCE_UPSTREAM_403");
  });
});
