import express from "express";
import { createServer, type Server } from "node:http";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createPartnerApi, partnerPermission } from "./partnerApi";
import { fixtureEmployee, fixtureLocation, fixtureOrder, fixtureReservation, partnerFixtureIds as ids } from "./partnerTestFixtures";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
function fixtureTransport(overrides: { employee?: unknown; locations?: unknown[]; orders?: unknown[]; status?: number } = {}) {
  return vi.fn<typeof fetch>(async (input, init) => {
    const path = String(input);
    if (path.endsWith("/login")) return json({ accessToken: "synthetic-individual-token", requiresPasswordChange: false });
    if (path.endsWith("/me")) return json({ employee: overrides.employee || fixtureEmployee() });
    if (path.endsWith("/locations")) return json({ locations: overrides.locations || [fixtureLocation()] });
    if (path.includes("/scheduled?")) return json({ orders: [fixtureReservation()], serverNow: "2026-12-23T12:00:00Z", limit: 50, offset: 0, nextOffset: null, hasMore: false });
    if (path.endsWith("/status")) return json({ order: fixtureOrder({ status: JSON.parse(String(init?.body)).status }) });
    if (path.endsWith("/orders")) return json({ orders: overrides.orders || [fixtureOrder()] }, overrides.status);
    return json({ error: "NOT_FOUND" }, 404);
  });
}
const servers: Server[] = [];
afterEach(async () => { vi.restoreAllMocks(); await Promise.all(servers.splice(0).map(server => new Promise<void>(resolve => server.close(() => resolve())))); });

describe("Partner central API session and tenant boundary", () => {
  it("exercises real loopback HTTP: individual bearer, surface/location headers, expectedVersion and central status route", async () => {
    const app = express(); app.use(express.json());
    const observed: Array<{ path: string; headers: Record<string, unknown>; body: unknown }> = [];
    app.use((req, _res, next) => { observed.push({ path: req.path, headers: { ...req.headers }, body: req.body }); next(); });
    app.post("/api/v1/auth/employee/login", (_req, res) => res.json({ accessToken: "synthetic-individual-token" }));
    app.get("/api/v1/auth/employee/me", (_req, res) => res.json({ employee: fixtureEmployee() }));
    app.get("/api/v1/partners/locations", (_req, res) => res.json({ locations: [fixtureLocation()] }));
    app.get("/api/v1/partners/kitchen/orders", (_req, res) => res.json({ orders: [fixtureOrder()] }));
    app.patch(`/api/v1/partners/kitchen/orders/${ids.order}/status`, (req, res) => res.json({ order: fixtureOrder({ status: req.body.status, version: 4 }) }));
    app.post("/api/v1/auth/employee/logout", (_req, res) => res.status(204).end());
    const server = createServer(app); servers.push(server);
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    const address = server.address(); if (!address || typeof address === "string") throw new Error("No fixture port");
    const api = createPartnerApi((input, init) => fetch(`http://127.0.0.1:${address.port}${input}`, init));
    await api.login(" synthetic-employee ", "synthetic-password");
    const [order] = await api.orders(ids.store);
    const accepted = await api.updateOrder(ids.store, order, "accepted");
    expect(accepted.status).toBe("accepted");
    expect(observed[0].body).toEqual({ identifier: "synthetic-employee", password: "synthetic-password", role: "partner" });
    expect(observed[0].headers.authorization).toBeUndefined();
    for (const call of observed.slice(1)) {
      expect(call.headers.authorization).toBe("Bearer synthetic-individual-token");
      expect(call.headers["x-piki-surface"]).toBe("partner");
      expect(call.headers.cookie).toBeUndefined();
      expect(call.headers["x-admin-token"]).toBeUndefined();
    }
    expect(observed.at(-1)?.headers["x-piki-restaurant-id"]).toBe(ids.store);
    expect(observed.at(-1)?.body).toEqual({ status: "accepted", expectedVersion: 3, preparationMinutes: 20 });
    await api.logout();
    await expect(api.orders(ids.store)).rejects.toMatchObject({ status: 401 });
  });

  it.each(["administracion@pikidelivery.com", "rrhh.milchollos@gmail.com"])("never upgrades a Customer role because its email is %s", async email => {
    const transport = fixtureTransport({ employee: { ...fixtureEmployee(), role: "user", email } });
    const api = createPartnerApi(transport);
    await expect(api.login(email, "synthetic-password")).rejects.toThrow();
    await expect(api.orders(ids.store)).rejects.toMatchObject({ status: 401 });
    expect(transport).toHaveBeenCalledTimes(2);
  });

  it("accepts only the portfolio and permissions explicitly returned for a verified API admin", async () => {
    const transport = fixtureTransport({ employee: fixtureEmployee({ role: "admin" }), locations: [fixtureLocation(), fixtureLocation({ id: ids.otherStore })] });
    const api = createPartnerApi(transport);
    const session = await api.login("synthetic-admin", "synthetic-password");
    expect(session.locations).toHaveLength(2);
    expect(partnerPermission(session.employee, session.locations[1], "orders:read")).toBe(true);
    await expect(api.orders("777777777777777777777777")).rejects.toMatchObject({ status: 403 });
    expect(transport).toHaveBeenCalledTimes(3);
    expect(partnerPermission(fixtureEmployee({ permissions: [] }), fixtureLocation(), "orders:read")).toBe(false);
    expect(partnerPermission(fixtureEmployee(), fixtureLocation({ permissions: ["menu:read"] }), "orders:write")).toBe(false);
  });

  it("rejects a location in another tenant without partially authorizing the returned list", async () => {
    const transport = fixtureTransport({ locations: [fixtureLocation(), fixtureLocation({ id: ids.otherStore, tenantId: ids.otherTenant })] });
    const api = createPartnerApi(transport);
    await expect(api.login("synthetic", "synthetic")).rejects.toMatchObject({ code: "PARTNER_RESPONSE_SCOPE_MISMATCH" });
    await expect(api.orders(ids.store)).rejects.toMatchObject({ status: 401 });
  });

  it.each([{ tenantId: ids.otherTenant }, { restaurantId: ids.otherStore }])("rejects a contaminated active tray: %j", async patch => {
    const api = createPartnerApi(fixtureTransport({ orders: [fixtureOrder(), fixtureOrder({ ...patch, _id: "888888888888888888888888" })] }));
    await api.login("synthetic", "synthetic");
    await expect(api.orders(ids.store)).rejects.toMatchObject({ code: "PARTNER_RESPONSE_SCOPE_MISMATCH" });
  });

  it("ignores extra privilege claims and requires authoritative effective permissions", async () => {
    const transport = fixtureTransport({ employee: { ...fixtureEmployee({ permissions: [] }), email: "administracion@pikidelivery.com", ownerProtected: true, accessLevel: "superadmin" } });
    const api = createPartnerApi(transport);
    await api.login("synthetic", "synthetic");
    await expect(api.orders(ids.store)).rejects.toMatchObject({ status: 403 });
    expect(transport).toHaveBeenCalledTimes(3);
  });

  it("fails closed when auth is missing or requires password change, without a fallback request", async () => {
    const missing = vi.fn<typeof fetch>(async () => json({ error: "NOT_FOUND" }, 404));
    const api = createPartnerApi(missing);
    await expect(api.login("synthetic", "synthetic")).rejects.toMatchObject({ status: 404 });
    expect(missing).toHaveBeenCalledTimes(1);
    const locked = createPartnerApi(fixtureTransport({ employee: fixtureEmployee({ mustChangePassword: true }) }));
    await expect(locked.login("synthetic", "synthetic")).rejects.toMatchObject({ status: 428 });
    await expect(locked.orders(ids.store)).rejects.toMatchObject({ status: 401 });
  });

  it("retains no usable token after a central 401, and does not retry through a legacy endpoint", async () => {
    const transport = fixtureTransport({ status: 401 });
    const api = createPartnerApi(transport); const changed = vi.fn(); api.subscribe(changed);
    await api.login("synthetic", "synthetic");
    await expect(api.orders(ids.store)).rejects.toMatchObject({ status: 401 });
    await expect(api.orders(ids.store)).rejects.toMatchObject({ status: 401 });
    expect(transport).toHaveBeenCalledTimes(4); expect(changed).toHaveBeenCalledTimes(2);
  });

  it("preserves denial (403), conflicts (409) and unavailable server errors without fabricated orders", async () => {
    for (const status of [403, 409, 503]) {
      const api = createPartnerApi(fixtureTransport({ status }));
      await api.login("synthetic", "synthetic");
      await expect(api.orders(ids.store)).rejects.toMatchObject({ status });
    }
  });

  it("retire in-flight responses after logout instead of displaying another employee's orders", async () => {
    let deliver!: (response: Response) => void;
    const standard = fixtureTransport();
    const request = vi.fn<typeof fetch>((input, init) => String(input).endsWith("/orders") ? new Promise(resolve => { deliver = resolve; }) : standard(input, init));
    const api = createPartnerApi(request);
    await api.login("synthetic", "synthetic");
    const pending = api.orders(ids.store);
    api.clear();
    deliver(json({ orders: [fixtureOrder()] }));
    await expect(pending).rejects.toMatchObject({ code: "SESSION_CHANGED" });
  });

  it("never accepts an overdue reservation without its durable kitchenReleasedAt marker", async () => {
    const transport = fixtureTransport(), api = createPartnerApi(transport);
    await api.login("synthetic", "synthetic");
    const overdue = fixtureOrder({ scheduledFor: "2020-01-01T10:00:00Z", kitchenReleasedAt: null });
    await expect(api.updateOrder(ids.store, overdue, "accepted")).rejects.toMatchObject({ status: 409 });
    expect(transport).toHaveBeenCalledTimes(3);
    await expect(api.updateOrder(ids.otherStore, fixtureOrder(), "accepted")).rejects.toMatchObject({ status: 403 });
  });

  it("validates scheduled metadata from the server and scopes SSE bearer without tokens in its URL", async () => {
    const standard = fixtureTransport();
    const request = vi.fn<typeof fetch>((input, init) => String(input).includes("/realtime/") ? Promise.resolve(new Response(new ReadableStream({ start(controller) { controller.close(); } }), { headers: { "Content-Type": "text/event-stream" } })) : standard(input, init));
    const api = createPartnerApi(request); await api.login("synthetic", "synthetic");
    const page = await api.scheduled(ids.store);
    expect(page.orders[0].alarmEligible).toBe(false); expect(page.serverNow).toBe("2026-12-23T12:00:00Z");
    expect(request.mock.calls.at(-1)?.[0]).toBe("/api/v1/partners/kitchen/orders/scheduled?limit=50&offset=0");
    const response = await api.openEvents(ids.store, new AbortController().signal, "synthetic-cursor");
    const [url, init] = request.mock.calls.at(-1)!;
    expect(url).toBe("/api/v1/realtime/events?surface=partner");
    expect(init).toMatchObject({ credentials: "omit", redirect: "error", cache: "no-store", headers: { Authorization: "Bearer synthetic-individual-token", "X-PIKI-Restaurant-Id": ids.store, "Last-Event-ID": "synthetic-cursor" } });
    await response.body?.cancel();
  });
});
