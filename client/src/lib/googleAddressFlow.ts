/// <reference types="google.maps" />
import { isValidDeliveryPoint, type DeliveryPoint } from "./deliveryAddress";
import { parseGoogleAddress, type GoogleAddressCandidate } from "./googlePlacesAddress";
import { resolveMunicipality, type Municipality } from "./municipalities";

export type ResolvedGoogleAddress = GoogleAddressCandidate & { officialMunicipality: Municipality };

export function resolveGoogleAddress(candidate: GoogleAddressCandidate, municipalities: readonly Municipality[]): ResolvedGoogleAddress | null {
  const officialMunicipality = resolveMunicipality(municipalities, candidate.municipality, candidate.postalCode.slice(0, 2));
  return officialMunicipality?.code && officialMunicipality.code.slice(0, 2) === candidate.postalCode.slice(0, 2)
    ? { ...candidate, officialMunicipality } : null;
}

/** Reverse results are nearby estimates; retain the input point, never the returned object's point. */
export async function reverseGooglePoint(point: DeliveryPoint, library: google.maps.GeocodingLibrary): Promise<GoogleAddressCandidate | null> {
  if (!isValidDeliveryPoint(point)) return null;
  const { results } = await new library.Geocoder().geocode({ location: { lat: point.latitude, lng: point.longitude } });
  for (const result of results) {
    const candidate = parseGoogleAddress({
      addressComponents: result.address_components.map(c => ({ types: c.types, longText: c.long_name, shortText: c.short_name })),
      location: { lat: () => point.latitude, lng: () => point.longitude },
    });
    if (candidate) return candidate;
  }
  return null;
}

export function googleStreet(candidate: GoogleAddressCandidate): string {
  return [candidate.street, candidate.number].filter(Boolean).join(" ").trim();
}

export function samePoint(a: DeliveryPoint, b: DeliveryPoint): boolean {
  return a.latitude === b.latitude && a.longitude === b.longitude;
}
