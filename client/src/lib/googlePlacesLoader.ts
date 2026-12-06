/// <reference types="google.maps" />

// Browser-safe restricted key only. Disabled unless both flags are deliberately set.
export function googleAddressEnabled(): boolean {
  return import.meta.env.VITE_GOOGLE_PLACES_ENABLED === "true" && Boolean(String(import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "").trim());
}

export type GoogleMapsFailureCategory = "quota" | "authorization" | "network" | "unknown";

function errorCode(error: unknown): string {
  if (!error || typeof error !== "object") return typeof error === "string" ? error.toUpperCase() : "";
  const value = error as { code?: unknown; status?: unknown; name?: unknown; message?: unknown };
  return [value.code, value.status, value.name, value.message]
    .filter((part): part is string | number => typeof part === "string" || typeof part === "number")
    .join(" ")
    .toUpperCase();
}

export function googleMapsFailureCategory(error: unknown): GoogleMapsFailureCategory {
  const code = errorCode(error);
  if (/OVER_QUERY_LIMIT|RESOURCE_EXHAUSTED|QUOTA|DAILY.?LIMIT|RATE.?LIMIT/.test(code)) return "quota";
  if (/REQUEST_DENIED|NOT_AUTHORIZED|INVALID.?KEY|API.?NOT.?ACTIVATED|REFERER|FORBIDDEN|PERMISSION/.test(code)) return "authorization";
  if (/NETWORK|TIMEOUT|UNAVAILABLE|FETCH|INTERNAL.?ERROR|UNKNOWN.?ERROR/.test(code)) return "network";
  return "unknown";
}

/** Logs only a fixed service label and safe category; never the raw error, key, address, or coordinates. */
export function reportGoogleMapsFailure(service: "Maps" | "Places Autocomplete" | "Geocoding", error: unknown): GoogleMapsFailureCategory {
  const category = googleMapsFailureCategory(error);
  const cause = category === "quota"
    ? "posible cuota o límite alcanzado"
    : category === "authorization"
      ? "posible API deshabilitada, clave no autorizada o restricción de HTTP referrer"
      : category === "network"
        ? "posible error temporal de red o del servicio"
        : "error de API no clasificado";
  console.warn(`[PIKI][Google Maps] ${service} falló: ${cause}. Comprueba facturación, cuota, APIs habilitadas y restricciones de clave. No se registra la clave ni la dirección del cliente.`, { service, category });
  return category;
}

let pending: Promise<google.maps.PlacesLibrary> | undefined;
let pendingMaps: Promise<google.maps.MapsLibrary> | undefined;
type LoaderWindow = Window & { google?: typeof google; __pikiPlacesReady?: () => void; gm_authFailure?: () => void };

/** Lazy load after opening the opted-in address flow; never log or expose errors containing the key. */
export function loadGooglePlaces(): Promise<google.maps.PlacesLibrary> {
  const key = String(import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "").trim();
  if (!key) return Promise.reject(new Error("El buscador de Google no está configurado"));
  if (pending) return pending;
  const target = window as LoaderWindow;
  pending = (async () => {
    if (!target.google?.maps?.importLibrary) {
      await new Promise<void>((resolve, reject) => {
        const script = document.createElement("script");
        const params = new URLSearchParams({ key, loading: "async", callback: "__pikiPlacesReady", v: "weekly", language: "es", region: "ES", auth_referrer_policy: "origin" });
        script.src = `https://maps.googleapis.com/maps/api/js?${params}`;
        script.async = true;
        const priorAuthFailure = target.gm_authFailure;
        let settled = false;
        const finish = (error?: Error) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          delete target.__pikiPlacesReady;
          if (target.gm_authFailure === authFailure) target.gm_authFailure = priorAuthFailure;
          if (error) { script.remove(); reject(error); } else resolve();
        };
        const authFailure = () => finish(new Error("REQUEST_DENIED"));
        const timer = window.setTimeout(() => finish(new Error("TIMEOUT")), 10000);
        target.__pikiPlacesReady = () => finish();
        target.gm_authFailure = authFailure;
        script.onerror = () => finish(new Error("NETWORK_ERROR"));
        document.head.appendChild(script);
      });
    }
    if (!target.google?.maps?.importLibrary) throw new Error("La biblioteca de Google no está disponible");
    return await target.google.maps.importLibrary("places") as google.maps.PlacesLibrary;
  })().catch(error => {
    pending = undefined;
    reportGoogleMapsFailure("Places Autocomplete", error);
    const code = errorCode(error);
    if (/REQUEST_DENIED|NOT_AUTHORIZED|INVALID.?KEY|API.?NOT.?ACTIVATED|REFERER/.test(code)) throw new Error("El buscador de Google no pudo autorizarse");
    throw new Error("No se pudo cargar el buscador de Google");
  });
  return pending;
}

export async function loadGoogleGeocoding(): Promise<google.maps.GeocodingLibrary> {
  await loadGooglePlaces();
  const target = window as LoaderWindow;
  if (!target.google?.maps?.importLibrary) throw new Error("Geocodificación no disponible");
  try { return await target.google.maps.importLibrary("geocoding") as google.maps.GeocodingLibrary; }
  catch (error) { reportGoogleMapsFailure("Geocoding", error); throw new Error("Geocodificación no disponible"); }
}

export function loadGoogleMaps(): Promise<google.maps.MapsLibrary> {
  const key = String(import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "").trim();
  if (!key) return Promise.reject(new Error("Google Maps no está configurado"));
  if (pendingMaps) return pendingMaps;
  const target = window as LoaderWindow;
  pendingMaps = (async () => {
    if (!target.google?.maps?.importLibrary) {
      await new Promise<void>((resolve, reject) => {
        const script = document.createElement("script");
        const params = new URLSearchParams({ key, loading: "async", callback: "__pikiPlacesReady", v: "weekly", language: "es", region: "ES", auth_referrer_policy: "origin" });
        script.src = `https://maps.googleapis.com/maps/api/js?${params}`;
        script.async = true;
        const priorAuthFailure = target.gm_authFailure;
        let settled = false;
        const finish = (error?: Error) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          delete target.__pikiPlacesReady;
          if (target.gm_authFailure === authFailure) target.gm_authFailure = priorAuthFailure;
          if (error) { script.remove(); reject(error); } else resolve();
        };
        const authFailure = () => finish(new Error("REQUEST_DENIED"));
        const timer = window.setTimeout(() => finish(new Error("TIMEOUT")), 10000);
        target.__pikiPlacesReady = () => finish();
        target.gm_authFailure = authFailure;
        script.onerror = () => finish(new Error("NETWORK_ERROR"));
        document.head.appendChild(script);
      });
    }
    if (!target.google?.maps?.importLibrary) throw new Error("La biblioteca de Google no está disponible");
    return await target.google.maps.importLibrary("maps") as google.maps.MapsLibrary;
  })().catch(error => {
    pendingMaps = undefined;
    reportGoogleMapsFailure("Maps", error);
    throw new Error("No se pudo cargar Google Maps");
  });
  return pendingMaps;
}
