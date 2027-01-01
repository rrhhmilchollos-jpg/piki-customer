/** Same lifecycle gate as the canonical API; never an allowlist of businesses. */
export function isPublishedCustomerPartner(restaurant: {
  listingType?: unknown;
  fulfillmentMode?: unknown;
  internalDemo?: unknown;
  slug?: unknown;
  isActive?: unknown;
  onboardingStatus?: unknown;
  availabilityStatus?: unknown;
  menu?: unknown;
}): boolean {
  return restaurant.internalDemo !== true
    && restaurant.slug !== "kfc-xativa-test" && restaurant.slug !== "partner-test"
    && restaurant.isActive === true && restaurant.onboardingStatus === "approved"
    && restaurant.availabilityStatus === "available"
    && Array.isArray(restaurant.menu) && restaurant.menu.length > 0
    && restaurant.fulfillmentMode !== "assisted_purchase"
    && (restaurant.listingType === undefined || restaurant.listingType === "official_partner" || restaurant.listingType === "restaurant");
}

/**
 * Home listing gate: published partners PLUS "Próximamente" (coming_soon)
 * partners. Coming-soon rows are visible with a label and their full menu
 * and prices, but can never be ordered (isRestaurantOrderable vetoes them and
 * every dish is non-selectable).
 */
export function isListableCustomerPartner(restaurant: {
  listingType?: unknown;
  fulfillmentMode?: unknown;
  internalDemo?: unknown;
  slug?: unknown;
  isActive?: unknown;
  onboardingStatus?: unknown;
  availabilityStatus?: unknown;
  menu?: unknown;
}): boolean {
  if (isPublishedCustomerPartner(restaurant)) return true;
  return restaurant.availabilityStatus === "coming_soon"
    && restaurant.internalDemo !== true
    && restaurant.slug !== "kfc-xativa-test" && restaurant.slug !== "partner-test"
    && restaurant.isActive === true && restaurant.onboardingStatus === "approved"
    && restaurant.fulfillmentMode !== "assisted_purchase"
    && (restaurant.listingType === undefined || restaurant.listingType === "official_partner" || restaurant.listingType === "restaurant");
}
