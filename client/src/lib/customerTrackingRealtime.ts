import type { CustomerRealtimeEvent } from "./realtime";
import { CUSTOMER_REALTIME_READY } from "./realtime";
import type { CustomerRiderIdentityInput } from "@shared/customerRiderIdentity";

/** Same delivery-only GPS lifetime as the canonical customer snapshot API. */
export const CUSTOMER_GPS_STALE_MS = 90_000;
export type CustomerGpsSnapshot = CustomerRiderIdentityInput & {
  available?: boolean;
  latitude?: number | null;
  longitude?: number | null;
  updatedAt?: number | null;
};
export const customerTrackingEnded = (status: unknown) => ["delivered", "cancelled", "canceled", "completed"].includes(String(status));

/** Receipt/ACK times and SSE heartbeats are never GPS capture timestamps. */
export function hasFreshCustomerGps(tracking: CustomerGpsSnapshot | null | undefined, now = Date.now()): boolean {
  return Boolean(tracking?.available && tracking.riderId && tracking.assignmentState === "assigned"
    && ["picked_up", "on_the_way", "delivering"].includes(tracking.status || "")
    && typeof tracking.latitude === "number" && Number.isFinite(tracking.latitude) && Math.abs(tracking.latitude) <= 90
    && typeof tracking.longitude === "number" && Number.isFinite(tracking.longitude) && Math.abs(tracking.longitude) <= 180
    && typeof tracking.updatedAt === "number" && Number.isFinite(tracking.updatedAt) && tracking.updatedAt > 0
    && tracking.updatedAt <= now && now - tracking.updatedAt < CUSTOMER_GPS_STALE_MS);
}

export function isCustomerOrderTrackingEvent(event: CustomerRealtimeEvent, id: string): boolean {
  if (!id || !event?.payload || !(event.type === "rider.location_updated" || event.type?.startsWith("order."))) return false;
  // publicCode is canonical. Never let a conflicting code fall back to orderId.
  return (event.payload.publicCode ?? event.payload.orderId) === id;
}

/** Subscribe to the already authenticated global stream. No coordinates are
 * copied from its replay/live frames: only the own-order snapshots authorize GPS.
 * Guests can safely use the same focus/online revalidation without a global SSE.
 */
export function watchCustomerOrderTracking(options: { id: string; refetch: () => Promise<unknown>; onEnd: () => void; onPatch?: (patch: Partial<CustomerGpsSnapshot> & { status?: string; phase?: string }) => void }) {
  let stopped = false;
  let pending = false;
  let queued = false;
  let ended = false;
  const refresh = () => {
    if (stopped) return;
    if (pending) { queued = true; return; }
    pending = true;
    void Promise.resolve().then(() => { if (!stopped) return options.refetch(); })
      .catch(() => { /* Snapshot errors fail closed in Home; polling remains. */ })
      .finally(() => {
        pending = false;
        if (queued && !stopped) { queued = false; refresh(); }
      });
  };
  const event = (raw: Event) => {
    const detail = (raw as CustomEvent<CustomerRealtimeEvent>).detail;
    if (stopped || ended || !isCustomerOrderTrackingEvent(detail, options.id)) return;
    const payload = detail.payload || {};
    const latitude = Number(payload.latitude ?? payload.lat);
    const longitude = Number(payload.longitude ?? payload.lng ?? payload.lon);
    if (options.onPatch && Number.isFinite(latitude) && Number.isFinite(longitude)) {
      options.onPatch({
        latitude,
        longitude,
        updatedAt: Date.parse(String(payload.recordedAt || payload.updatedAt || detail.occurredAt || "")) || Date.now(),
        ...(typeof payload.status === "string" ? { status: payload.status } : {}),
        ...(typeof payload.phase === "string" ? { phase: payload.phase } : {}),
      });
    }
    if (customerTrackingEnded(detail.payload.status)) { ended = true; options.onEnd(); }
    refresh();
  };
  const foreground = () => { if (document.visibilityState !== "hidden" && !ended) refresh(); };
  const ready = () => { if (!ended) refresh(); };
  window.addEventListener("piki:realtime", event);
  window.addEventListener(CUSTOMER_REALTIME_READY, ready);
  window.addEventListener("focus", foreground);
  window.addEventListener("online", foreground);
  document.addEventListener("visibilitychange", foreground);
  return () => {
    stopped = true;
    queued = false;
    window.removeEventListener("piki:realtime", event);
    window.removeEventListener(CUSTOMER_REALTIME_READY, ready);
    window.removeEventListener("focus", foreground);
    window.removeEventListener("online", foreground);
    document.removeEventListener("visibilitychange", foreground);
  };
}
