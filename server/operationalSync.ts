import { buildOrderQuote } from "./catalog";
import type { CheckoutLine } from "./catalog";
import { parseCanonicalOrderIdentity } from "../shared/orderReference";
import type { CanonicalOrderIdentity } from "../shared/orderReference";
import { fetchRiderPresence } from "./riderPresence";

const apiUrl = (process.env.PIKI_API_URL ?? "https://api.pikidelivery.com").replace(/\/$/, "");
const syncSecret = () => process.env.PIKI_CUSTOMER_SYNC_SECRET || "";

export type OperationalOrderInput = {
  publicCode: string;
  restaurantId: string;
  customerOpenId?: string | null;
  customerName?: string | null;
  address: string;
  deliveryNote?: string | null;
  scheduledFor?: Date | null;
  itemsJson: string;
  totalCents: number;
  paymentState: "pending" | "paid" | "failed" | "refunded";
  paymentMethod?: "stripe" | "cash" | "bizum_manual";
  stripeCheckoutSessionId?: string | null;
  stripePaymentIntentId?: string | null;
};

export async function syncOperationalOrder(
  order: OperationalOrderInput,
  deliveryLocation?: { latitude: number; longitude: number } | null
): Promise<CanonicalOrderIdentity | null> {
  const secret = process.env.PIKI_CUSTOMER_SYNC_SECRET;
  if (!secret) {
    console.warn("[OperationalSync] PIKI_CUSTOMER_SYNC_SECRET no configurado");
    return null;
  }

  let requestedItems: CheckoutLine[];
  let requestedLines: Array<CheckoutLine & { notes?: string }> = [];
  try {
    requestedLines = JSON.parse(order.itemsJson) as Array<CheckoutLine & { notes?: string }>;
    requestedItems = requestedLines;
  } catch {
    console.warn(`[OperationalSync] itemsJson inválido para ${order.publicCode}`);
    return null;
  }

  let quoteResult: ReturnType<typeof buildOrderQuote>;
  try {
    quoteResult = buildOrderQuote(order.restaurantId, requestedItems);
  } catch (error) {
    console.warn(`[OperationalSync] Opciones no válidas para ${order.publicCode}`, error);
    return null;
  }

  const { restaurant, quote } = quoteResult;
  const notesById = new Map(requestedLines.map(line => [line.id, typeof line.notes === "string" ? line.notes.trim().slice(0, 500) : ""]));
  const selectionsById = new Map(requestedLines.map(line => [line.id, Array.isArray(line.selections) ? line.selections.map(selection => ({ groupId: selection.groupId, optionIds: [...selection.optionIds] })) : []]));
  const items = quote.displayLines.map(line => ({
    itemId: line.itemId,
    name: line.name,
    quantity: line.quantity,
    unitPriceCents: line.partnerUnitCents,
    // Persisted so "Volver a pedir" can reproduce modifiers and kitchen notes.
    ...((selectionsById.get(line.itemId)?.length) ? { selections: selectionsById.get(line.itemId) } : {}),
    ...(notesById.get(line.itemId) ? { notes: notesById.get(line.itemId) } : {}),
  }));

  try {
    const response = await fetch(`${apiUrl}/api/v1/internal/customer-orders/sync`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-piki-customer-sync-secret": secret },
      body: JSON.stringify({
        publicCode: order.publicCode,
        restaurantSlug: restaurant.id,
        customerId: order.customerOpenId ?? null,
        customerName: order.customerName ?? null,
        deliveryAddress: order.address,
        deliveryNote: order.deliveryNote ?? "",
        scheduledFor: order.scheduledFor?.toISOString() ?? null,
        deliveryLocation: deliveryLocation ?? null,
        items,
        subtotalCents: quote.subtotalCents,
        deliveryFeeCents: quote.deliveryCents,
        serviceFeeCents: quote.serviceCents,
        totalCents: quote.totalCents,
        paymentMethod: order.paymentMethod ?? "stripe",
        paymentState: order.paymentState,
        stripeCheckoutSessionId: order.stripeCheckoutSessionId ?? null,
        stripePaymentIntentId: order.stripePaymentIntentId ?? null,
      }),
    });
    if (!response.ok) {
      console.warn(`[OperationalSync] API respondió ${response.status} para ${order.publicCode}: ${await response.text()}`);
      return null;
    }
    const canonicalIdentity = parseCanonicalOrderIdentity(await response.json().catch(() => null));
    if (!canonicalIdentity) {
      console.warn(`[OperationalSync] API no devolvió una identidad numérica canónica para ${order.publicCode}`);
      return null;
    }
    return canonicalIdentity;
  } catch (error) {
    console.warn(`[OperationalSync] Error sincronizando ${order.publicCode}`, error);
    return null;
  }
}

/** Canonical write used by the tRPC compatibility layer during the cutover. */
export async function writeCanonicalOrder(input: OperationalOrderInput & { deliveryLocation?: { latitude: number; longitude: number } | null }): Promise<CanonicalOrderIdentity | null> {
  return syncOperationalOrder(input, input.deliveryLocation);
}

export type CustomerSupportTicketInput = { customerId: string; customerName: string; customerEmail: string; orderRef?: string; category: "order" | "account" | "technical" | "billing" | "finance" | "other"; priority: "low" | "normal" | "high"; subject: string; description: string };
export type CustomerSupportTicket = { _id: string; ticketNumber: string; subject: string; description: string; category: string; priority: string; status: string; reporterEmail?: string; createdAt?: string; updatedAt?: string; messages?: Array<{ senderRole: string; senderName?: string; body: string; createdAt?: string }> };
export async function createCustomerSupportTicket(input: CustomerSupportTicketInput): Promise<CustomerSupportTicket | null> {
  const secret = syncSecret(); if (!secret) return null;
  try {
    const response = await fetch(`${apiUrl}/api/v1/internal/customer-support/tickets`, { method: "POST", headers: { "Content-Type": "application/json", "x-piki-customer-sync-secret": secret }, body: JSON.stringify(input) });
    return response.ok ? (await response.json() as { ticket: CustomerSupportTicket }).ticket : null;
  } catch { return null; }
}
export async function listCustomerSupportTickets(input: { customerId: string; customerEmail: string }): Promise<CustomerSupportTicket[]> {
  const secret = syncSecret(); if (!secret) return [];
  try {
    const response = await fetch(`${apiUrl}/api/v1/internal/customer-support/tickets/list`, { method: "POST", headers: { "Content-Type": "application/json", "x-piki-customer-sync-secret": secret }, body: JSON.stringify(input) });
    return response.ok ? (await response.json() as { tickets: CustomerSupportTicket[] }).tickets : [];
  } catch { return []; }
}

export type CustomerOperationalStatus = "placed" | "accepted" | "preparing" | "ready" | "assigned" | "picked_up" | "delivering" | "delivered" | "cancelled";
export type OperationalTracking = { publicCode: string; orderNumber?: string; pickupShortCode?: string; status: string; assignmentState: string; paymentMethod?: "stripe" | "cash" | "bizum_manual"; paymentState?: string; cashDueAtDelivery?: boolean; tipCents?: number; tipGivenAt?: string | null; riderId: string | null; riderName: string | null; riderPhotoUrl: string | null; vehicle: string | null; chatAvailable: boolean; locationAvailable: boolean; latitude: number | null; longitude: number | null; destinationLatitude?: number | null; destinationLongitude?: number | null; routeGeometry?: Array<{ lat: number; lng: number }> | null; routingDegraded?: boolean; updatedAt: number | null; receipt?: OperationalReceipt | null };
export type OperationalReceipt = { items: Array<{ name: string; quantity: number; unitPriceCents: number; options: string[] }>; subtotalCents: number; deliveryFeeCents: number; serviceFeeCents: number; creditAppliedCents: number; promoDiscountCents: number; totalCents: number };

/**
 * Cliente and the central operational API use deliberately different state
 * vocabularies. Keep this adapter at the boundary so Cliente never exposes
 * raw kitchen states or mistakes them for "en ruta".
 */
export function customerStatusFromOperational(status?: string | null): CustomerOperationalStatus | null {
  switch (status) {
    case "pending": return "placed";
    case "accepted": return "accepted";
    case "preparing": return "preparing";
    case "ready_for_pickup": return "ready";
    case "assigned": return "assigned";
    case "picked_up": return "picked_up";
    case "on_the_way": return "delivering";
    case "delivered": return "delivered";
    case "cancelled": return "cancelled";
    default: return null;
  }
}

export async function fetchOperationalTracking(publicCode: string, customerId: string): Promise<OperationalTracking | null> {
  const secret = syncSecret(); if (!secret || !customerId.trim()) return null;
  const query = new URLSearchParams({ customerId });
  try { const response = await fetch(`${apiUrl}/api/v1/internal/customer-orders/${encodeURIComponent(publicCode)}/tracking?${query}`, { headers: { "x-piki-customer-sync-secret": secret } }); return response.ok ? await response.json() as OperationalTracking : null; } catch { return null; }
}
export async function confirmOperationalPickup(publicCode: string, pickupCode: string): Promise<{ ok: boolean; message?: string }> {
  const secret = syncSecret(); if (!secret) return { ok: false, message: "Sin conexión segura con operaciones" };
  try {
    const response = await fetch(`${apiUrl}/api/v1/internal/customer-orders/${encodeURIComponent(publicCode)}/pickup`, { method: "POST", headers: { "Content-Type": "application/json", "x-piki-customer-sync-secret": secret }, body: JSON.stringify({ pickupCode }) });
    const payload = await response.json().catch(() => ({})) as { message?: string };
    return { ok: response.ok, message: payload.message };
  } catch { return { ok: false, message: "No se pudo conectar con operaciones" }; }
}

export async function reactivateOperationalRider(email: string, reason = "Reactivación desde PIKI Admin"): Promise<{ ok: boolean; message?: string; rider?: { id: string; status: string; lifecycleStatus: string }; slot?: unknown }> {
  const secret = syncSecret();
  if (!secret || !email.trim()) return { ok: false, message: "Sin conexión segura con operaciones" };
  try {
    const response = await fetch(`${apiUrl}/api/v1/internal/riders/reactivate`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-piki-customer-sync-secret": secret },
      body: JSON.stringify({ email: email.trim().toLowerCase(), reason }),
    });
    const payload = await response.json().catch(() => ({})) as { message?: string; rider?: { id: string; status: string; lifecycleStatus: string }; slot?: unknown };
    return { ok: response.ok, message: payload.message || (response.ok ? undefined : "La API operativa no pudo reactivar al rider"), rider: payload.rider, slot: payload.slot };
  } catch { return { ok: false, message: "No se pudo conectar con operaciones" }; }
}

export type OperationalRiderPresence = {
  refreshedAt: string;
  serverClock: unknown;
  thresholds: unknown;
  summary: { total: number; connected: number; online: number; onShift: number; alerts: number };
  alerts: Array<{ riderId: string; riderName: string; code: string | null; detectedAt: string; message: string }>;
  riders: Array<Record<string, unknown>>;
};

export async function fetchOperationalRiderPresence(): Promise<OperationalRiderPresence | null> {
  try { return await fetchRiderPresence() as unknown as OperationalRiderPresence; }
  catch { return null; }
}

export async function fetchOperationalMessages(publicCode: string, customerId: string) {
  const secret = syncSecret(); if (!secret) return null;
  try { const response = await fetch(`${apiUrl}/api/v1/internal/customer-orders/${encodeURIComponent(publicCode)}/messages`, { method: "POST", headers: { "Content-Type": "application/json", "x-piki-customer-sync-secret": secret }, body: JSON.stringify({ action: "list", customerId }) }); return response.ok ? (await response.json() as { messages: Array<{ id: string; senderRole: string; body: string; createdAt: string }> }).messages : null; } catch { return null; }
}
export async function sendOperationalMessage(publicCode: string, customerId: string, body: string) {
  const secret = syncSecret(); if (!secret) return null;
  try { const response = await fetch(`${apiUrl}/api/v1/internal/customer-orders/${encodeURIComponent(publicCode)}/messages`, { method: "POST", headers: { "Content-Type": "application/json", "x-piki-customer-sync-secret": secret }, body: JSON.stringify({ action: "send", customerId, body }) }); return response.ok ? await response.json() : null; } catch { return null; }
}

export type OperationalReorderLine = { itemId: string; name: string; quantity: number; unitPriceCents: number; previousUnitPriceCents: number; selections: Array<{ groupId: string; optionIds: string[] }>; notes?: string };
export type OperationalReorder = {
  order: { id: string; publicCode: string; status: string; createdAt: string | null };
  restaurant: { id: string; name: string; slug: string; available: boolean; canOrder: boolean; withinHours: boolean; availabilityLabel: string; kitchenPausedUntil: string | null; cashPaymentsEnabled: boolean };
  lines: OperationalReorderLine[];
  unavailableItems: Array<{ itemId: string; name: string; quantity: number; reason: "removed" | "sold_out" | "options_changed"; message: string }>;
  subtotalCents: number; previousSubtotalCents: number; priceChanged: boolean;
  delivery: { address: string; note: string };
};
export type OperationalReorderResult = { ok: true; cart: OperationalReorder } | { ok: false; code: string; message: string };

/** Rebuilds a past order against today's menu in piki-api. Read-only; ownership is enforced server-side. */
export async function fetchOperationalReorder(publicCode: string, customerId: string): Promise<OperationalReorderResult> {
  const secret = syncSecret(); if (!secret || !publicCode.trim() || !customerId.trim()) return { ok: false, code: "REORDER_UNAVAILABLE", message: "Sin conexión segura con operaciones." };
  try {
    const response = await fetch(`${apiUrl}/api/v1/internal/customer-orders/${encodeURIComponent(publicCode)}/reorder`, { method: "POST", headers: { "Content-Type": "application/json", "x-piki-customer-sync-secret": secret }, body: JSON.stringify({ customerId }) });
    const payload = await response.json().catch(() => ({})) as { code?: string; error?: string; message?: string } & Partial<OperationalReorder>;
    if (!response.ok) return { ok: false, code: String(payload.code || payload.error || "REORDER_FAILED"), message: String(payload.message || (response.status === 404 ? "No encontramos ese pedido en tu cuenta." : "No se pudo preparar tu pedido anterior.")) };
    if (!payload.restaurant || !Array.isArray(payload.lines)) return { ok: false, code: "REORDER_INVALID_RESPONSE", message: "No se pudo preparar tu pedido anterior." };
    return { ok: true, cart: payload as OperationalReorder };
  } catch { return { ok: false, code: "REORDER_UNAVAILABLE", message: "No se pudo conectar con operaciones. Inténtalo de nuevo." }; }
}

export async function createOperationalTipCheckout(input: { publicCode: string; customerId: string; tipCents: number; origin: string; customerEmail?: string | null }): Promise<{ checkoutUrl: string; sessionId: string } | null> {
  const secret = syncSecret(); if (!secret) return null;
  try {
    const response = await fetch(`${apiUrl}/api/v1/internal/customer-orders/${encodeURIComponent(input.publicCode)}/tip-checkout`, { method: "POST", headers: { "Content-Type": "application/json", "x-piki-customer-sync-secret": secret }, body: JSON.stringify(input) });
    return response.ok ? await response.json() as { checkoutUrl: string; sessionId: string } : null;
  } catch { return null; }
}
