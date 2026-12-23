export type ReferralCoupon = { id: string; code: string; label: string; amount: number; minSubtotal: number; expiresAt: string | null };

/** The engagement endpoint exposes euros, not cents. Eligibility stays server-side. */
export function availableReferralCoupons(payload: unknown, now = Date.now()): ReferralCoupon[] {
  const coupons = (payload as { coupons?: unknown } | null)?.coupons;
  if (!Array.isArray(coupons)) return [];
  return coupons.flatMap((coupon): ReferralCoupon[] => {
    if (!coupon || typeof coupon.id !== "string" || !coupon.id.trim() || typeof coupon.code !== "string" || !coupon.code.trim() || Number(coupon.amount) !== 5 || Number(coupon.minSubtotal) !== 15 || coupon.usedAt) return [];
    const expiry = coupon.expiresAt == null ? null : Date.parse(coupon.expiresAt);
    if (expiry !== null && (!Number.isFinite(expiry) || expiry <= now)) return [];
    return [{ id: coupon.id, code: coupon.code.trim().toUpperCase(), label: typeof coupon.label === "string" && coupon.label.trim() ? coupon.label : "Bono de referido", amount: 5, minSubtotal: 15, expiresAt: coupon.expiresAt ?? null }];
  });
}

export function withReferralPromoCode<T extends object>(input: T, code: string, authenticated: boolean): T & { promoCode?: string } {
  const normalized = code.trim().toUpperCase();
  return authenticated && normalized ? { ...input, promoCode: normalized } : input;
}
