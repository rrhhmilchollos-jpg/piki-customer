import { conservativePublicRiderName, customerRiderIdentity } from "../shared/customerRiderIdentity";
import type { OperationalTracking } from "./operationalSync";

type LocalOrder = { status: string; riderOpenId: string | null; riderName: string | null };
export function publicTrackingIdentity(order: LocalOrder, live: OperationalTracking | null, localPhotoUrl: string | null = null) {
  const input = live ? { status: live.status, riderId: live.riderId, riderName: live.riderName, riderPhotoUrl: live.riderPhotoUrl, assignmentState: live.assignmentState }
    : { status: order.status, riderId: order.riderOpenId, riderName: conservativePublicRiderName(order.riderName), riderPhotoUrl: localPhotoUrl, assignmentState: order.riderOpenId && ["assigned", "picked_up", "delivering"].includes(order.status) ? "assigned" : "unassigned" };
  const identity = customerRiderIdentity(input);
  return { riderId: identity?.id ?? null, riderName: identity?.name ?? null, riderPhotoUrl: identity?.photoUrl ?? null, assignmentState: identity ? input.assignmentState || "assigned" : "unassigned" };
}
