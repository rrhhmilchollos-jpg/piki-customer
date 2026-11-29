import type { Restaurant } from "../../../server/catalog";
import { catalogueFounderPriority, filterCatalogue, normalizeCatalogueText, type CatalogueFilter } from "@shared/catalogGeography";
import { getRestaurantUnavailableLabel } from "@shared/catalogAvailability";
import { isCustomerVisibleRestaurant } from "./customerCatalogPolicy";
import { hasPublishedOrderAvailability, publishedDeliveryEstimate } from "./customerCardSignals";
import { belongsToMunicipality, type Municipality } from "./municipalities";

export function customerCatalogueUnavailableLabel(restaurant: Restaurant): string {
  if (restaurant.reason === "paused") return "Pedidos pausados";
  if (restaurant.canOrder === undefined && restaurant.isOpen !== false && restaurant.withinHours !== false) return "Disponibilidad por confirmar";
  return getRestaurantUnavailableLabel(restaurant);
}

/** Only an explicitly scheduled closure permits the existing future reservation flow. */
export function canScheduleCustomerRestaurant(restaurant: Restaurant): boolean {
  return restaurant.canOrder === false && restaurant.reason === "closed" && isCustomerVisibleRestaurant(restaurant);
}

/** Municipal browsing includes closed partners; a postal selection is not a delivery point. */
export function municipalCustomerCatalogue(
  catalogue: readonly Restaurant[], input: CatalogueFilter,
  municipality: Municipality | null, official: readonly Municipality[] = [],
): Restaurant[] {
  const municipalBrowse = !input.deliveryLocation && municipality !== null;
  // An authoritative municipality code/alias must not be vetoed by a second
  // textual locality comparison. Preserve explicit CP/category/query filters.
  const scoped = filterCatalogue(catalogue.filter(isCustomerVisibleRestaurant), municipalBrowse ? { ...input, locality: undefined } : input);
  return municipalBrowse ? scoped.filter(row => belongsToMunicipality(row, municipality, official)) : scoped;
}

/** Never filter by runtime opening flags: unknown/closed partners remain discoverable. */
export function visibleCustomerCatalogue(catalogue: readonly Restaurant[], query = "", category = ""): Restaurant[] {
  const term = normalizeCatalogueText(query);
  const minutes = (restaurant: Restaurant) => {
    const match = /\d+/.exec(publishedDeliveryEstimate(restaurant) || "");
    return match ? Number(match[0]) : Number.POSITIVE_INFINITY;
  };
  return catalogue.filter(row => (!category || (row.category || row.cuisine || "").trim() === category)
    && (!term || normalizeCatalogueText([row.name, row.category, row.cuisine].filter(Boolean).join(" ")).includes(term)))
    .sort((a, b) => Number(hasPublishedOrderAvailability(b)) - Number(hasPublishedOrderAvailability(a))
      || catalogueFounderPriority(a) - catalogueFounderPriority(b)
      || minutes(a) - minutes(b)
      || a.name.localeCompare(b.name, "es-ES"));
}
