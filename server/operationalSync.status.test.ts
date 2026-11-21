import { describe, expect, it } from "vitest";
import { customerStatusFromOperational } from "./operationalSync";

describe("operational status mapping", () => {
  it("traduce todas las etapas Partner a etapas Customer", () => {
    expect(Object.fromEntries(["pending", "accepted", "preparing", "ready_for_pickup", "assigned", "picked_up", "on_the_way", "delivered", "cancelled"].map((status) => [status, customerStatusFromOperational(status)]))).toEqual({
    pending: "placed", accepted: "accepted", preparing: "preparing", ready_for_pickup: "ready", assigned: "assigned", picked_up: "picked_up", on_the_way: "delivering", delivered: "delivered", cancelled: "cancelled",
    });
  });
  it("un estado desconocido no altera la tarjeta Customer", () => expect(customerStatusFromOperational("unknown")).toBeNull());
});
