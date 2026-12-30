import { z } from "zod";
import { kitchenReleased, partnerCanAlert } from "./partnerKitchen";

const id = z.string().regex(/^[a-f\d]{24}$/i);
const permissions = z.array(z.string().min(1));
const locationSchema = z.object({
  id, tenantId: id, name: z.string().min(1), address: z.string().default(""),
  locality: z.string().default(""), permissions, ordersEnabled: z.boolean(),
  isOpen: z.boolean(), reason: z.string().optional(), readOnly: z.boolean().default(false),
});
const employeeSchema = z.object({
  id, tenantId: id, name: z.string().nullable(), role: z.enum(["partner", "admin"]),
  authorizationStatus: z.literal("approved"), permissions,
  mustChangePassword: z.boolean(),
});
const itemSchema = z.object({ name: z.string(), quantity: z.number().int().positive(), notes: z.string().optional() });
const orderSchema = z.object({
  _id: id, tenantId: id, restaurantId: id, publicCode: z.string().min(1), status: z.string(),
  totalCents: z.number().int().nonnegative(), version: z.number().int().nonnegative(),
  scheduledFor: z.string().nullable().optional(), scheduledTimeZone: z.string().nullable().optional(),
  kitchenReleaseAt: z.string().nullable().optional(), kitchenReleasedAt: z.string().nullable().optional(),
  type: z.string().nullable().optional(), orderType: z.string().nullable().optional(),
  deliveryAddress: z.string().default(""), restaurant: z.object({ name: z.string() }).nullable().optional(),
  customer: z.object({ name: z.string().default(""), phone: z.string().default("") }).nullable().optional(),
  pickupPin: z.string().nullable().optional(), pickupQrUrl: z.string().url().nullable().optional(),
  printCustomerContactEnabled: z.boolean().default(true), items: z.array(itemSchema),
});
const reservationSchema = z.object({
  id, restaurantId: id, publicCode: z.string().min(1), status: z.string(),
  totalCents: z.number().int().nonnegative(), scheduledFor: z.string().nullable(),
  scheduledTimeZone: z.string().nullable(), kitchenReleaseAt: z.string().nullable(), releaseAt: z.string().nullable(),
  kitchenReleasedAt: z.null(), alarmEligible: z.literal(false), canRelease: z.literal(false),
  state: z.enum(["missing_schedule", "overdue_release", "soon", "waiting"]),
  items: z.array(itemSchema),
});
const scheduledPageSchema = z.object({
  orders: z.array(reservationSchema), serverNow: z.string().datetime({ offset: true }),
  limit: z.number().int().positive(), offset: z.number().int().nonnegative(),
  nextOffset: z.number().int().nonnegative().nullable(), hasMore: z.boolean(),
});
export type PartnerEmployee = z.infer<typeof employeeSchema>;
export type PartnerLocation = z.infer<typeof locationSchema>;
export type PartnerOrder = z.infer<typeof orderSchema>;
export type PartnerReservation = z.infer<typeof reservationSchema>;
export type PartnerScheduledPage = z.infer<typeof scheduledPageSchema>;

export class PartnerApiError extends Error {
  constructor(public readonly code: string, public readonly status: number, message?: string) {
    super(message || code);
    this.name = "PartnerApiError";
  }
}
export function partnerPermission(employee: PartnerEmployee, location: PartnerLocation, permission: string) {
  const has = (values: string[]) => values.includes("*") || values.includes(permission);
  return employee.tenantId === location.tenantId && !location.readOnly && has(employee.permissions) && has(location.permissions);
}

/** REST authority only. Opaque, individually issued employee tokens stay in memory;
 * never use Customer auth, shared admin credentials, URL tokens or email grants.
 * Every identity replacement retires in-flight responses before they can render.
 */
export function createPartnerApi(request: typeof fetch = globalThis.fetch) {
  let token = "";
  let epoch = 0;
  let employee: PartnerEmployee | null = null;
  let locations: PartnerLocation[] = [];
  const listeners = new Set<() => void>();
  const clear = () => { epoch++; token = ""; employee = null; locations = []; listeners.forEach(listener => listener()); };
  const current = (scope: number) => scope === epoch;
  async function json(path: string, init: RequestInit = {}, accessToken = token, scope = epoch, restaurantId?: string): Promise<unknown> {
    const response = await request(path, {
      ...init, credentials: "omit", cache: "no-store", redirect: "error",
      headers: { Accept: "application/json", "X-PIKI-Surface": "partner",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        ...(restaurantId ? { "X-PIKI-Restaurant-Id": restaurantId } : {}),
      },
    });
    if (!current(scope)) throw new PartnerApiError("SESSION_CHANGED", 401);
    if (response.status === 401) { clear(); throw new PartnerApiError("AUTHENTICATION_REQUIRED", 401, "La sesión ha caducado. Vuelve a acceder."); }
    if (response.status === 204 && response.ok) return null;
    let body: unknown;
    try { body = await response.json(); }
    catch { throw new PartnerApiError("PARTNER_API_CONTRACT_UNAVAILABLE", response.status, "La API Partner no ha devuelto un contrato JSON válido."); }
    if (!current(scope)) throw new PartnerApiError("SESSION_CHANGED", 401);
    if (!response.ok) {
      const error = z.object({ error: z.string().optional(), message: z.string().optional() }).safeParse(body);
      throw new PartnerApiError(error.success ? error.data.error || "PARTNER_API_REJECTED" : "PARTNER_API_REJECTED", response.status,
        error.success ? error.data.message : undefined);
    }
    return body;
  }
  const selected = (restaurantId: string, permission = "orders:read") => {
    const location = locations.find(row => row.id === restaurantId);
    if (!employee || !token) throw new PartnerApiError("AUTHENTICATION_REQUIRED", 401);
    if (!location || !partnerPermission(employee, location, permission)) throw new PartnerApiError("PARTNER_RESTAURANT_ACCESS_DENIED", 403);
    return { employee, location, scope: epoch };
  };
  function activeOrders(payload: unknown, restaurantId: string, tenantId: string): PartnerOrder[] {
    const { orders } = z.object({ orders: z.array(orderSchema) }).parse(payload);
    // Never silently mix/filter a contaminated response into a successful tray.
    if (orders.some(row => row.restaurantId !== restaurantId || row.tenantId !== tenantId) || new Set(orders.map(row => row._id)).size !== orders.length) {
      throw new PartnerApiError("PARTNER_RESPONSE_SCOPE_MISMATCH", 403);
    }
    return orders;
  }
  return {
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    clear, scope: () => epoch, current,
    async login(identifier: string, password: string) {
      clear();
      const scope = epoch;
      try {
        const issued = z.object({ accessToken: z.string().min(1), requiresPasswordChange: z.boolean().optional() }).parse(
          await json("/api/v1/auth/employee/login", { method: "POST", body: JSON.stringify({ identifier: identifier.trim(), password, role: "partner" }) }, "", scope));
        const identity = z.object({ employee: employeeSchema }).parse(await json("/api/v1/auth/employee/me", {}, issued.accessToken, scope)).employee;
        if (issued.requiresPasswordChange || identity.mustChangePassword) throw new PartnerApiError("PASSWORD_CHANGE_REQUIRED", 428, "Cambia la contraseña desde el portal de empleados antes de operar.");
        const assigned = z.object({ locations: z.array(locationSchema) }).parse(await json("/api/v1/partners/locations", {}, issued.accessToken, scope)).locations;
        if (assigned.some(row => row.tenantId !== identity.tenantId) || new Set(assigned.map(row => row.id)).size !== assigned.length) throw new PartnerApiError("PARTNER_RESPONSE_SCOPE_MISMATCH", 403);
        if (!current(scope)) throw new PartnerApiError("SESSION_CHANGED", 401);
        token = issued.accessToken; employee = identity; locations = assigned;
        return { employee: identity, locations: assigned };
      } catch (error) { if (current(scope)) clear(); throw error; }
    },
    async logout() {
      const previous = token;
      clear();
      if (previous) await json("/api/v1/auth/employee/logout", { method: "POST" }, previous);
    },
    async orders(restaurantId: string, signal?: AbortSignal) {
      const { employee: identity, scope } = selected(restaurantId);
      return activeOrders(await json("/api/v1/partners/kitchen/orders", { signal }, token, scope, restaurantId), restaurantId, identity.tenantId);
    },
    async scheduled(restaurantId: string, offset = 0, signal?: AbortSignal): Promise<PartnerScheduledPage> {
      const { scope } = selected(restaurantId);
      if (!Number.isSafeInteger(offset) || offset < 0 || offset > 10_000) throw new PartnerApiError("INVALID_PAGINATION", 400);
      const page = scheduledPageSchema.parse(await json(`/api/v1/partners/kitchen/orders/scheduled?limit=50&offset=${offset}`, { signal }, token, scope, restaurantId));
      if (page.orders.some(row => row.restaurantId !== restaurantId) || new Set(page.orders.map(row => row.id)).size !== page.orders.length || page.offset !== offset || (page.hasMore && (page.nextOffset === null || page.nextOffset <= offset))) throw new PartnerApiError("PARTNER_RESPONSE_SCOPE_MISMATCH", 403);
      return page;
    },
    async updateOrder(restaurantId: string, order: PartnerOrder, status: "accepted" | "ready_for_pickup", signal?: AbortSignal) {
      const { employee: identity, scope } = selected(restaurantId, status === "accepted" ? "orders:write" : "orders:prepare");
      if (order.restaurantId !== restaurantId || order.tenantId !== identity.tenantId) throw new PartnerApiError("PARTNER_RESTAURANT_ACCESS_DENIED", 403);
      if (!kitchenReleased(order) || (status === "accepted" ? !partnerCanAlert(order) : !["accepted", "preparing"].includes(order.status))) throw new PartnerApiError("ORDER_RESERVED_OR_INVALID_TRANSITION", 409);
      const result = z.object({ order: orderSchema }).parse(await json(`/api/v1/partners/kitchen/orders/${order._id}/status`, {
        method: "PATCH", signal, body: JSON.stringify({ status, expectedVersion: order.version, ...(status === "accepted" ? { preparationMinutes: 20 } : {}) }),
      }, token, scope, restaurantId));
      if (result.order.restaurantId !== restaurantId || result.order.tenantId !== identity.tenantId || result.order._id !== order._id || result.order.status !== status) throw new PartnerApiError("PARTNER_RESPONSE_SCOPE_MISMATCH", 403);
      return result.order;
    },
    async openEvents(restaurantId: string, signal: AbortSignal, cursor?: string) {
      const { scope } = selected(restaurantId);
      const response = await request("/api/v1/realtime/events?surface=partner", {
        credentials: "omit", cache: "no-store", redirect: "error", signal,
        headers: { Accept: "text/event-stream", Authorization: `Bearer ${token}`, "X-PIKI-Surface": "partner", "X-PIKI-Restaurant-Id": restaurantId, ...(cursor ? { "Last-Event-ID": cursor } : {}) },
      });
      if (!current(scope)) throw new PartnerApiError("SESSION_CHANGED", 401);
      if (response.status === 401) { clear(); throw new PartnerApiError("AUTHENTICATION_REQUIRED", 401); }
      if (!response.ok || !response.body || !response.headers.get("content-type")?.includes("text/event-stream")) throw new PartnerApiError("PARTNER_EVENTS_UNAVAILABLE", response.status);
      return response;
    },
  };
}
export type PartnerApi = ReturnType<typeof createPartnerApi>;
