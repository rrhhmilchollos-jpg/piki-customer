export type CustomerQuoteExpectation = {
  subtotalCents: number;
  deliveryFeeCents: number;
  serviceFeeCents: number;
  creditAppliedCents: number;
  /** Descuento promocional (p. ej. envío gratis de bienvenida). Ausente = 0. */
  promoDiscountCents?: number;
  totalCents: number;
  quoteToken: string;
};
export type CanonicalOrderQuote = {
  subtotalCents: number;
  minimumOrderCents: number | null;
  minimumOrderMet: boolean;
  minimumOrderMessage: string | null;
  deliveryFeeCents: number | null;
  serviceFeeCents: number | null;
  creditAppliedCents: number;
  promoDiscountCents?: number;
  totalCents: number | null;
  needsAddress: boolean;
  expectation: CustomerQuoteExpectation | null;
  // The API contract is EUR (Stripe eur); omission retains that legacy contract.
  currency?: "EUR" | "eur";
  canCheckout?: boolean;
  paymentAvailability?: { available: boolean; reason: string | null };
};
export type CheckoutReadyQuote = CanonicalOrderQuote & Omit<CustomerQuoteExpectation, "quoteToken"> & {
  expectation: CustomerQuoteExpectation;
};
const cents = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
const amountKeys = ["subtotalCents", "deliveryFeeCents", "serviceFeeCents", "creditAppliedCents", "totalCents"] as const;
const coherentCurrency = (value: { currency?: unknown }) => value.currency === undefined || value.currency === "EUR" || value.currency === "eur";
export function validCanonicalQuote(value: unknown, subtotalCents: number): value is CheckoutReadyQuote {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const q = value as CanonicalOrderQuote;
  if (q.needsAddress !== false || !cents(subtotalCents) || q.subtotalCents !== subtotalCents || !cents(q.minimumOrderCents) || typeof q.minimumOrderMet !== "boolean" || q.minimumOrderMet !== (q.subtotalCents >= q.minimumOrderCents) || typeof q.minimumOrderMessage !== "string" || !coherentCurrency(q) || !amountKeys.every(key => cents(q[key]))) return false;
  const gross = q.subtotalCents + q.deliveryFeeCents! + q.serviceFeeCents!;
  const promo = q.promoDiscountCents ?? 0;
  if (q.promoDiscountCents !== undefined && !cents(q.promoDiscountCents)) return false;
  if (!cents(gross) || promo > gross || q.creditAppliedCents > gross - promo || q.totalCents !== gross - promo - q.creditAppliedCents) return false;
  const expected = q.expectation;
  return Boolean(expected && typeof expected === "object" && !Array.isArray(expected) &&
    Object.keys(expected).length === (("promoDiscountCents" in expected) ? 7 : 6) && typeof expected.quoteToken === "string" && /^[a-f0-9]{64}$/.test(expected.quoteToken) &&
    amountKeys.every(key => cents(expected[key]) && expected[key] === q[key]) &&
    (("promoDiscountCents" in expected) ? cents(expected.promoDiscountCents) && expected.promoDiscountCents === promo : q.promoDiscountCents === undefined || q.promoDiscountCents === 0));
}
export function quoteReadyForCheckout(input: { quote: unknown; subtotalCents: number; hasDeliveryLocation: boolean; basketValid: boolean; fetching: boolean; error: boolean; dataUpdatedAt: number; catalogUpdatedAt: number; now: number }): boolean {
  const valid = validCanonicalQuote(input.quote, input.subtotalCents);
  return input.basketValid && input.hasDeliveryLocation && !input.fetching && !input.error && input.dataUpdatedAt > 0 && input.dataUpdatedAt >= input.catalogUpdatedAt && input.now >= input.dataUpdatedAt && input.now - input.dataUpdatedAt < 30_000 &&
    valid && (input.quote as CanonicalOrderQuote).minimumOrderMet && (input.quote as CanonicalOrderQuote).canCheckout !== false
    && (input.quote as CanonicalOrderQuote).paymentAvailability?.available !== false;
}
/** Match the quote captured at submission, not a subsequent cache refresh. Never accept a lesser net/credit. */
export function checkoutMatchesQuote(response: unknown, quote: unknown): boolean {
  if (!response || typeof response !== "object" || !quote || typeof quote !== "object") return false;
  const q = quote as CanonicalOrderQuote;
  const r = response as { totalCents?: unknown; creditAppliedCents?: unknown; currency?: unknown };
  return validCanonicalQuote(q, q.subtotalCents) && coherentCurrency(r) && cents(r.totalCents) && cents(r.creditAppliedCents) &&
    r.totalCents === q.totalCents && r.creditAppliedCents === q.creditAppliedCents;
}
