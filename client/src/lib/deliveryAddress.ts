import { normalizeCatalogueText } from "../../../shared/catalogGeography";
import { resolveMunicipality, sameProvince, structuredMunicipality, type LocationSuggestion, type Municipality } from "./municipalities";

export type DeliveryPoint = { latitude: number; longitude: number };
export type AddressGeography = { municipality: Municipality; postalCode: string };
export type AddressCandidate = AddressGeography & { point: DeliveryPoint; precision: "building" | "street" | "area"; description: string; searchQuery?: string };
export type AddressConfirmation = AddressGeography & { point: DeliveryPoint; label: string; portal: string; locality: string };

// Syntax/province range only; this does not prove the CP exists or is served.
export function isValidSpanishPostalCode(value: unknown): value is string {
  return typeof value === "string" && /^(?:0[1-9]|[1-4]\d|5[0-2])\d{3}$/.test(value.trim());
}
export function isValidAddressLocality(value: string): boolean {
  const clean = value.trim();
  return clean.length >= 2 && !/[,·]/.test(clean) && /[A-Za-zÀ-ÖØ-öø-ÿ]/.test(clean);
}
/** A house number must be part of the street, never inferred from the separate portal field. */
export function addressHasStreetNumber(street: string): boolean {
  const match = street.trim().match(/^(.*?)(?:\s+|,\s*)(\d{1,4}[a-z]?)$/i);
  return Boolean(match && match[1].trim().length >= 3 && /[A-Za-zÀ-ÖØ-öø-ÿ]/.test(match[1]));
}
/** Without a number, require an explicit road/area type, not only an ambiguous town or neighbourhood. */
export function isSpecificUnnumberedStreet(street: string): boolean {
  return /^(?:c\.|calle|carrer|c\/|avenida|avda\.?|avinguda|plaza|plaça|paseo|passeig|camino|camí|carretera|ctra\.?|polígono|poligono|urbanización|urbanizacion|partida|vía|via|travesía|travesia|callejón|callejon|diseminado)\s*[^\s].*/i.test(street.trim());
}

export function canSearchDeliveryAddress(open: boolean, query: string, locality: string, postalCode: string): boolean {
  // Las sugerencias deben aparecer aunque el cliente aún no haya rellenado
  // localidad o código postal; esos campos se validan al confirmar el punto.
  return open && query.trim().length >= 3;
}
export function isValidDeliveryPoint(point: DeliveryPoint): boolean {
  return Number.isFinite(point.latitude) && Math.abs(point.latitude) <= 90 && Number.isFinite(point.longitude) && Math.abs(point.longitude) <= 180 && !(point.latitude === 0 && point.longitude === 0);
}

/** Structured geography is a provider hint, not proof of the pin's exact street, postcode or coverage. */
export function verifiedAddressGeography(result: LocationSuggestion, municipalities: readonly Municipality[]): AddressGeography | null {
  if (!result || typeof result !== "object") return null;
  const postalCode = result.address?.postcode;
  if (!isValidSpanishPostalCode(postalCode)) return null;
  const cp = postalCode.trim();
  // Reject explicit country contradictions before accepting structured address data.
  for (const country of [result.address?.country_code, result.address?.countrycode, result.country_code, result.countrycode]) {
    if (country !== undefined && (typeof country !== "string" || country.trim().toLowerCase() !== "es")) return null;
  }
  const place = structuredMunicipality(result);
  if (!place || typeof place.name !== "string" || !place.name.trim()) return null;
  const municipality = resolveMunicipality(municipalities, place.name, cp.slice(0, 2));
  if (!municipality?.code || municipality.code.slice(0, 2) !== cp.slice(0, 2)) return null;
  if (result.localityCode && result.localityCode !== municipality.code) return null;
  if (result.provinceCode && result.provinceCode !== cp.slice(0, 2)) return null;
  const province = result.province || result.address?.province;
  if (province && (typeof province !== "string" || !sameProvince(province, municipality.province))) return null;
  return { municipality, postalCode: cp };
}

const stopWords = new Set(["de", "del", "la", "las", "el", "los", "les", "els", "d", "l", "y", "i"]);
const streetKinds: Record<string, string> = { c: "calle", ctra: "carretera", calle: "calle", carrer: "calle", av: "avenida", avda: "avenida", avenida: "avenida", avinguda: "avenida", pl: "plaza", plaza: "plaza", placa: "plaza", pza: "plaza", pg: "paseo", paseo: "paseo", passeig: "paseo", cami: "camino", camino: "camino" };
function tokens(value: string): string[] {
  return normalizeCatalogueText(value).replace(/[’']/g, " ").replace(/[^a-z0-9]+/g, " ").trim().split(/\s+/).filter(t => t && !stopWords.has(t)).map(t => streetKinds[t] || t);
}
function oneEdit(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++edits > 1) return false;
    if (a.length >= b.length) i++;
    if (b.length >= a.length) j++;
  }
  return edits + Number(i < a.length || j < b.length) <= 1;
}
/** Conservative ordered comparison: no arbitrary substring matches or dropped significant words. */
export function sameStreet(query: string, street: string): boolean {
  const a = tokens(query), b = tokens(street);
  // Permit omission of the street-type prefix, not a contradictory explicit type.
  const kinds = new Set(Object.values(streetKinds));
  if (kinds.has(a[0]) && !kinds.has(b[0])) a.shift();
  if (kinds.has(b[0]) && !kinds.has(a[0])) b.shift();
  if (!a.length || a.length !== b.length || a.every(t => kinds.has(t))) return false;
  const significantCount = a.filter(t => !kinds.has(t)).length;
  let fuzzy = 0;
  return a.every((token, index) => {
    if (token === b[index]) return true;
    if (significantCount < 2 || !oneEdit(token, b[index])) return false;
    return ++fuzzy <= 1;
  });
}

function queryStreetAndNumber(query: string): { street: string; number: string } {
  // Details in our saved-address format are not part of the search street.
  const first = query.split("·")[0].trim();
  // Discard trailing comma-delimited locality/CP, preserving a separate house number.
  const pieces = first.split(",").map(p => p.trim()).filter(Boolean);
  let street = pieces[0] || "";
  if (pieces[1] && /^\d{1,4}[a-z]?$/i.test(pieces[1])) street += ` ${pieces[1]}`;
  const number = street.match(/(?:\s|,)(\d{1,4}[a-z]?)\s*$/i)?.[1] || "";
  return { street: number ? street.slice(0, -number.length).trim() : street, number: number.toLowerCase() };
}
/** A numeric portal is only a search hint when no street number was supplied. It need not be a house number. */
export function addressSearchQuery(street: string, portal: string): string {
  const clean = street.trim();
  const hint = portal.trim();
  return !queryStreetAndNumber(clean).number && /^\d{1,4}[a-z]?$/i.test(hint) ? `${clean} ${hint}` : clean;
}
function textField(value: unknown): string { return typeof value === "string" ? value.trim() : ""; }
function matchesInputGeography(geography: AddressGeography, municipalities: readonly Municipality[], locality: string, postalCode: string): boolean {
  if (!isValidSpanishPostalCode(postalCode) || postalCode.trim() !== geography.postalCode) return false;
  const expected = resolveMunicipality(municipalities, locality.trim(), postalCode.trim().slice(0, 2));
  return Boolean(expected?.code && expected.code === geography.municipality.code);
}

/** A search result is only a map candidate, never consent to save its point. */
export function confirmAddressSuggestion(result: LocationSuggestion, municipalities: readonly Municipality[], locality: string, postalCode: string, query: string): AddressCandidate | null {
  if (!result || !isValidDeliveryPoint(result)) return null;
  const geography = verifiedAddressGeography(result, municipalities);
  if (!geography) return null;
  // La geografía devuelta por el proveedor completa los campos vacíos de la
  // UI. Solo se rechaza por CP cuando el cliente ya ha escrito uno.
  if (postalCode && (!isValidSpanishPostalCode(postalCode) || geography.postalCode !== postalCode.trim())) return null;
  const address = result.address || {};
  // A sub-locality is acceptable only when explicitly present in the result,
  // whose separate official municipality was already resolved above.
  const areaFields = [address.locality, address.suburb, address.neighbourhood, address.hamlet, address.village];
  const localTokens = tokens(locality).join(" ");
  const explicitArea = localTokens && areaFields.some(value => typeof value === "string" && tokens(value).join(" ") === localTokens);
  const namedMunicipality = postalCode ? resolveMunicipality(municipalities, locality.trim(), postalCode.trim().slice(0, 2)) : null;
  if (namedMunicipality?.code && namedMunicipality.code !== geography.municipality.code) return null;
  if (postalCode && locality && !matchesInputGeography(geography, municipalities, locality, postalCode) && !explicitArea) return null;
  const kind = textField(result.type).toLowerCase();
  // A place name is not necessarily the name of its street.
  const road = textField(address.road) || textField(address.street) || ((kind === "street" || kind === "road" || address.osm_key === "highway") ? textField(address.name) : "");
  const input = queryStreetAndNumber(query);
  const point = { latitude: result.latitude, longitude: result.longitude };
  if (road && sameStreet(input.street, road)) {
    const number = textField(address.house_number) || textField(address.housenumber);
    // A differently numbered building is not the requested address or a street segment.
    if (input.number && number && input.number !== number.toLowerCase()) return null;
    const precision = number ? "building" : "street";
    return { ...geography, point, precision, description: number ? `${road} ${number}` : road, searchQuery: query.trim() };
  }
  // A named locality/suburb may centre the map, but must never be treated as a street/building.
  if (!road && areaFields.some(value => typeof value === "string" && sameStreet(query.trim(), value))) {
    return { ...geography, point, precision: "area", description: query.trim(), searchQuery: query.trim() };
  }
  return null;
}

/** Reverse often echoes the requested coordinates while returning a nearby object. No distance or exact-street inference is possible. */
export function confirmReverseAddress(point: DeliveryPoint, result: LocationSuggestion, municipalities: readonly Municipality[]): AddressCandidate | null {
  if (!isValidDeliveryPoint(point)) return null;
  const geography = verifiedAddressGeography(result, municipalities);
  if (!geography) return null;
  return { point, ...geography, precision: "area", description: "Municipio y CP aproximados" };
}

/** Called only after the user explicitly confirms the currently displayed map point. */
export function confirmMapPoint(candidate: AddressCandidate | null, point: DeliveryPoint | null, label: string, locality: string, postalCode: string, _municipalities: readonly Municipality[], portal = ""): AddressConfirmation | null {
  if (!candidate || !point || !isValidDeliveryPoint(point) || point.latitude !== candidate.point.latitude || point.longitude !== candidate.point.longitude || label.trim().length < 3 || !isValidAddressLocality(locality) || !isValidSpanishPostalCode(postalCode)) return null;
  // Search candidates cannot be reused for a different street or numeric portal hint.
  if (candidate.searchQuery !== undefined && normalizeCatalogueText(candidate.searchQuery) !== normalizeCatalogueText(addressSearchQuery(label, portal))) return null;
  // The reverse result is an estimate, not an independent validation of the
  // customer's locality or CP. Keep their values, including a hamlet name.
  return { point, label: label.trim(), portal: portal.trim(), locality: locality.trim(), municipality: candidate.municipality, postalCode: postalCode.trim() };
}
export function addressConfirmationMatches(confirmation: AddressConfirmation | null, point: DeliveryPoint | null, label: string, locality: string, postalCode: string, portal = ""): boolean {
  return Boolean(confirmation && point && isValidDeliveryPoint(point) && point.latitude === confirmation.point.latitude && point.longitude === confirmation.point.longitude && label.trim() === confirmation.label && portal.trim() === confirmation.portal && locality.trim() === confirmation.locality && postalCode.trim() === confirmation.postalCode);
}

/** Complement fields are stored as a suffix; leave unknown legacy content intact. */
export function splitDeliveryAddress(value: string): { street: string; portal: string; floor: string; door: string } {
  let street = value.trim();
  const details = { portal: "", floor: "", door: "" };
  // Strip only clearly delimited complement fields, never e.g. 'Carrer Portal de Lleó'.
  const parts = street.split(/\s*·\s*|,\s*/);
  const kept: string[] = [];
  for (let index = 0; index < parts.length; index++) {
    const part = parts[index];
    const match = index > 0 ? part.trim().match(/^(portal|piso|planta|puerta|pta\.?|letra)\s*[:.#-]?\s*([^,·]+)$/i) : null;
    if (!match) { if (part.trim()) kept.push(part.trim()); continue; }
    const kind = match[1].toLowerCase();
    const key = kind === "portal" ? "portal" : kind === "piso" || kind === "planta" ? "floor" : "door";
    // Do not silently discard repeated or ambiguous legacy fields.
    if (details[key]) kept.push(part.trim()); else details[key] = match[2].trim();
  }
  street = kept.join(", ");
  return { street, ...details };
}
/** Extract only an unambiguous final CP/locality pair; keep all other legacy text visible. */
export function splitSavedDeliveryAddress(value: string): ReturnType<typeof splitDeliveryAddress> & { postalCode: string; locality: string } {
  const details = splitDeliveryAddress(value);
  const match = details.street.match(/^(.*?),\s*((?:0[1-9]|[1-4]\d|5[0-2])\d{3})\s*,\s*([^,·]+)$/);
  if (!match || !match[1].trim() || !isValidAddressLocality(match[3])) return { ...details, postalCode: "", locality: "" };
  return { ...details, street: match[1].trim(), postalCode: match[2], locality: match[3].trim() };
}
/** A leftover plausible CP is ambiguous, even without commas: ask the cliente to resolve it. */
export function hasEmbeddedPostalCode(street: string): boolean {
  return /(?:^|[^\d])(?:0[1-9]|[1-4]\d|5[0-2])\d{3}(?!\d)/.test(street);
}
/** Keep a single explicit CP/locality suffix in the free-text legacy payload. */
export function addressWithGeography(street: string, postalCode: string, locality: string): string {
  const clean = street.trim();
  const suffix = clean.match(/^(.*?),\s*((?:0[1-9]|[1-4]\d|5[0-2])\d{3})\s*,\s*([^,·]+)$/);
  const withoutOldGeography = suffix && suffix[1].trim() && isValidAddressLocality(suffix[3]) ? suffix[1].trim() : clean;
  return [withoutOldGeography, postalCode.trim(), locality.trim()].filter(Boolean).join(", ");
}
export function composeDeliveryAddress(street: string, portal: string, floor: string, door: string): string {
  const parts = [portal.trim() ? `portal ${portal.trim()}` : "", floor.trim() ? `planta ${floor.trim()}` : "", door.trim() ? `puerta ${door.trim()}` : ""].filter(Boolean);
  const clean = street.trim();
  if (!parts.length) return clean;
  // Keep CP and locality at the end, after every complement. The central API
  // may store locality separately and does not necessarily update it here.
  const end = clean.match(/,\s*(?:0[1-9]|[1-4]\d|5[0-2])\d{3}\s*,\s*[^,·]+$/);
  return end && end.index !== undefined
    ? `${clean.slice(0, end.index)} · ${parts.join(", ")}${end[0]}`
    : `${clean} · ${parts.join(", ")}`;
}

/** Instructions are part of the legacy address string; no claim of a separate backend field. */
export function splitDeliveryInstructions(value: string): { address: string; instructions: string; ambiguous: boolean } {
  const marker = " · instrucciones: ";
  const first = value.indexOf(marker);
  if (first < 0) return { address: value, instructions: "", ambiguous: false };
  if (value.indexOf(marker, first + marker.length) !== -1) return { address: value, instructions: "", ambiguous: true };
  const rest = value.slice(first + marker.length);
  const match = rest.match(/^([^,·\r\n]{1,100})(,\s*(?:0[1-9]|[1-4]\d|5[0-2])\d{3}\s*,\s*[^,·]+)$/);
  if (!match || !match[1].trim()) return { address: value, instructions: "", ambiguous: true };
  return { address: value.slice(0, first) + match[2], instructions: match[1].trim(), ambiguous: false };
}
export function composeDeliveryInstructions(address: string, instructions: string): string | null {
  const text = instructions.trim();
  if (!text) return address;
  if (text.length > 100 || /[,·\r\n]/.test(text) || address.includes(" · instrucciones: ")) return null;
  const suffix = address.match(/,\s*(?:0[1-9]|[1-4]\d|5[0-2])\d{3}\s*,\s*[^,·]+$/);
  if (!suffix || suffix.index === undefined) return null;
  return `${address.slice(0, suffix.index)} · instrucciones: ${text}${suffix[0]}`;
}
