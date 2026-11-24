import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.resetModules(); });

describe("carga opcional de Google Places", () => {
  it("sin clave no inicia ninguna petición", async () => {
    vi.stubEnv("VITE_GOOGLE_MAPS_API_KEY", "");
    const { loadGooglePlaces } = await import("./googlePlacesLoader");
    await expect(loadGooglePlaces()).rejects.toThrow("no está configurado");
  });
  it("carga una sola vez tras solicitud explícita y con parámetros regionales", async () => {
    vi.stubEnv("VITE_GOOGLE_MAPS_API_KEY", "clave-sintetica-no-valida");
    const library = { PlaceAutocompleteElement: function () {} };
    const importLibrary = vi.fn().mockResolvedValue(library);
    const fakeWindow: Record<string, unknown> = { setTimeout, clearTimeout };
    const script: Record<string, unknown> = { remove: vi.fn() };
    const appendChild = vi.fn();
    vi.stubGlobal("window", fakeWindow);
    vi.stubGlobal("document", { createElement: () => script, head: { appendChild } });
    const { loadGooglePlaces } = await import("./googlePlacesLoader");
    const first = loadGooglePlaces();
    const second = loadGooglePlaces();
    expect(first).toBe(second);
    expect(appendChild).toHaveBeenCalledOnce();
    const url = new URL(String(script.src));
    expect(url.hostname).toBe("maps.googleapis.com");
    expect(url.searchParams.get("language")).toBe("es");
    expect(url.searchParams.get("region")).toBe("ES");
    expect(url.searchParams.get("auth_referrer_policy")).toBe("origin");
    fakeWindow.google = { maps: { importLibrary } };
    (fakeWindow.__pikiPlacesReady as () => void)();
    await expect(first).resolves.toBe(library);
    expect(importLibrary).toHaveBeenCalledWith("places");
  });
  it("clasifica fallos y no registra clave, dirección ni coordenadas", async () => {
    const { googleMapsFailureCategory, reportGoogleMapsFailure } = await import("./googlePlacesLoader");
    const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
    const sensitive = "AIzaSECRET Calle Falsa 123 39.0001,-0.1234";
    const error = new Error(`REQUEST_DENIED ${sensitive}`);
    expect(googleMapsFailureCategory(error)).toBe("authorization");
    expect(reportGoogleMapsFailure("Places Autocomplete", error)).toBe("authorization");
    expect(warning).toHaveBeenCalledOnce();
    expect(JSON.stringify(warning.mock.calls)).not.toContain(sensitive);
  });
  it("rechaza una clave no autorizada y limpia la etiqueta de carga", async () => {
    vi.stubEnv("VITE_GOOGLE_MAPS_API_KEY", "clave-sintetica-no-valida");
    const fakeWindow: Record<string, unknown> = { setTimeout, clearTimeout };
    const remove = vi.fn();
    vi.stubGlobal("window", fakeWindow);
    vi.stubGlobal("document", { createElement: () => ({ remove }), head: { appendChild: vi.fn() } });
    const { loadGooglePlaces } = await import("./googlePlacesLoader");
    const request = loadGooglePlaces();
    (fakeWindow.gm_authFailure as () => void)();
    await expect(request).rejects.toThrow("autorizarse");
    expect(remove).toHaveBeenCalledOnce();
  });
});
