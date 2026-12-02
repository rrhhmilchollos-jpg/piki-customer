export const DISPATCH_RADII_KM = [3, 5, 8] as const;
export const OFFER_TTL_SECONDS = 45;
export const MAX_DISPATCH_ATTEMPTS = 3;

export type Coordinates = { latitude: number; longitude: number };
export type OperationalZone = {
  id: string;
  code: string;
  name: string;
  status: "draft" | "active" | "paused" | "closed";
  mode: "normal" | "rain" | "high_demand" | "emergency";
};
export type DeliveryRate = {
  baseFeeCents: number;
  includedKm: number;
  extraKmFeeCents: number;
  config: Record<string, unknown>;
};
export type CoverageResult = {
  covered: boolean;
  zone: OperationalZone | null;
  restaurants: Array<{ id: string; name: string; address: unknown; zoneId: string | null }>;
  waitlist: boolean;
};
export type QuoteInput = {
  distanceKm: number;
  subtotalCents: number;
  promotionCode?: string | null;
};
export type QuoteResult = {
  deliveryCents: number;
  originalDeliveryCents: number;
  promotion: { applied: boolean; code: string | null; discountCents: number; reason?: string };
};

function asNonNegativeInteger(value: unknown, fallback = 0) {
  return Number.isInteger(value) && Number(value) >= 0 ? Number(value) : fallback;
}

export function calculateDeliveryQuote(rate: DeliveryRate, input: QuoteInput): QuoteResult {
  const distanceKm = Math.max(0, input.distanceKm);
  const includedKm = Math.max(0, rate.includedKm);
  const extraKm = Math.max(0, distanceKm - includedKm);
  const originalDeliveryCents = Math.max(0, Math.round(rate.baseFeeCents + extraKm * rate.extraKmFeeCents));
  const promotion = (rate.config.free_delivery_promotion ?? {}) as Record<string, unknown>;
  const enabled = promotion.enabled === true;
  const configuredCode = typeof promotion.code === "string" ? promotion.code.trim().toUpperCase() : "";
  const minimumSubtotalCents = asNonNegativeInteger(promotion.minimum_subtotal_cents, 0);
  const requestedCode = input.promotionCode?.trim().toUpperCase() ?? "";
  const codeMatches = configuredCode.length > 0 && requestedCode === configuredCode;
  const subtotalMatches = input.subtotalCents >= minimumSubtotalCents;
  const applies = enabled && codeMatches && subtotalMatches;
  const discountCents = applies ? originalDeliveryCents : 0;
  return {
    deliveryCents: originalDeliveryCents - discountCents,
    originalDeliveryCents,
    promotion: applies
      ? { applied: true, code: configuredCode, discountCents }
      : { applied: false, code: requestedCode || null, discountCents: 0, reason: enabled && codeMatches ? "minimum_subtotal_not_reached" : "promotion_not_available" },
  };
}

export type DispatchCandidate = {
  riderId: string;
  distanceKm: number;
  score: number;
};

export function selectBestCandidate(candidates: DispatchCandidate[]) {
  return [...candidates].sort((a, b) => b.score - a.score || a.distanceKm - b.distanceKm)[0] ?? null;
}

export function radiusForAttempt(attemptNumber: number) {
  if (!Number.isInteger(attemptNumber) || attemptNumber < 1 || attemptNumber > MAX_DISPATCH_ATTEMPTS) throw new Error("dispatch_attempt_out_of_range");
  return DISPATCH_RADII_KM[attemptNumber - 1];
}
