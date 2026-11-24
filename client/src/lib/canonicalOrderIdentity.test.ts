import { describe, expect, it } from "vitest";
import { parseCanonicalOrderIdentity } from "@shared/orderReference";

describe("parseCanonicalOrderIdentity", () => {
  it("accepts the 12-digit identity and matching final-three pickup code returned by API Core", () => {
    expect(parseCanonicalOrderIdentity({ order: { orderNumber: "101842103254", pickupShortCode: "254" } }))
      .toEqual({ orderNumber: "101842103254", pickupShortCode: "254" });
  });

  it("rejects missing or malformed identities so Customer cannot invent a number for a new order", () => {
    expect(parseCanonicalOrderIdentity({ ok: true })).toBeNull();
    expect(parseCanonicalOrderIdentity({ order: { orderNumber: "ABC842103254", pickupShortCode: "254" } })).toBeNull();
    expect(parseCanonicalOrderIdentity({ order: { orderNumber: "101842103254", pickupShortCode: "253" } })).toBeNull();
  });
});
