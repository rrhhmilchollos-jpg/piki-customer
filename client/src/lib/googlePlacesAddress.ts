/// <reference types="google.maps" />
import { isValidDeliveryPoint, isValidSpanishPostalCode } from "./deliveryAddress";

/** Datos transitorios: no enviar a persistencia sin resolver las condiciones de Google. */
export type GoogleAddressCandidate = {
  street: string;
  number: string;
  postalCode: string;
  municipality: string;
  point: { latitude: number; longitude: number };
  numberMissing: boolean;
};

type Component = { types: readonly string[]; longText?: string | null; shortText?: string | null };
type PlaceData = {
  addressComponents?: readonly Component[] | null;
  location?: { lat(): number; lng(): number } | null;
};

/** Falla cerrado: sin país, calle, CP, municipio o punto no hay candidato guardable. */
export function parseGoogleAddress(place: PlaceData): GoogleAddressCandidate | null {
  const components = place.addressComponents;
  if (!components || !place.location) return null;
  // Duplicates are ambiguous, including duplicate numbers; do not treat them as missing.
  for (const type of ["route", "street_number", "postal_code", "locality", "postal_town", "administrative_area_level_3", "country"]) {
    if (components.filter(component => component.types.includes(type)).length > 1) return null;
  }
  const one = (type: string, short = false) => {
    const values = components.filter(component => component.types.includes(type));
    if (values.length !== 1) return "";
    return String((short ? values[0].shortText : values[0].longText) || "").trim();
  };
  const street = one("route");
  const number = one("street_number");
  const postalCode = one("postal_code");
  const municipality = one("locality") || one("postal_town") || one("administrative_area_level_3");
  const point = { latitude: place.location.lat(), longitude: place.location.lng() };
  if (one("country", true).toUpperCase() !== "ES" || !street || !municipality || !isValidSpanishPostalCode(postalCode) || !isValidDeliveryPoint(point)) return null;
  if (/[,·]/.test(street) || /[,·]/.test(municipality) || /[,·]/.test(number)) return null;
  return { street, number, postalCode, municipality, point, numberMissing: !number };
}

/** Solicita los campos Essentials una vez tras la selección de una predicción. */
export async function readGooglePrediction(prediction: google.maps.places.PlacePrediction): Promise<GoogleAddressCandidate | null> {
  const place = prediction.toPlace();
  await place.fetchFields({ fields: ["addressComponents", "location"] });
  return parseGoogleAddress(place);
}
