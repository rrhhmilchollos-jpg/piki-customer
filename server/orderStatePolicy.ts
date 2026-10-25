export const ORDER_STATES = [
  "placed",
  "accepted",
  "ready",
  "assigned",
  "picked_up",
  "delivering",
  "delivered",
  "cancelled",
] as const;
export type OrderState = typeof ORDER_STATES[number];
export type OrderActor = "partner" | "admin" | "fleet_manager" | "zone_manager" | "rider";

const PARTNER_TRANSITIONS: Partial<Record<OrderState, readonly OrderState[]>> = {
  placed: ["accepted"],
  accepted: ["ready"],
};
const OPERATIONS_TRANSITIONS: Partial<Record<OrderState, readonly OrderState[]>> = {
  placed: ["accepted", "cancelled"],
  accepted: ["ready", "cancelled"],
  ready: ["cancelled"],
};
const RIDER_TRANSITIONS: Partial<Record<OrderState, readonly OrderState[]>> = {
  picked_up: ["delivering"],
};

export function isOrderTransitionAllowed(
  actor: OrderActor,
  from: OrderState,
  to: OrderState,
): boolean {
  if (from === to || from === "delivered" || from === "cancelled") return false;
  if (actor === "partner") return Boolean(PARTNER_TRANSITIONS[from]?.includes(to));
  if (actor === "rider") return Boolean(RIDER_TRANSITIONS[from]?.includes(to));
  if (actor === "admin") return to === "cancelled" || Boolean(OPERATIONS_TRANSITIONS[from]?.includes(to));
  return Boolean(OPERATIONS_TRANSITIONS[from]?.includes(to));
}
