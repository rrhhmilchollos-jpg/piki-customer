import { ownRasterPhotoUrl } from "./profilePhoto";

export type CustomerRiderIdentityInput = { riderId?: string | null; riderName?: string | null; riderPhotoUrl?: string | null; assignmentState?: string | null; status?: string | null };
const ended = new Set(["delivered", "cancelled", "canceled", "completed", "unassigned", "released", "reassigned", "pending", "offered", "expired"]);

/** Legacy local records may hold full names: publish only the first word. */
export function conservativePublicRiderName(value?: string | null): string | null {
  return value?.trim().split(/\s+/)[0] || null;
}

export function customerRiderIdentity(input?: CustomerRiderIdentityInput | null) {
  if (!input?.riderId || ended.has(input.status || "") || ended.has(input.assignmentState || "")) return null;
  return { id: input.riderId, name: input.riderName?.trim() || "Tu rider", photoUrl: ownRasterPhotoUrl(input.riderPhotoUrl) };
}

/** Latest ACK wins across the two polling endpoints; never combine two riders. */
export function latestRiderTracking<T extends CustomerRiderIdentityInput>(order: T | null | undefined, orderUpdatedAt: number, tracking: T | null | undefined, trackingUpdatedAt: number): T | null {
  if (["delivered", "cancelled"].includes(order?.status || "")) return order || null;
  if (!order) return tracking || null;
  if (!tracking) return order;
  const newest = trackingUpdatedAt >= orderUpdatedAt ? tracking : order;
  const other = newest === order ? tracking : order;
  if (!newest.riderId || newest.riderId !== other.riderId || !customerRiderIdentity(newest)) return newest;
  return { ...other, ...newest };
}
