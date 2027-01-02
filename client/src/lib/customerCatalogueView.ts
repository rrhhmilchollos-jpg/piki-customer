import type { Restaurant } from "../../../server/catalog";
import { catalogueFounderPriority, filterCatalogue, normalizeCatalogueText, type CatalogueFilter } from "@shared/catalogGeography";
import { getRestaurantUnavailableLabel } from "@shared/catalogAvailability";
import { isCustomerVisibleRestaurant } from "./customerCatalogPolicy";
import { hasPublishedOrderAvailability, publishedDeliveryEstimate } from "./customerCardSignals";
import { belongsToMunicipality, type Municipality } from "./municipalities";

const COSTERA_CORREDOR_MUNICIPALITIES = new Set(["xativa", "canals", "l alcudia de crespins"]);
// Hong FaFa, Go Tacos y Döner Kebab Canals son partners oficiales activos:
// sin incluirlos, la navegación municipal del corredor los ocultaba aunque
// la API los devuelve como available con carta completa.
const COSTERA_CORREDOR_RESTAURANTS = new Set(["kazoku xativa", "alibaba kebab", "mr rooster", "eleven burgers", "kings tacos", "go tacos", "restaurante chino hong fafa", "hong fafa", "doner kebab canals", "döner kebab canals"]);

function catalogueName(value?: string): string {
  return normalizeCatalogueText(value).replace(/[’']/g, " ").replace(/\s+/g, " ").trim();
}

export function isCosteraCorredorMunicipality(municipality: Municipality | null): boolean {
  return Boolean(municipality && COSTERA_CORREDOR_MUNICIPALITIES.has(catalogueName(municipality.name)));
}

/**
 * Browsing a municipality in the operating polygon is intentionally stricter
 * than a generic locality lookup. This prevents Algemesí inventory leaking
 * into the Xàtiva–Canals storefront while preserving the API's exact-point
 * coverage verdict for real delivery addresses.
 */
export function strictOperationalZoneCatalogue(
  catalogue: readonly Restaurant[],
  municipality: Municipality | null,
  hasExactDeliveryPoint = false,
): Restaurant[] {
  if (!municipality || hasExactDeliveryPoint) return [...catalogue].filter(isCustomerVisibleRestaurant);
  const municipalityName = catalogueName(municipality.name);
  if (COSTERA_CORREDOR_MUNICIPALITIES.has(municipalityName)) {
    return catalogue.filter((restaurant) => {
      const name = catalogueName(restaurant.name);
      return Array.from(COSTERA_CORREDOR_RESTAURANTS).some((allowed) => name === allowed || name.startsWith(`${allowed} `));
    });
  }
  if (municipalityName === "algemesi") {
    return catalogue.filter((restaurant) => catalogueName(restaurant.locality) === "algemesi" || catalogueName(restaurant.name) === "kazoku algemesi");
  }
  return [...catalogue];
}

export function customerCatalogueUnavailableLabel(restaurant: Restaurant): string {
  if (restaurant.availabilityStatus === "coming_soon") return restaurant.upcomingMessage || "Disponible muy pronto";
  if (restaurant.reason === "paused") return "Pedidos pausados";
  if (restaurant.canOrder === undefined && restaurant.isOpen !== false && restaurant.withinHours !== false) return "Disponibilidad por confirmar";
  return getRestaurantUnavailableLabel(restaurant);
}

/** Future delivery reservations are available for open partners and explicitly closed partners, never paused or inactive ones. */
export function canScheduleCustomerRestaurant(restaurant: Restaurant): boolean {
  return (hasPublishedOrderAvailability(restaurant) || (restaurant.canOrder === false && restaurant.reason === "closed")) && isCustomerVisibleRestaurant(restaurant);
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
