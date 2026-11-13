import { describe, expect, it } from "vitest";
import { publicTrackingIdentity } from "./customerTrackingIdentity";
import { customerRiderIdentity, latestRiderTracking } from "../shared/customerRiderIdentity";
import type { OperationalTracking } from "./operationalSync";
const order = { status: "assigned", riderOpenId: "old-local", riderName: "Ana García Fernández" };
const live = { status: "on_the_way", riderId: "rider-1", riderName: "María G.", riderPhotoUrl: "https://photos.example/rider.jpg", assignmentState: "assigned", locationAvailable: false } as OperationalTracking;
describe("customer tracking local identity contract", () => {
  it("preserves backend's already-public name and own photo independently from GPS", () => {
    expect(publicTrackingIdentity(order, live)).toEqual({ riderId: "rider-1", riderName: "María G.", riderPhotoUrl: live.riderPhotoUrl, assignmentState: "assigned" });
  });
  it("uses only conservative first name in legacy local endpoints", () => {
    expect(publicTrackingIdentity(order, null).riderName).toBe("Ana");
    expect(publicTrackingIdentity({ ...order, riderName: "María del Carmen García" }, null).riderName).toBe("María");
  });
  it("clears stale local rider when canonical riderId disappears or delivery ends", () => {
    expect(publicTrackingIdentity(order, { ...live, riderId: null }).riderName).toBeNull();
    expect(publicTrackingIdentity(order, { ...live, status: "delivered" }).riderPhotoUrl).toBeNull();
    expect(publicTrackingIdentity({ ...order, status: "delivered" }, null).riderId).toBeNull();
  });
  it("never combines photo/name or old GPS from different rider ACKs", () => {
    const a = { riderId: "A", riderName: "Ana G.", riderPhotoUrl: "https://photos.example/a.jpg", available: true };
    const b = { riderId: "B", riderName: "Bea S.", riderPhotoUrl: null };
    expect(latestRiderTracking(b, 200, a, 100)).toEqual(b);
    expect(latestRiderTracking(a, 100, { riderId: null }, 200)).toEqual({ riderId: null });
    expect(customerRiderIdentity({ riderName: "Phantom" })).toBeNull();
  });
});
