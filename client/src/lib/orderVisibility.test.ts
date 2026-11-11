import { describe, expect, it } from "vitest";
import { CUSTOMER_ACTIVE_ORDER_MAX_AGE_MS, isRecentActiveCustomerOrder } from "./orderVisibility";

describe("customer order visibility", () => {
  const now = Date.UTC(2026, 10, 1, 12, 0, 0);
  const base = { active: true, status: "ready", createdAt: now };

  it("keeps a recent active epoch order eligible for tracking", () => {
    expect(isRecentActiveCustomerOrder({ ...base, createdAt: now - 60_000 }, now)).toBe(true);
  });
  it("accepts the canonical JSON ISO date and an equivalent timezone offset", () => {
    expect(isRecentActiveCustomerOrder({ ...base, createdAt: "2026-11-01T11:59:00.000Z" }, now)).toBe(true);
    expect(isRecentActiveCustomerOrder({ ...base, createdAt: "2026-11-01T12:59:00+01:00" }, now)).toBe(true);
  });
  it("accepts local Date objects", () => {
    expect(isRecentActiveCustomerOrder({ ...base, createdAt: new Date(now - 60_000) }, now)).toBe(true);
  });
  it("keeps the twelve-hour boundary and rejects older epoch and ISO dates", () => {
    expect(isRecentActiveCustomerOrder({ ...base, createdAt: now - CUSTOMER_ACTIVE_ORDER_MAX_AGE_MS }, now)).toBe(true);
    for (const createdAt of [now - CUSTOMER_ACTIVE_ORDER_MAX_AGE_MS - 1, new Date(now - CUSTOMER_ACTIVE_ORDER_MAX_AGE_MS - 1).toISOString()]) {
      expect(isRecentActiveCustomerOrder({ ...base, createdAt }, now)).toBe(false);
    }
  });
  it.each(["", "invalid", "0", "2026-11-01", "2026-11-01T11:59:00", "2026-99-99T11:59:00Z", NaN, Infinity, new Date(NaN)])("rejects an invalid or ambiguous timestamp: %s", (createdAt) => {
    expect(isRecentActiveCustomerOrder({ ...base, createdAt }, now)).toBe(false);
  });
  it("rejects future timestamps and invalid clocks", () => {
    expect(isRecentActiveCustomerOrder({ ...base, createdAt: new Date(now + 1).toISOString() }, now)).toBe(false);
    expect(isRecentActiveCustomerOrder(base, NaN)).toBe(false);
  });
  it("never reopens terminal or inactive orders", () => {
    for (const status of ["delivered", "cancelled"]) {
      expect(isRecentActiveCustomerOrder({ ...base, status, createdAt: new Date(now).toISOString() }, now)).toBe(false);
    }
    expect(isRecentActiveCustomerOrder({ ...base, active: false }, now)).toBe(false);
  });
});
