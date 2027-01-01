import {
  catalogAvailabilityStatuses,
  catalogOnboardingStatuses,
  type CatalogAvailabilityStatus,
  type CatalogOnboardingStatus,
} from "../shared/catalogAvailability.js";
import { normalizeMenuAllergens } from "../shared/menuAllergens.js";
import { isListableCustomerPartner, isPublishedCustomerPartner } from "../shared/customerPartnerPublication.js";
import { isPublishedInterval, isPublishedOverride } from "../shared/publishedHoursValidation.js";
import type {
  MenuItem,
  MenuModifierGroup,
  MenuModifierOption,
  OpeningHoursDay,
  OpeningHoursInterval,
  OpeningHoursOverride,
  Restaurant,
} from "./catalog";

const DEFAULT_PUBLIC_CATALOG_URL =
  "https://api.pikidelivery.com/api/v1/catalog/restaurants";
// Render/MongoDB is the catalogue source of truth. Do not keep a process-local
// snapshot after a Partner publication or the PWA SSE invalidation.
const CACHE_TTL_MS = 0;

// Estos partners han sido retirados del frontend cliente. Se mantienen sus
// registros en la API para conservar trazabilidad, pero no deben publicarse en
// ninguna lista ni ficha pública del cliente.
const HIDDEN_CUSTOMER_PARTNER_SLUGS = new Set([
  "la-papa-king-mudk72i5",
  "nakama-sushi-xativa",
]);
const HIDDEN_CUSTOMER_PARTNER_NAMES = new Set([
  "la papa king",
  "nakama sushi xàtiva",
]);

type UnknownRecord = Record<string, unknown>;
type CachedCatalogue = { expiresAt: number; restaurants: Restaurant[] };

let cachedCatalogue: CachedCatalogue | null = null;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringValue(value: unknown, maximum = 10_000): string | undefined {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim().slice(0, maximum)
    : undefined;
}

function numberValue(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
}

function booleanValue(value: unknown): boolean | undefined {
  return typeof value === "boolean" ? value : undefined;
}

function enumValue<T extends readonly string[]>(
  value: unknown,
  allowed: T
): T[number] | undefined {
  return typeof value === "string" &&
    (allowed as readonly string[]).includes(value)
    ? (value as T[number])
    : undefined;
}

function isHiddenFromCustomerCatalogue(value: UnknownRecord): boolean {
  const slug = stringValue(value.slug, 160)?.toLowerCase();
  const name = stringValue(value.name, 160)?.toLocaleLowerCase("es-ES");
  return Boolean(
    (slug && HIDDEN_CUSTOMER_PARTNER_SLUGS.has(slug)) ||
      (name && HIDDEN_CUSTOMER_PARTNER_NAMES.has(name)),
  );
}

function mapOpeningHourSlot(value: unknown) {
  if (!isRecord(value)) return undefined;
  const open = stringValue(value.open, 8);
  const close = stringValue(value.close, 8);
  const closed = booleanValue(value.closed);
  if (!open && !close && closed === undefined) return undefined;
  return {
    ...(open ? { open } : {}),
    ...(close ? { close } : {}),
    ...(closed !== undefined ? { closed } : {}),
  };
}

function mapOpeningHoursInterval(value: unknown): OpeningHoursInterval | null {
  if (!isRecord(value)) return null;
  const open = stringValue(value.open, 8);
  const close = stringValue(value.close, 8);
  if (!open || !close || (value.endsNextDay !== undefined && typeof value.endsNextDay !== "boolean")) return null;
  const endsNextDay = booleanValue(value.endsNextDay);
  return { open, close, ...(endsNextDay !== undefined ? { endsNextDay } : {}) };
}

function mapOpeningHoursOverride(value: unknown): OpeningHoursOverride | null {
  if (!isRecord(value) || typeof value.date !== "string" || typeof value.closed !== "boolean" || !Array.isArray(value.intervals)) return null;
  if (value.endDate !== undefined && typeof value.endDate !== "string") return null;
  const intervals = value.intervals.map(mapOpeningHoursInterval);
  if (intervals.some((interval) => interval === null)) return null;
  return { date: value.date, ...(typeof value.endDate === "string" ? { endDate: value.endDate } : {}), closed: value.closed, intervals: intervals as OpeningHoursInterval[] };
}

function mapPartnerProfile(value: unknown): Restaurant["partnerProfile"] | undefined {
  if (!isRecord(value)) return undefined;
  const rawHours = isRecord(value.openingHours) ? value.openingHours : isRecord(value.deliveryHours) ? value.deliveryHours : undefined;
  const rawRegular = isRecord(value.regularHours) ? value.regularHours : rawHours && isRecord(rawHours.regular) ? rawHours.regular : undefined;
  const rawOverrides = Array.isArray(value.hourOverrides) ? value.hourOverrides : rawHours && Array.isArray(rawHours.overrides) ? rawHours.overrides : [];
  // Never turn an unreadable override into an apparently ordinary week. Check
  // both supported locations even when the top-level field takes precedence.
  const overrideSources = [value.hourOverrides, rawHours?.overrides].filter((source) => source !== undefined);
  const regularSources = [value.regularHours, rawHours?.regular].filter((source) => source !== undefined);
  let hasInvalidOpeningHours = regularSources.some((source) => !isRecord(source))
    || overrideSources.some((source) => !Array.isArray(source) || source.some((entry) => !isPublishedOverride(mapOpeningHoursOverride(entry))));
  const openingHours = Object.entries(rawHours || {})
    .map(([day, rawDay]) => {
      if (!isRecord(rawDay)) return null;
      const direct = mapOpeningHourSlot(rawDay);
      const morning = mapOpeningHourSlot(rawDay.morning);
      const afternoon = mapOpeningHourSlot(rawDay.afternoon);
      const evening = mapOpeningHourSlot(rawDay.evening);
      if (!direct && !morning && !afternoon && !evening) return null;
      return [day, {
        ...(direct || {}),
        ...(morning ? { morning } : {}),
        ...(afternoon ? { afternoon } : {}),
        ...(evening ? { evening } : {}),
      }] as const;
    })
    .filter((entry): entry is readonly [string, OpeningHoursDay] => entry !== null);
  const regularHours = Object.entries(rawRegular || {}).map(([day, rawIntervals]) => {
    if (!Array.isArray(rawIntervals)) {
      hasInvalidOpeningHours = true;
      return null;
    }
    const mapped = rawIntervals.map(mapOpeningHoursInterval);
    if (mapped.some((interval) => !isPublishedInterval(interval))) hasInvalidOpeningHours = true;
    const intervals = mapped.filter((interval): interval is OpeningHoursInterval => interval !== null);
    return [day, intervals] as const;
  }).filter((entry): entry is readonly [string, OpeningHoursInterval[]] => entry !== null);
  const hourOverrides = rawOverrides.map(mapOpeningHoursOverride).filter((entry): entry is OpeningHoursOverride => entry !== null);
  const timeZone = stringValue(value.timeZone, 80) ?? stringValue(rawHours?.timeZone, 80);
  if (!openingHours.length && !regularHours.length && !hourOverrides.length && !timeZone && !hasInvalidOpeningHours) return undefined;
  return {
    ...(openingHours.length ? { openingHours: Object.fromEntries(openingHours) } : {}),
    ...(timeZone ? { timeZone } : {}),
    ...(regularHours.length ? { regularHours: Object.fromEntries(regularHours) } : {}),
    ...(hourOverrides.length ? { hourOverrides } : {}),
    ...(hasInvalidOpeningHours ? { hasInvalidOpeningHours: true } : {}),
  };
}

function mapModifierOption(
  value: unknown,
  fallback?: { id: string; price: number }
): MenuModifierOption | null {
  // Formato antiguo del panel: la opción llega como texto y hereda el precio del grupo.
  if (typeof value === "string") {
    const name = stringValue(value, 160);
    return name && fallback ? { id: fallback.id, name, price: fallback.price } : null;
  }
  if (!isRecord(value)) return null;
  // Una opción pausada en el panel no se ofrece al cliente.
  if (booleanValue(value.available) === false) return null;
  const id = stringValue(value.id, 80) ?? fallback?.id;
  const name = stringValue(value.name, 160);
  const price = numberValue(value.price) ?? fallback?.price;
  if (!id || !name || price === undefined || price < 0) return null;
  const image = stringValue(value.image, 2_000) ?? stringValue(value.imageUrl, 2_000) ?? stringValue(value.photoUrl, 2_000);
  return {
    id,
    name,
    price,
    ...(image ? { image } : {}),
    ...(stringValue(value.description, 1_000)
      ? { description: stringValue(value.description, 1_000) }
      : {}),
  };
}

function mapModifierGroup(value: unknown): MenuModifierGroup | null {
  if (!isRecord(value)) return null;
  const id = stringValue(value.id, 80);
  const name = stringValue(value.name, 160);
  if (!id || !name) return null;
  const groupPrice = numberValue(value.price);
  const fallbackPrice = groupPrice !== undefined && groupPrice >= 0 ? groupPrice : 0;
  // `optionItems` (opciones con precio propio) tiene prioridad sobre `options`.
  const optionRows =
    Array.isArray(value.optionItems) && value.optionItems.length
      ? value.optionItems
      : Array.isArray(value.options)
        ? value.options
        : [];
  const options = optionRows
    .map((row, index) =>
      mapModifierOption(row, { id: `${id}-opt-${index + 1}`, price: fallbackPrice })
    )
    .filter((option): option is MenuModifierOption => option !== null);
  const suppliedMinimum = numberValue(value.minSelections);
  const defaultMinimum = booleanValue(value.required) ? 1 : 0;
  const minSelections = Math.max(
    Number.isInteger(suppliedMinimum) && suppliedMinimum! >= 0
      ? suppliedMinimum!
      : defaultMinimum,
    defaultMinimum
  );
  const suppliedMaximum = numberValue(value.maxSelections);
  const maxSelections =
    Number.isInteger(suppliedMaximum) && suppliedMaximum! >= 0
      ? suppliedMaximum!
      : Math.max(1, options.length, minSelections);
  if (!options.length && minSelections === 0) return null;
  return {
    id,
    name,
    ...(stringValue(value.description, 1_000)
      ? { description: stringValue(value.description, 1_000) }
      : {}),
    minSelections,
    ...(booleanValue(value.required) !== undefined ? { required: booleanValue(value.required) } : {}),
    maxSelections,
    options,
  };
}

function mapMenuItem(value: unknown, displayOnly = false): MenuItem | null {
  if (!isRecord(value)) return null;
  // En "Próximamente" la carta se muestra completa (precios y fotos) pero
  // ningún plato es seleccionable: se conserva el plato marcado como no
  // disponible/no seleccionable en vez de descartarlo o vaciar la carta.
  if (!displayOnly && booleanValue(value.available) === false) return null;
  const id = stringValue(value.id, 80);
  const name = stringValue(value.name, 160);
  const price = numberValue(value.price);
  if (!id || !name || price === undefined || price < 0) return null;
  const modifierRows = Array.isArray(value.modifierGroups)
    ? value.modifierGroups
    : Array.isArray(value.modifiers)
      ? value.modifiers
      : Array.isArray(value.optionGroups)
        ? value.optionGroups
        : [];
  const modifierGroups = modifierRows
    .map(mapModifierGroup)
    .filter((group): group is MenuModifierGroup => group !== null);
  // Retain contractual required groups, but never turn an API-vetoed or
  // unsatisfiable product into an orderable one by deleting paused options.
  if (!displayOnly && (value.orderable === false || modifierGroups.some(group => group.options.length < (group.minSelections ?? 0) || (group.maxSelections ?? group.options.length) < (group.minSelections ?? 0)))) return null;
  const category = stringValue(value.category, 160);
  const image =
    stringValue(value.image, 2_000) ??
    stringValue(value.imageUrl, 2_000) ??
    stringValue(value.photoUrl, 2_000);
  const allergens = normalizeMenuAllergens(value.allergens);
  return {
    id,
    name,
    description: stringValue(value.description, 1_000) ?? "",
    price,
    ...(booleanValue(value.requestOnly) ? { requestOnly: true } : {}),
    ...(category ? { category } : {}),
    ...(image ? { image } : {}),
    allergens,
    ...(booleanValue(value.vegetarian) !== undefined
      ? { vegetarian: booleanValue(value.vegetarian) }
      : {}),
    ...(booleanValue(value.popular) !== undefined
      ? { popular: booleanValue(value.popular) }
      : {}),
    ...(modifierGroups.length ? { modifierGroups } : {}),
    ...(displayOnly ? { available: false, orderable: false } : {}),
  };
}

/**
 * Maps only API-provided display values. No cover image, cuisine, ETA, price,
 * or rating fallback is fabricated when a record has not supplied one.
 */
export function mapPublicCatalogueRestaurant(
  value: unknown
): Restaurant | null {
  if (!isRecord(value)) return null;
  const id = stringValue(value.id ?? value._id, 80);
  const name = stringValue(value.name, 160);
  if (!id || !name) return null;

  // Catalogue metadata is not a quote. Do not manufacture a delivery fee.
  const fee = numberValue(value.fee) ?? (numberValue(value.deliveryFeeCents) !== undefined ? numberValue(value.deliveryFeeCents)! / 100 : undefined);
  const menuRows = Array.isArray(value.menu) ? value.menu : [];
  const availabilityStatus = enumValue(
    value.availabilityStatus,
    catalogAvailabilityStatuses
  ) as CatalogAvailabilityStatus | undefined;
  const displayOnlyMenu = availabilityStatus === "coming_soon";
  const menu = menuRows
    .map(row => mapMenuItem(row, displayOnlyMenu))
    .filter((item): item is MenuItem => item !== null);
  const onboardingStatus = enumValue(
    value.onboardingStatus,
    catalogOnboardingStatuses
  ) as CatalogOnboardingStatus | undefined;
  const slug = stringValue(value.slug, 160);
  const cashPaymentsEnabled =
    booleanValue(value.cashPaymentsEnabled) ??
    (slug === "rooster-kebab-xativa" ? true : undefined);
  const partnerProfile = mapPartnerProfile(value.partnerProfile);
  const logoUrl = stringValue(value.logoUrl ?? value.logo, 2_000);
  const rawEtaMinutes = Array.isArray(value.etaMinutes) && value.etaMinutes.length >= 2
    ? [numberValue(value.etaMinutes[0]), numberValue(value.etaMinutes[1])] as const
    : null;
  const etaMin = rawEtaMinutes?.[0];
  const etaMax = rawEtaMinutes?.[1];
  const etaMinutes: [number, number] | null = etaMin !== undefined && etaMax !== undefined
    && etaMin >= 1 && etaMax >= etaMin && etaMax <= 300
    ? [etaMin, etaMax]
    : null;
  const minimumOrderCents = numberValue(value.minimumOrderCents);

  return {
    id,
    name,
    // "Próximamente": carta completa visible con precios, platos no seleccionables.
    menu: displayOnlyMenu ? menu.map(item => ({ ...item, available: false, orderable: false })) : menu,
    ...(Array.isArray(value.paymentMethods) ? { paymentMethods: value.paymentMethods.filter((method): method is string => typeof method === "string" && ["stripe", "bizum", "cash"].includes(method)) } : {}),
    ...(Array.isArray(value.allowedPaymentMethods) ? { allowedPaymentMethods: value.allowedPaymentMethods.filter((method): method is string => typeof method === "string" && ["stripe", "bizum", "cash"].includes(method)) } : {}),
    ...(booleanValue(value.bizumOnly) !== undefined ? { bizumOnly: booleanValue(value.bizumOnly) } : {}),
    cashCardGuaranteeRequired: booleanValue(value.cashCardGuaranteeRequired) ?? true,
    ...(value.fulfillmentModel === "partner_managed" || value.fulfillmentModel === "rider_purchase" ? { fulfillmentModel: value.fulfillmentModel } : {}),
    ...(slug ? { slug } : {}),
    ...(stringValue(value.localityCode, 5) ? { localityCode: stringValue(value.localityCode, 5) } : {}),
    ...(stringValue(value.provinceCode, 2) ? { provinceCode: stringValue(value.provinceCode, 2) } : {}),
    ...(stringValue(value.province, 160) ? { province: stringValue(value.province, 160) } : {}),
    ...(stringValue(value.postalCode, 12) ? { postalCode: stringValue(value.postalCode, 12) } : {}),
    ...(stringValue(value.locality, 160) ? { locality: stringValue(value.locality, 160) } : {}),
    // The public API already applies the partner commission in
    // customerCatalogPolicy. Mark these prices as final so buildOrderQuote
    // does not apply the commission a second time.
    priceIncludesCommission: true,
    commissionRateBps: 0,
    ...(Object.prototype.hasOwnProperty.call(value, "listingType")
      ? { listingType: typeof value.listingType === "string" ? value.listingType : null }
      : {}),
    ...(value.fulfillmentMode === "partner_delivery" || value.fulfillmentMode === "assisted_purchase"
      ? { fulfillmentMode: value.fulfillmentMode }
      : value.listingType === "local_directory"
        ? { fulfillmentMode: "assisted_purchase" as const }
        : {}),
    ...(booleanValue(value.goldFounder) !== undefined
      ? { goldFounder: booleanValue(value.goldFounder) }
      : {}),
    ...(stringValue(value.cuisine, 160)
      ? { cuisine: stringValue(value.cuisine, 160) }
      : {}),
    ...(stringValue(value.category, 120)
      ? { category: stringValue(value.category, 120) }
      : {}),
    ...(stringValue(value.tagline, 500)
      ? { tagline: stringValue(value.tagline, 500) }
      : {}),
    ...(stringValue(value.eta, 80) ? { eta: stringValue(value.eta, 80) } : {}),
    ...(etaMinutes ? { etaMinutes } : {}),
    ...(fee !== undefined && fee >= 0 ? { fee } : {}),
    ...(minimumOrderCents !== undefined && Number.isInteger(minimumOrderCents) && minimumOrderCents >= 0
      ? { minimumOrderCents }
      : {}),
    ...(numberValue(value.rating) !== undefined &&
    numberValue(value.rating)! >= 0
      ? { rating: numberValue(value.rating) }
      : {}),
    ...(Number.isInteger(numberValue(value.reviews)) &&
    numberValue(value.reviews)! >= 0
      ? { reviews: numberValue(value.reviews) }
      : {}),
    ...(booleanValue(value.promoted) !== undefined
      ? { promoted: booleanValue(value.promoted) }
      : {}),
    ...(stringValue(value.image, 2_000)
      ? { image: stringValue(value.image, 2_000) }
      : {}),
    ...(logoUrl ? { logoUrl } : {}),
    ...(stringValue(value.accent, 32)
      ? { accent: stringValue(value.accent, 32) }
      : {}),
    ...(partnerProfile ? { partnerProfile } : {}),
    ...(availabilityStatus ? { availabilityStatus } : {}),
    ...(stringValue(value.upcomingMessage, 200) ? { upcomingMessage: stringValue(value.upcomingMessage, 200) } : {}),
    ...(booleanValue(value.isActive) !== undefined
      ? { isActive: booleanValue(value.isActive) }
      : {}),
    ...(onboardingStatus ? { onboardingStatus } : {}),
    ...(booleanValue(value.isOpen) !== undefined ? { isOpen: booleanValue(value.isOpen) } : {}),
    ...(booleanValue(value.withinHours) !== undefined ? { withinHours: booleanValue(value.withinHours) } : {}),
    ...(booleanValue(value.canOrder) !== undefined ? { canOrder: booleanValue(value.canOrder) } : {}),
    ...(stringValue(value.reason, 500) ? { reason: stringValue(value.reason, 500) } : {}),
    // Preserve the current API fields during the rollout; canOrder takes
    // precedence in the shared policy as soon as the canonical API emits it.
    ...(booleanValue(value.orderable) !== undefined ? { orderable: booleanValue(value.orderable) } : {}),
    ...(stringValue(value.availabilityLabel, 500) ? { availabilityLabel: stringValue(value.availabilityLabel, 500) } : {}),
    ...(booleanValue(value.goldenFounder) !== undefined ? { goldenFounder: booleanValue(value.goldenFounder) } : {}),
    ...(stringValue(value.goldenFounderLabel, 120) ? { goldenFounderLabel: stringValue(value.goldenFounderLabel, 120) } : {}),
    ...(booleanValue(value.freeDeliveryEligible) !== undefined ? { freeDeliveryEligible: booleanValue(value.freeDeliveryEligible) } : {}),
    ...(Number.isInteger(numberValue(value.freeDeliveryOrdersRemaining)) && numberValue(value.freeDeliveryOrdersRemaining)! >= 0 ? { freeDeliveryOrdersRemaining: numberValue(value.freeDeliveryOrdersRemaining) } : {}),
    // Cash is an explicit partner capability from the API. Preserve it so
    // Cliente can offer cash only for partners authorised by PIKI.
    ...(cashPaymentsEnabled !== undefined ? { cashPaymentsEnabled } : {}),
  };
}

/** Accepts the documented { restaurants: [...] } envelope and a direct array. */
export function mapPublicCataloguePayload(
  payload: unknown
): Restaurant[] | null {
  const rows = Array.isArray(payload)
    ? payload
    : isRecord(payload) && Array.isArray(payload.restaurants)
      ? payload.restaurants
      : isRecord(payload) &&
          isRecord(payload.data) &&
          Array.isArray(payload.data.restaurants)
        ? payload.data.restaurants
        : null;
  if (!rows) return null;
  return rows
    .filter((row): row is UnknownRecord => isRecord(row) && !isHiddenFromCustomerCatalogue(row) && isListableCustomerPartner(row))
    .map(mapPublicCatalogueRestaurant)
    .filter((restaurant): restaurant is Restaurant => restaurant !== null && isListableCustomerPartner(restaurant));
}

export async function fetchPublicCatalogue(): Promise<Restaurant[] | null> {
  if (CACHE_TTL_MS > 0 && cachedCatalogue && cachedCatalogue.expiresAt > Date.now()) {
    return cachedCatalogue.restaurants;
  }

  const endpoint =
    process.env.PIKI_PUBLIC_CATALOG_URL?.trim() || DEFAULT_PUBLIC_CATALOG_URL;
  try {
    const response = await fetch(endpoint, {
      headers: { Accept: "application/json", "Cache-Control": "no-cache" },
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) return null;
    const mapped = mapPublicCataloguePayload(await response.json());
    if (mapped === null) return null;
    const published = await withPublishedHours(mapped, endpoint);
    if (CACHE_TTL_MS > 0) {
      cachedCatalogue = {
        restaurants: published,
        expiresAt: Date.now() + CACHE_TTL_MS,
      };
    }
    return published;
  } catch {
    return null;
  }
}

/**
 * Un catálogo configurado puede seguir publicando la versión anterior del
 * payload, sin `partnerProfile`. Sin ese perfil el cliente no puede validar la
 * zona horaria y muestra "Horario no publicado" aunque la agenda exista, así
 * que completamos los horarios desde el catálogo público canónico.
 */
async function withPublishedHours(
  catalogue: Restaurant[],
  endpoint: string,
): Promise<Restaurant[]> {
  if (catalogue.length === 0 || catalogue.some((restaurant) => restaurant.partnerProfile)) {
    return catalogue;
  }
  if (endpoint === DEFAULT_PUBLIC_CATALOG_URL) return catalogue;
  try {
    const response = await fetch(DEFAULT_PUBLIC_CATALOG_URL, {
      headers: { Accept: "application/json", "Cache-Control": "no-cache" },
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) return catalogue;
    const canonical = mapPublicCataloguePayload(await response.json());
    if (canonical === null) return catalogue;
    const hoursBySlug = new Map(
      canonical
        .filter((restaurant) => restaurant.partnerProfile)
        .map((restaurant) => [restaurant.slug ?? restaurant.id, restaurant.partnerProfile]),
    );
    return catalogue.map((restaurant) => {
      if (restaurant.partnerProfile) return restaurant;
      const partnerProfile = hoursBySlug.get(restaurant.slug ?? restaurant.id);
      return partnerProfile ? { ...restaurant, partnerProfile } : restaurant;
    });
  } catch {
    return catalogue;
  }
}

/** The destination locality must not hide partners located in another town. */
export async function fetchPublicCatalogueForDelivery(
  deliveryLocation: { latitude: number; longitude: number },
): Promise<Restaurant[] | null> {
  const baseUrl = (process.env.PIKI_API_URL?.trim() || "https://api.pikidelivery.com").replace(/\/$/, "");
  const url = new URL(`${baseUrl}/api/v1/coverage`);
  url.searchParams.set("latitude", String(deliveryLocation.latitude));
  url.searchParams.set("longitude", String(deliveryLocation.longitude));
  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json", "Cache-Control": "no-cache" },
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) return null;
    const payload = await response.json() as unknown;
    if (!isRecord(payload) || payload.covered !== true) return [];
    return mapPublicCataloguePayload(payload);
  } catch {
    return null;
  }
}

/** Test-only cache reset; it is deliberately not exported from application routes. */
export function clearPublicCatalogueCacheForTests() {
  cachedCatalogue = null;
}
