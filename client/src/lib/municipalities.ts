import type { Restaurant } from "../../../server/catalog";
import { normalizeCatalogueText } from "../../../shared/catalogGeography";

export type Municipality = { code?: string; name: string; province?: string; population?: number; aliases?: string[] };
const normalize = (value?: string) => normalizeCatalogueText(value).replace(/[’']/g, "'").replace(/\s+/g, " ");
const compact = (value?: string) => normalize(value).replace(/[\s,.-]/g, "");
export const sameProvince = (a?: string, b?: string) => Boolean(a && b && a.split("/").some(left => b.split("/").some(right => compact(left) === compact(right))));
export const municipalityKey = (place: Municipality) => place.code || `published:${normalize(place.name)}:${normalize(place.province)}`;
export function searchMunicipalities(items: readonly Municipality[], query: string, limit = 50): Municipality[] {
  const q = normalize(query);
  const tokens = q.split(" ").filter(Boolean);
  const score = (p: Municipality) => p.code === q || [p.name, ...(p.aliases || [])].some(n => normalize(n) === q) ? 0
    : (p.code && tokens.includes(p.code)) || [p.name, ...(p.aliases || [])].some(n => normalize(n).split(" ").every(token => tokens.includes(token))) ? 1
    : [p.name, ...(p.aliases || [])].some(n => normalize(n).startsWith(q)) ? 2 : 3;
  return items.filter(p => {
    const fields = [p.code, p.name, p.province, ...(p.aliases || [])];
    const text = normalize(fields.filter(Boolean).join(" "));
    return tokens.every(token => text.includes(token)) || (Boolean(q) && fields.some(n => compact(n).includes(compact(query))));
  })
    .sort((a, b) => score(a) - score(b) || a.name.localeCompare(b.name, "es") || municipalityKey(a).localeCompare(municipalityKey(b)))
    .slice(0, limit);
}
export function municipalityComboboxOptions(apiItems: readonly Municipality[], published: readonly Municipality[], query: string, responseQuery: string): Municipality[] {
  // The provider may match aliases not echoed in its valid response. Trust the
  // matching response; only filter it while the input outruns the debounce.
  const matches = normalize(query) === normalize(responseQuery) ? apiItems : searchMunicipalities(apiItems, query);
  const merged = mergeMunicipalities(matches, searchMunicipalities(published, query));
  const exact = (p: Municipality) => p.code === normalize(query) || [p.name, ...(p.aliases || [])].some(name => normalize(name) === normalize(query)) ? 0 : 1;
  return merged.sort((a, b) => exact(a) - exact(b)).slice(0, 50);
}
export function resolveMunicipality(items: readonly Municipality[], value: string, province?: string): Municipality | null {
  const q = normalize(value);
  const candidates = items.filter(p => (p.code === value || [p.name, ...(p.aliases || [])].some(n => normalize(n) === q || compact(n) === compact(value))) &&
    (!province || p.code?.slice(0, 2) === province || sameProvince(p.province, province)));
  // Never silently choose one of multiple namesakes or a province-only match.
  return candidates.length === 1 ? candidates[0] : null;
}
let official: Promise<Municipality[]> | undefined;
export function loadOfficialMunicipalities(): Promise<Municipality[]> {
  official ??= import("./data/spain-localities.json").then(data => data.default.municipalities);
  return official;
}
export function mergeMunicipalities(officialItems: readonly Municipality[], published: readonly Municipality[]): Municipality[] {
  const result = new Map(officialItems.map(p => [municipalityKey(p), p]));
  for (const p of published) {
    const known = resolveMunicipality(officialItems, p.code || p.name, p.province);
    const value = known || p;
    if (!result.has(municipalityKey(value))) result.set(municipalityKey(value), value);
  }
  return Array.from(result.values());
}
export function restaurantMunicipality(restaurant: Restaurant): Municipality | null {
  return restaurant.locality ? { name: restaurant.locality, code: restaurant.localityCode, province: restaurant.province } : null;
}
export function belongsToMunicipality(restaurant: Restaurant, place: Municipality, officialItems: readonly Municipality[] = []): boolean {
  if (place.code && restaurant.localityCode) return place.code === restaurant.localityCode;
  if (place.code && officialItems.length) {
    const canonical = resolveMunicipality(officialItems, restaurant.locality || "", restaurant.provinceCode || restaurant.postalCode?.slice(0, 2) || restaurant.province);
    if (canonical) return canonical.code === place.code;
  }
  const names = [place.name, ...(place.aliases || [])].map(normalize);
  if (!names.includes(normalize(restaurant.locality))) return false;
  if (!place.code && !place.province) return true;
  const provinceCode = restaurant.provinceCode || restaurant.localityCode?.slice(0, 2) || restaurant.postalCode?.slice(0, 2);
  if (place.code && provinceCode) return place.code.slice(0, 2) === provinceCode;
  // Sin código INE ni provincia en la fila pública, el CP de 5 dígitos sí
  // confirma la provincia (p. ej. 46650 → 46, Valencia) para un nombre de
  // localidad único. Esto no relaja los homónimos: si el CP apunta a otra
  // provincia, la comparación anterior ya ha devuelto false.
  if (place.code && /^\d{5}$/.test(restaurant.postalCode || "") && place.code.slice(0, 2) === (restaurant.postalCode || "").slice(0, 2)) {
    const sameName = officialItems.filter(item => [item.name, ...(item.aliases || [])].some(name => normalize(name) === normalize(restaurant.locality)));
    const uniqueInProvince = sameName.filter(item => item.code?.slice(0, 2) === (restaurant.postalCode || "").slice(0, 2));
    if (uniqueInProvince.length === 1) return uniqueInProvince[0].code === place.code;
  }
  if (place.province && restaurant.province) return sameProvince(place.province, restaurant.province);
  // Unknown province: do not associate an ambiguous legacy label with a coded municipality.
  return false;
}
export type LocationSuggestion = {
  label: string; latitude: number; longitude: number; type?: string;
  address?: { municipality?: string; city?: string; town?: string; village?: string; postcode?: string; province?: string; state_district?: string; [key: string]: unknown };
  municipality?: string; locality?: string; localityCode?: string; province?: string; provinceCode?: string; country_code?: unknown; countrycode?: unknown;
};
export function structuredMunicipality(result: LocationSuggestion): Municipality | null {
  const a = result.address;
  const name = result.municipality || result.locality || a?.municipality || a?.city || a?.town || a?.village;
  return name ? { name, code: result.localityCode, province: result.province || a?.province || a?.state_district } : null;
}
export function usableDeliverySuggestion(result: LocationSuggestion): boolean {
  return Number.isFinite(result.latitude) && Math.abs(result.latitude) <= 90 && Number.isFinite(result.longitude) && Math.abs(result.longitude) <= 180 &&
    !["city", "town", "village", "municipality", "administrative", "county", "state", "country"].includes(result.type || "");
}
export function expansionLocality(params: URLSearchParams): { value: string; province?: string } | null {
  const value = (params.get("localityCode") || params.get("municipality") || params.get("locality") || "").trim().slice(0, 120);
  return value ? { value, province: params.get("provinceCode") || params.get("province") || undefined } : null;
}

export async function queryMunicipalities(apiUrl: string, query: string, signal?: AbortSignal): Promise<Municipality[]> {
  try {
    const response = await fetch(`${apiUrl}/api/v1/catalog/localities?q=${encodeURIComponent(query.slice(0, 120))}&limit=50`, { signal, cache: "no-store" });
    if (!response.ok) throw new Error("Catálogo municipal no disponible");
    const payload = await response.json();
    if (!payload || !Array.isArray(payload.items) || payload.items.some((p: Municipality) => !p || !/^\d{5}$/.test(p.code || "") || typeof p.name !== "string" || typeof p.province !== "string" || (p.aliases !== undefined && (!Array.isArray(p.aliases) || p.aliases.some(alias => typeof alias !== "string"))))) throw new Error("Catálogo municipal inválido");
    return payload.items;
  } catch (error) {
    if (signal?.aborted) throw error;
    return searchMunicipalities(await loadOfficialMunicipalities(), query);
  }
}
