export const catalogAvailabilityStatuses = [
  "available",
  "coming_soon",
  "unavailable",
] as const;

export type CatalogAvailabilityStatus =
  (typeof catalogAvailabilityStatuses)[number];

export const catalogOnboardingStatuses = [
  "pending_review",
  "approved",
  "rejected",
  "suspended",
] as const;

export type CatalogOnboardingStatus =
  (typeof catalogOnboardingStatuses)[number];

/**
 * Public availability fields supplied by the canonical catalogue API.
 * Fields are optional only to keep legacy catalogue records working during
 * the migration; new API records should always include all three fields.
 */
export type CatalogAvailability = {
  availabilityStatus?: CatalogAvailabilityStatus;
  isActive?: boolean;
  onboardingStatus?: CatalogOnboardingStatus;
  /** Canonical public operational availability from presentCustomerCatalogRestaurant. */
  isOpen?: boolean;
  withinHours?: boolean;
  canOrder?: boolean;
  /** Kept only while older API records still publish the prior field name. */
  orderable?: boolean;
  /** When a public record supplies an empty menu, it cannot offer menu/cart actions. */
  menu?: readonly unknown[];
  listingType?: string | null;
  fulfillmentMode?: string;
};

/** A coming-soon lifecycle is never actionable; publication is a separate gate. */
export function isRestaurantComingSoon(
  restaurant: CatalogAvailability
): boolean {
  return restaurant.availabilityStatus === "coming_soon";
}

/**
 * A restaurant can receive menu, cart, quote, and checkout actions only when
 * every lifecycle signal allows it. Unknown legacy records remain orderable
 * until the public catalogue migration is complete.
 */
export function isRestaurantOrderable(
  restaurant: CatalogAvailability
): boolean {
  // Lifecycle vetoes always win, including during inconsistent API rollouts.
  if (
    (restaurant.listingType !== undefined && restaurant.listingType !== "official_partner" && restaurant.listingType !== "restaurant") ||
    restaurant.fulfillmentMode === "assisted_purchase" ||
    restaurant.availabilityStatus === "coming_soon" ||
    restaurant.availabilityStatus === "unavailable" ||
    restaurant.isActive === false ||
    restaurant.isOpen === false ||
    restaurant.withinHours === false ||
    (restaurant.onboardingStatus !== undefined && restaurant.onboardingStatus !== "approved") ||
    restaurant.menu?.length === 0
  ) return false;
  if (typeof restaurant.canOrder === "boolean") return restaurant.canOrder;
  if (typeof restaurant.orderable === "boolean") return restaurant.orderable;
  return true;
}

type CatalogAvailabilityDisplay = CatalogAvailability & {
  availabilityLabel?: string;
  reason?: string;
};

const technicalAvailabilityFlags = new Set([
  "available",
  "coming_soon",
  "unavailable",
  "open",
  "closed",
  "outside_hours",
  "inactive",
  "pending_review",
  "rejected",
  "not_orderable",
]);

function normalizedAvailabilityFlag(value?: string): string | undefined {
  const trimmed = value?.trim();
  return trimmed
    ? trimmed.toLocaleLowerCase("es-ES").replace(/[\s-]+/g, "_")
    : undefined;
}

function readableAvailabilityText(value?: string): string | undefined {
  const trimmed = value?.trim();
  return trimmed &&
    !technicalAvailabilityFlags.has(normalizedAvailabilityFlag(trimmed) ?? "")
    ? trimmed
    : undefined;
}

/**
 * Keeps operational flags internal to the catalogue contract. Customer-facing
 * cards receive a supplied human label when one exists, otherwise a concise
 * Spanish fallback derived from canonical availability signals.
 */
export function getRestaurantUnavailableLabel(
  restaurant: CatalogAvailabilityDisplay
): string {
  const availabilityLabel = readableAvailabilityText(
    restaurant.availabilityLabel
  );
  if (availabilityLabel) return availabilityLabel;

  const reason = readableAvailabilityText(restaurant.reason);
  if (reason) return reason;

  const rawAvailability = normalizedAvailabilityFlag(
    restaurant.availabilityStatus
  );
  const rawReason = normalizedAvailabilityFlag(restaurant.reason);
  const rawLabel = normalizedAvailabilityFlag(restaurant.availabilityLabel);
  if (
    isRestaurantComingSoon(restaurant) ||
    rawAvailability === "coming_soon" ||
    rawReason === "coming_soon" ||
    rawLabel === "coming_soon"
  ) {
    return "Disponible muy pronto";
  }
  if (
    restaurant.isOpen === false ||
    restaurant.withinHours === false ||
    rawReason === "closed" ||
    rawReason === "outside_hours"
  ) {
    return "Cerrado ahora";
  }
  if (restaurant.menu?.length === 0) return "Carta pendiente de publicación";
  return "No disponible ahora";
}
