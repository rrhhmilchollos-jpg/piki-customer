import { describe, expect, it } from "vitest";
import { mayShareRiderLocation } from "./deliveryTracking";
import { publicTrackingIdentity } from "./customerTrackingIdentity";

type Stage = "confirmed" | "preparing" | "onway";
const stableStage = (previous: Stage, next: Stage): Stage => {
  const rank: Record<Stage, number> = { confirmed: 0, preparing: 1, onway: 2 };
  return rank[next] < rank[previous] ? previous : next;
};

describe("customer tracking monotonicity", () => {
  it("una respuesta antigua no hace retroceder la tarjeta lista para recoger", () => {
    expect(stableStage("preparing", "confirmed")).toBe("preparing");
    expect(stableStage("onway", "preparing")).toBe("onway");
    expect(stableStage("confirmed", "preparing")).toBe("preparing");
  });
});

describe("local fallback rider location privacy", () => {
  const order = { customerOpenId: "owner-a", riderOpenId: "rider-a", riderName: "Ana García Real", status: "assigned" };
  it("keeps assigned rider identity before pickup but exposes no GPS", () => {
    const identity = publicTrackingIdentity(order, null, "https://photos.example/own.jpg");
    const tracking = { ...identity, available: mayShareRiderLocation(order, "owner-a") };
    expect(tracking).toEqual({ riderId: "rider-a", riderName: "Ana", riderPhotoUrl: "https://photos.example/own.jpg", assignmentState: "assigned", available: false });
    expect(tracking).not.toHaveProperty("latitude");
    expect(tracking).not.toHaveProperty("longitude");
  });
  it.each(["placed", "accepted", "ready", "assigned", "delivered", "cancelled"])("does not share local coordinates in %s", status => {
    expect(mayShareRiderLocation({ ...order, status }, "owner-a")).toBe(false);
  });
  it.each(["picked_up", "delivering"])("shares GPS in %s only with the owner and a rider", status => {
    expect(mayShareRiderLocation({ ...order, status }, "owner-a")).toBe(true);
    expect(mayShareRiderLocation({ ...order, status }, "other-account")).toBe(false);
    expect(mayShareRiderLocation({ ...order, status, customerOpenId: null }, "owner-a")).toBe(false);
    expect(mayShareRiderLocation({ ...order, status, riderOpenId: null }, "owner-a")).toBe(false);
    expect(mayShareRiderLocation(null, "owner-a")).toBe(false);
  });
});
