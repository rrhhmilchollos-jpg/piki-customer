import type { Restaurant } from "../../../server/catalog";

const HIDDEN_PARTNER_NAMES = new Set([
  "la papa king",
  "nakama sushi xàtiva",
]);

export function isCustomerVisibleRestaurant(
  restaurant: Pick<Restaurant, "name">,
): boolean {
  return !HIDDEN_PARTNER_NAMES.has(
    restaurant.name.trim().toLocaleLowerCase("es-ES"),
  );
}
