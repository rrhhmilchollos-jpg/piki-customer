import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveGoogleAddress, reverseGooglePoint } from "./googleAddressFlow";
import { googleAddressEnabled } from "./googlePlacesLoader";

const municipality = { code: "46145", name: "Xàtiva", province: "Valencia/València" };
const candidate = { street: "Carrer Nou", number: "7", postalCode: "46800", municipality: "Xàtiva", point: { latitude: 38.99, longitude: -0.52 }, numberMissing: false };
afterEach(() => vi.unstubAllEnvs());

describe("activación y geocodificación de Google", () => {
  it("no se activa por defecto, ni solo por flag o solo por clave", () => {
    vi.stubEnv("VITE_GOOGLE_PLACES_ENABLED", ""); vi.stubEnv("VITE_GOOGLE_MAPS_API_KEY", ""); expect(googleAddressEnabled()).toBe(false);
    vi.stubEnv("VITE_GOOGLE_PLACES_ENABLED", "true"); expect(googleAddressEnabled()).toBe(false);
    vi.stubEnv("VITE_GOOGLE_PLACES_ENABLED", "false"); vi.stubEnv("VITE_GOOGLE_MAPS_API_KEY", "sintetica"); expect(googleAddressEnabled()).toBe(false);
    vi.stubEnv("VITE_GOOGLE_PLACES_ENABLED", "true"); expect(googleAddressEnabled()).toBe(true);
  });
  it("resuelve municipio oficial por CP y rechaza las incoherencias", () => {
    expect(resolveGoogleAddress(candidate, [municipality])?.officialMunicipality).toEqual(municipality);
    expect(resolveGoogleAddress({ ...candidate, postalCode: "28001" }, [municipality])).toBeNull();
    expect(resolveGoogleAddress({ ...candidate, municipality: "Otra" }, [municipality])).toBeNull();
  });
  it("mantiene coordenadas del GPS, ignora geometría del objeto cercano y rechaza datos incompletos", async () => {
    const components = [
      { types: ["route"], long_name: "Carrer Nou", short_name: "Carrer Nou" },
      { types: ["street_number"], long_name: "7", short_name: "7" },
      { types: ["postal_code"], long_name: "46800", short_name: "46800" },
      { types: ["locality"], long_name: "Xàtiva", short_name: "Xàtiva" },
      { types: ["country"], long_name: "España", short_name: "ES" },
    ];
    const geocode = vi.fn().mockResolvedValue({ results: [{ address_components: [] }, { address_components: components, geometry: { location: { lat: () => 0, lng: () => 0 } } }] });
    const library = { Geocoder: class { geocode = geocode; } } as unknown as google.maps.GeocodingLibrary;
    expect(await reverseGooglePoint(candidate.point, library)).toEqual(candidate);
    expect(geocode).toHaveBeenCalledWith({ location: { lat: 38.99, lng: -0.52 } });
    geocode.mockResolvedValue({ results: [{ address_components: [] }] });
    expect(await reverseGooglePoint(candidate.point, library)).toBeNull();
    expect(await reverseGooglePoint({ latitude: NaN, longitude: 1 }, library)).toBeNull();
  });
});
