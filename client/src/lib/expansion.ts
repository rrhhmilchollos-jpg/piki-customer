import type { Restaurant } from "../../../server/catalog";
import { isRestaurantOrderable } from "@shared/catalogAvailability";
import { isValidDeliveryPoint } from "./deliveryAddress";
import type { Municipality } from "./municipalities";

export type ExpansionResolution = {
  resolutionToken: string;
  postalCode: string;
  city: string;
  localityCode?: string;
  province: string;
  latitude?: number;
  longitude?: number;
  label: string;
  precision: "postal" | "address" | "municipality";
  coverage: "covered" | "not_covered" | "address_required";
};
export type ExpansionResponse = { results: ExpansionResolution[]; source: string; message?: string };
export const PUBLIC_API_ORIGIN = (import.meta.env.VITE_API_URL ?? "https://api.pikidelivery.com").replace(/\/$/, "");
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const bounded = (value: unknown, max: number): value is string => typeof value === "string" && !!value.trim() && value.length <= max;

export function parseExpansionResponse(payload: unknown): ExpansionResponse {
  if (!record(payload) || !Array.isArray(payload.results) || !bounded(payload.source, 200) || payload.results.length > 50) throw new Error("No hemos podido comprobar esa ubicación. Prueba de nuevo con la dirección y la ciudad.");
  const results = payload.results.map((value): ExpansionResolution => {
    if (!record(value) || !bounded(value.resolutionToken, 4096) || !bounded(value.city, 160) || !bounded(value.province, 160) || !bounded(value.label, 500)
      || typeof value.postalCode !== "string" || !/^(?:0[1-9]|[1-4]\d|5[0-2])\d{3}$/.test(value.postalCode)
      || !["postal", "address", "municipality"].includes(String(value.precision)) || !["covered", "not_covered", "address_required"].includes(String(value.coverage))
      || (value.localityCode !== undefined && (typeof value.localityCode !== "string" || !/^\d{5}$/.test(value.localityCode)))) throw new Error("No hemos podido confirmar la ubicación. Añade la ciudad o precisa la dirección.");
    return { resolutionToken: value.resolutionToken, postalCode: value.postalCode, city: value.city, province: value.province, label: value.label,
      ...(value.localityCode ? { localityCode: value.localityCode as string } : {}),
      precision: value.precision as ExpansionResolution["precision"], coverage: value.coverage as ExpansionResolution["coverage"],
      ...(typeof value.latitude === "number" && typeof value.longitude === "number" ? { latitude: value.latitude, longitude: value.longitude } : {}),
    };
  });
  return { results, source: payload.source, ...(typeof payload.message === "string" && payload.message.length <= 1000 ? { message: payload.message } : {}) };
}

/** A municipality/CP is ONLY catalogue context; deliberately has no point or address. */
export function expansionMunicipality(result: ExpansionResolution): Municipality {
  return { name: result.city, province: result.province, ...(result.localityCode ? { code: result.localityCode } : {}) };
}
/** Even an address result is an unreviewed candidate for the existing pin flow. */
export function expansionAddressCandidate(result: ExpansionResolution): { latitude: number; longitude: number } | null {
  if (result.precision !== "address" || result.coverage !== "covered") return null;
  const point = { latitude: result.latitude as number, longitude: result.longitude as number };
  return isValidDeliveryPoint(point) ? point : null;
}
/** Fail closed on unknown/legacy opening flags. The canonical API computes runtime hours. */
export function isExpansionRestaurantOpen(restaurant: Restaurant): boolean {
  return restaurant.isOpen === true && restaurant.withinHours === true && restaurant.canOrder === true && isRestaurantOrderable(restaurant);
}
export function validExpansionContact(contact: string): boolean {
  const value = contact.trim();
  if (value.length > 254) return false;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return true;
  const phone = value.replace(/[\s().-]/g, "").replace(/^(?:\+34|0034)/, "");
  return /^[6789]\d{8}$/.test(phone);
}

async function publicRequest(path: string, options: RequestInit, signal: AbortSignal): Promise<{ response: Response; payload: unknown }> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal.addEventListener("abort", abort, { once: true });
  if (signal.aborted) abort();
  const timeout = setTimeout(abort, 15_000);
  try {
    const response = await fetch(`${PUBLIC_API_ORIGIN}${path}`, { ...options, signal: controller.signal, credentials: "omit" });
    const payload: unknown = await response.json().catch(() => null);
    if (controller.signal.aborted) throw new DOMException("Cancelled", "AbortError");
    return { response, payload };
  } catch (error) {
    if (controller.signal.aborted && !signal.aborted) throw new Error("La consulta ha tardado demasiado. Reinténtalo en unos instantes.");
    throw error;
  } finally { clearTimeout(timeout); signal.removeEventListener("abort", abort); }
}
export async function resolveExpansion(query: string, signal: AbortSignal): Promise<ExpansionResponse> {
  const { response, payload } = await publicRequest(`/api/v1/public/expansion/resolve?${new URLSearchParams({ q: query.trim() })}`, { headers: { Accept: "application/json" }, cache: "no-store" }, signal);
  if (!response.ok) throw new Error("No hemos podido consultar tu zona. Comprueba la conexión y vuelve a intentarlo.");
  return parseExpansionResponse(payload);
}
export async function submitExpansionDemand(result: ExpansionResolution, contact: string, privacyNoticeAccepted: boolean, website: string, signal: AbortSignal): Promise<string> {
  if (result.coverage !== "not_covered") throw new Error("Esta zona permite explorar restaurantes. Comprueba tu dirección para pedir.");
  if (!validExpansionContact(contact)) throw new Error("Indica un teléfono español válido o un email para poder avisarte.");
  if (!privacyNoticeAccepted) throw new Error("Acepta el aviso de privacidad y las condiciones del aviso de apertura.");
  if (website.trim()) throw new Error("No hemos podido enviar la solicitud.");
  const { response, payload } = await publicRequest("/api/v1/public/expansion/demand", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ resolutionToken: result.resolutionToken, contact: contact.trim(), privacyNoticeAccepted: true, website: "" }) }, signal);
  if (response.status !== 202 || !record(payload) || payload.accepted !== true || !bounded(payload.message, 1000)) {
    throw new Error("No hemos podido confirmar tu solicitud. Conserva tus datos y vuelve a intentarlo; si tu búsqueda ha caducado, consulta la zona de nuevo.");
  }
  return payload.message;
}
