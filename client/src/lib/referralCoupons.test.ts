import { describe, expect, it } from "vitest";
import { availableReferralCoupons, withReferralPromoCode } from "./referralCoupons";

const coupon = { id: "c1", code: " ref-abc-1 ", amount: 5, minSubtotal: 15, label: "Vale 1/4", expiresAt: null };
describe("bonos de engagement, no cálculo de descuentos local", () => {
  it("interpreta euros y conserva únicamente el bono devuelto de 5 € con mínimo 15 €", () => {
    expect(availableReferralCoupons({ coupons: [coupon] })).toEqual([{ ...coupon, code: "REF-ABC-1" }]);
    expect(availableReferralCoupons({ coupons: [{ ...coupon, amount: 500, minSubtotal: 1500 }] })).toEqual([]);
  });
  it.each([null, {}, { coupons: null }, { coupons: {} }])("datos ausentes no inventan cupones %#", payload => {
    expect(availableReferralCoupons(payload)).toEqual([]);
  });
  it.each([{ id: "" }, { code: " " }, { code: null }, { amount: 20 }, { minSubtotal: 10 }, { expiresAt: "invalid" }, { expiresAt: "2026-01-01T00:00:00Z" }, { usedAt: "2026-01-01T00:00:00Z" }])("omite bono no utilizable %j", changes => {
    expect(availableReferralCoupons({ coupons: [{ ...coupon, ...changes }] }, Date.parse("2026-12-01"))).toEqual([]);
  });
  it("caducidad en el límite se excluye y el futuro se conserva", () => {
    const now = Date.parse("2026-12-01");
    expect(availableReferralCoupons({ coupons: [{ ...coupon, expiresAt: new Date(now).toISOString() }] }, now)).toEqual([]);
    expect(availableReferralCoupons({ coupons: [{ ...coupon, expiresAt: new Date(now + 1).toISOString() }] }, now)).toHaveLength(1);
  });
  it("quote recibe el código normalizado sin cambiar cesta, ubicación, método o franja", () => {
    const input = { restaurantId: "r", items: [{ id: "p", quantity: 2 }], deliveryLocation: { latitude: 39, longitude: -0.5 }, paymentMethod: "bizum", scheduledFor: "2099-01-01T12:00:00Z" };
    expect(withReferralPromoCode(input, " ref-abc-1 ", true)).toEqual({ ...input, promoCode: "REF-ABC-1" });
    expect(input).not.toHaveProperty("promoCode");
    expect(withReferralPromoCode(input, "REF-ABC-1", false)).toBe(input);
    expect(withReferralPromoCode(input, " ", true)).toBe(input);
  });
});
