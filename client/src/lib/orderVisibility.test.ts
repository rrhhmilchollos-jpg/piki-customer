import { describe, expect, it } from "vitest";
import { CUSTOMER_ACTIVE_ORDER_MAX_AGE_MS, isRecentActiveCustomerOrder } from "./orderVisibility";

describe("customer order visibility", () => {
  const now = Date.UTC(2026, 10, 1, 12, 0, 0);
  const base = { active: true, status: "ready", createdAt: now };

  it("keeps a recent active order eligible for tracking", () => {
    expect(isRecentActiveCustomerOrder({ ...base, createdAt: now - 60_000 }, now)).toBe(true);
  });

  it("ignores active-looking orders older than twelve hours", () => {
    expect(isRecentActiveCustomerOrder({ ...base, createdAt: now - CUSTOMER_ACTIVE_ORDER_MAX_AGE_MS - 1 }, now)).toBe(false);
  });

  it("never reopens terminal orders", () => {
    expect(isRecentActiveCustomerOrder({ ...base, status: "delivered" }, now)).toBe(false);
    expect(isRecentActiveCustomerOrder({ ...base, status: "cancelled" }, now)).toBe(false);
  });
});
