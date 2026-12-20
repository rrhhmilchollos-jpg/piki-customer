import type { Restaurant } from "../../../server/catalog";
import { isCustomerVisibleRestaurant } from "./customerCatalogPolicy";

/** Never resolve by display name, partial slug or municipality. */
export function restaurantLinkIdentifier(value: unknown): string | null {
  return typeof value === "string" && value.length <= 160 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) ? value : null;
}
export function restaurantIdentifierFromSearch(search: string): string | null {
  return restaurantLinkIdentifier(new URLSearchParams(search).get("restaurant"));
}
export function restaurantMatchesIdentifier(restaurant: Restaurant | null | undefined, identifier: string): restaurant is Restaurant {
  return Boolean(restaurant && isCustomerVisibleRestaurant(restaurant) && (restaurant.id === identifier || restaurant.slug === identifier));
}
/** Location-scoped catalogue rows always win over an unscoped detail response. */
export function catalogueWithLinkedRestaurant(catalogue: Restaurant[] | undefined, linked: Restaurant | null): Restaurant[] | undefined {
  if (!catalogue) return undefined;
  if (!linked || catalogue.some(row => row.id === linked.id)) return catalogue;
  return [...catalogue, linked];
}

// Verified against the anonymous catalogue on 20-12-2026. These are exact public
// identities, not editorial aliases, guessed slugs or QR replacements.
export const GO_TACOS_CANALS = "go-tacos-mxdfk0db-c7c253";
