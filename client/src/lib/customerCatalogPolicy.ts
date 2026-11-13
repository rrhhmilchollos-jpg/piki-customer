import type { Restaurant } from "../../../server/catalog";
import { isPublishedCustomerPartner } from "../../../shared/customerPartnerPublication";

const HIDDEN_PARTNER_NAMES = new Set([
  "la papa king",
  "nakama sushi xàtiva",
]);

export function isCustomerVisibleRestaurant(restaurant: Restaurant): boolean {
  return isPublishedCustomerPartner(restaurant) && !HIDDEN_PARTNER_NAMES.has(
    restaurant.name.trim().toLocaleLowerCase("es-ES"),
  );
}
