import type { Restaurant } from "../server/catalog";

export type CatalogueFilter = {
  category?: string;
  query?: string;
  postalCode?: string;
  locality?: string;
  deliveryLocation?: { latitude: number; longitude: number };
};

export function normalizeCatalogueText(value?: string): string {
  return (value ?? "").trim().toLocaleLowerCase("es-ES")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

/** Browsing locality is not a delivery zone or evidence of rider coverage. */
export function publishedCatalogueLocalities(catalogue: readonly Restaurant[]): string[] {
  const localities = new Map<string, string>();
  for (const restaurant of catalogue) {
    const label = restaurant.locality?.trim();
    if (label) localities.set(normalizeCatalogueText(label), label);
  }
  return Array.from(localities.values()).sort((a, b) => a.localeCompare(b, "es-ES"));
}

/** Locality and postal code, when both supplied, must not silently override each other. */
export function filterCatalogue<T extends Restaurant>(catalogue: readonly T[], input: CatalogueFilter): T[] {
  const query = normalizeCatalogueText(input.query);
  const locality = normalizeCatalogueText(input.locality);
  return catalogue.filter((restaurant) => (
    (!input.category || restaurant.category === input.category) &&
    (!query || normalizeCatalogueText(`${restaurant.name} ${restaurant.cuisine ?? ""} ${restaurant.category ?? ""} ${restaurant.tagline ?? ""}`).includes(query)) &&
    (!input.postalCode || restaurant.postalCode === input.postalCode) &&
    (!locality || normalizeCatalogueText(restaurant.locality) === locality)
  ));
}

/** Draft address fields never enter a catalogue query. An explicit browse selection is separate. */
export function catalogueBrowseFilter(address: string, browseLocality: string | null, structured?: { name: string } | null): CatalogueFilter {
  if (browseLocality !== null) return { locality: browseLocality };
  if (structured?.name) return { locality: structured.name };
  const postalCode = address.match(/\b\d{5}\b/)?.[0];
  const locality = address.replace(/\b\d{5}\b/g, "").split(",").at(-1)?.trim().replace(/\s*·.*$/, "");
  // A geocoder label may end in province/country; when present, CP is safer than guessing a municipality.
  if (["espana", "spain"].includes(normalizeCatalogueText(locality))) return postalCode ? { postalCode } : {};
  return postalCode ? { postalCode } : { locality: locality && locality.length >= 2 ? locality : undefined };
}

export function catalogueFounderPriority(restaurant: Restaurant): number {
  // The canonical flag, never a guessed name/slug, grants founder placement.
  return restaurant.goldenFounder === true || restaurant.goldFounder === true ? 0 : 1;
}
