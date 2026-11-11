export type CustomerOrderVisibility = {
  active: boolean;
  createdAt: number | string | Date;
  status: string;
};

const TERMINAL_STATUSES = new Set(["delivered", "cancelled"]);
export const CUSTOMER_ACTIVE_ORDER_MAX_AGE_MS = 12 * 60 * 60 * 1000;

/**
 * An order can open the live-tracking UI only while it is recent and non-terminal.
 * This is deliberately a presentation safety net: the operational API remains the
 * source of truth for the actual delivery transition.
 */
export function isRecentActiveCustomerOrder(
  order: CustomerOrderVisibility,
  now = Date.now(),
): boolean {
  if (!order.active || TERMINAL_STATUSES.has(order.status)) return false;
  // Central JSON returns ISO dates; the local server returns epoch milliseconds.
  const createdAt = typeof order.createdAt === "number"
    ? order.createdAt
    : order.createdAt instanceof Date
      ? order.createdAt.getTime()
      : /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(order.createdAt)
        ? Date.parse(order.createdAt)
        : NaN;
  if (!Number.isFinite(createdAt) || !Number.isFinite(now)) return false;
  const age = now - createdAt;
  return age >= 0 && age <= CUSTOMER_ACTIVE_ORDER_MAX_AGE_MS;
}
