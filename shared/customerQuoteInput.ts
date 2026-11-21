import { z } from "zod";
const cents = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
export const customerQuoteExpectationSchema = z.object({
  subtotalCents: cents,
  deliveryFeeCents: cents,
  serviceFeeCents: cents,
  creditAppliedCents: cents,
  promoDiscountCents: cents.optional(),
  totalCents: cents,
  quoteToken: z.string().regex(/^[a-f0-9]{64}$/),
}).strict();
