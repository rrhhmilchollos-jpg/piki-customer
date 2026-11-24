import { describe, expect, it } from "vitest";
import { fallbackOrderNumber, isValidOrderNumber, orderReference, pickupShortCodeFromOrderNumber } from "./orderReference";

describe("12-digit customer order references", () => {
  it("accepts exactly twelve numeric digits", () => { expect(isValidOrderNumber("000123456789")).toBe(true); expect(isValidOrderNumber("12345678901")).toBe(false); expect(isValidOrderNumber("12345678901x")).toBe(false); });
  it("always derives pickup code from the last three digits", () => { expect(pickupShortCodeFromOrderNumber("000123456789")).toBe("789"); expect(orderReference("legacy").pickupShortCode).toBe(orderReference("legacy").orderNumber.slice(-3)); });
  it("creates deterministic numeric 12-digit fallbacks", () => { expect(fallbackOrderNumber("old-order")).toBe(fallbackOrderNumber("old-order")); expect(fallbackOrderNumber("old-order")).toMatch(/^\d{12}$/); });
  it("zero-pads numeric legacy references and keeps the short alias derived", () => { expect(orderReference("123")).toMatchObject({ orderNumber: "000000000123", pickupShortCode: "123", shortOrderNumber: "123" }); });
  it("rejects an invalid number for pickup derivation", () => { expect(() => pickupShortCodeFromOrderNumber("123")).toThrow(); });
});
