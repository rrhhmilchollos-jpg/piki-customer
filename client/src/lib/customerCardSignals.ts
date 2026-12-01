import type { Restaurant } from "../../../server/catalog";
import { isRestaurantOrderable } from "@shared/catalogAvailability";

/** Only a numeric, explicitly published minute estimate is a delivery estimate. */
export function publishedDeliveryEstimate(restaurant: Restaurant): string | null {
  if (!isRestaurantOrderable(restaurant)) return null;
  if (Array.isArray(restaurant.etaMinutes) && restaurant.etaMinutes.length === 2) {
    const [min, max] = restaurant.etaMinutes;
    if (Number.isInteger(min) && Number.isInteger(max) && min >= 1 && max >= min && max <= 300) {
      return min === max ? `${min} min` : `${min}–${max} min`;
    }
  }
  if (typeof restaurant.eta !== "string") return null;
  const match = restaurant.eta.trim().match(/^(\d{1,3})(?:\s*[-–—]\s*(\d{1,3}))?\s*(?:min|minutos?)\.?$/i);
  if (!match) return null;
  const min = Number(match[1]);
  const max = match[2] ? Number(match[2]) : min;
  if (min < 1 || max < min || max > 300) return null;
  return min === max ? `${min} min` : `${min}–${max} min`;
}

/** Unlike legacy permissive orderability, this requires a positive API signal. */
export function hasPublishedOrderAvailability(restaurant: Restaurant): boolean {
  return restaurant.canOrder === true && isRestaurantOrderable(restaurant);
}
