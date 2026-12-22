import { describe, expect, it } from "vitest";
import { canSelectPaymentForQuote, effectivePaymentAvailability, isCustomerCashTotalWithinCap, paymentAvailabilityMessage, type CustomerPaymentPolicy } from "./customerPaymentAvailability";
const policy = { methods: [{ method: "cash", available: true, reason: null }], cash: { maxOrderCents: 4899, minOrderCents: 1000 } } as CustomerPaymentPolicy;
describe("effective checkout payment availability", () => {
  it("uses the same cash cap at the boundary as the legacy server checkout", () => {
    expect(isCustomerCashTotalWithinCap(4_989)).toBe(true);
    expect(isCustomerCashTotalWithinCap(4_990)).toBe(true);
    expect(isCustomerCashTotalWithinCap(4_991)).toBe(false);
    expect(isCustomerCashTotalWithinCap(-1)).toBe(false);
    expect(isCustomerCashTotalWithinCap(4_990.5)).toBe(false);
  });
  it("allows a cash-only choice to obtain a quote but not to submit without an amount", () => {
    const needsQuote = { ...policy, methods: [{ method: "cash", available: false, reason: "QUOTE_REQUIRED" }] } as CustomerPaymentPolicy;
    expect(canSelectPaymentForQuote(needsQuote, "cash")).toBe(true);
    expect(effectivePaymentAvailability(needsQuote, "cash")).toBe(false);
    const inactive = { ...needsQuote, methods: [{ method: "cash", available: false, reason: "CASH_PAYMENT_NOT_ENABLED_FOR_PARTNER" }] } as CustomerPaymentPolicy;
    expect(canSelectPaymentForQuote(inactive, "cash")).toBe(false);
  });
  it("fails closed for loading, errors, missing methods and malformed affirmative strings", () => {
    expect(effectivePaymentAvailability(null, "bizum")).toBe(false);
    expect(effectivePaymentAvailability(policy, "stripe")).toBe(false);
    expect(effectivePaymentAvailability(policy, "cash")).toBe(true);
    expect(effectivePaymentAvailability({ methods: [{ method: "bizum", available: "true" }] } as unknown as CustomerPaymentPolicy, "bizum")).toBe(false);
  });
  it("shows real merchant min/max instead of promising a universal cap", () => {
    expect(paymentAvailabilityMessage("CASH_ORDER_TOTAL_EXCEEDS_LIMIT", policy)).toContain("48,99");
    expect(paymentAvailabilityMessage("CASH_ORDER_TOTAL_BELOW_MINIMUM", policy)).toContain("10,00");
  });
  it.each(["BIZUM_NOT_ACTIVATED", "BIZUM_ACTIVATION_PENDING", "BIZUM_NOT_ENABLED"])("does not claim Bizum works when merchant activation is missing: %s", reason => {
    expect(paymentAvailabilityMessage(reason)).toContain("todavía no está habilitado");
  });
  it("describes actual provider amount and country requirements", () => {
    expect(paymentAvailabilityMessage("BIZUM_AMOUNT_OUT_OF_RANGE")).toContain("0,50 €");
    expect(paymentAvailabilityMessage("BIZUM_REQUIRES_ES_CUSTOMER")).toContain("España");
  });
});
