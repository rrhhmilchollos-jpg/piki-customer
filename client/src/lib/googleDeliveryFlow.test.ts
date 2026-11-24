// @vitest-environment jsdom
/// <reference types="google.maps" />
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fakes = vi.hoisted(() => ({ places: null as unknown, geocode: vi.fn(), municipalities: [{ code: "46145", name: "Xàtiva", province: "Valencia/València" }] }));
vi.mock("@/lib/googlePlacesLoader", () => ({
  loadGooglePlaces: () => Promise.resolve(fakes.places),
  loadGoogleGeocoding: () => Promise.resolve({ Geocoder: class { geocode = fakes.geocode; } }),
}));
vi.mock("@/lib/municipalities", () => ({
  loadOfficialMunicipalities: () => Promise.resolve(fakes.municipalities),
  resolveMunicipality: (items: typeof fakes.municipalities, name: string, province: string) => items.find(item => item.name === name && item.code.startsWith(province)) || null,
}));
vi.mock("@/components/AddressPinMap", async () => {
  const { createElement } = await import("react");
  return { AddressPinMap: ({ onChange }: { onChange: (point: { latitude: number; longitude: number }) => void }) => createElement("button", { type: "button", "data-map": true, onClick: () => onChange({ latitude: 38.98, longitude: -0.51 }) }, "Mover pin") };
});
import { GoogleDeliveryAddressFlow } from "@/components/GoogleDeliveryAddressFlow";

class FakeWidget extends HTMLElement {
  value = "";
  placeholder = "";
  constructor(options?: { value?: string }) { super(); this.value = options?.value || ""; }
}
if (!customElements.get("fake-place-autocomplete")) customElements.define("fake-place-autocomplete", FakeWidget);
const component = (type: string, name: string, short = name) => ({ types: [type], longText: name, shortText: short });
const components = [component("route", "Carrer de la Reina"), component("street_number", "12"), component("postal_code", "46800"), component("locality", "Xàtiva"), component("country", "España", "ES")];
const reverse = [component("route", "Carrer Nou"), component("street_number", "7"), component("postal_code", "46800"), component("locality", "Xàtiva"), component("country", "España", "ES")].map(c => ({ types: c.types, long_name: c.longText, short_name: c.shortText }));
let host: HTMLDivElement;
let root: Root;
let save: ReturnType<typeof vi.fn>;
let fallback: ReturnType<typeof vi.fn>;
const position = { coords: { latitude: 38.99, longitude: -0.52, accuracy: 15 } } as GeolocationPosition;

async function flush() { await act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); }); }
function byText(text: string): HTMLButtonElement { const button = [...host.querySelectorAll("button")].find(item => item.textContent?.trim() === text); if (!button) throw new Error(`No existe el botón ${text}`); return button; }
async function click(element: HTMLElement) { await act(async () => { element.click(); await Promise.resolve(); }); await flush(); }
function input(label: string) { const el = host.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`); if (!el) throw new Error(`Falta ${label}`); return el; }
async function selectPrediction(fetchFields: () => Promise<unknown> = async () => undefined) {
  const widget = host.querySelector("fake-place-autocomplete") as FakeWidget;
  expect(widget).not.toBeNull(); widget.value = "Carrer de la Reina 12";
  const event = new Event("gmp-select");
  Object.assign(event, { placePrediction: { toPlace: () => ({ fetchFields, addressComponents: components, location: { lat: () => 38.99, lng: () => -0.52 } }) } });
  await act(async () => { widget.dispatchEvent(event); await Promise.resolve(); });
  await flush();
}

beforeEach(async () => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  Object.defineProperty(navigator, "geolocation", { configurable: true, value: {} });
  fakes.places = { PlaceAutocompleteElement: FakeWidget };
  fakes.geocode.mockReset().mockResolvedValue({ results: [{ address_components: reverse, geometry: { location: { lat: () => 0, lng: () => 0 } } }] });
  host = document.createElement("div"); document.body.append(host); root = createRoot(host); save = vi.fn(); fallback = vi.fn();
  await act(async () => { root.render(React.createElement(GoogleDeliveryAddressFlow, { initialAddress: "", saving: false, getPosition: async () => position, onSave: save, onClose: vi.fn(), onFallback: fallback })); });
  await flush();
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.restoreAllMocks(); });

describe("flujo Google simulado", () => {
  it("selecciona, normaliza, confirma en una pantalla de mapa sin contenido Google y guarda", async () => {
    await selectPrediction();
    expect(input("Dirección").value).toBe("Carrer de la Reina 12");
    expect(input("Código postal").value).toBe("46800");
    expect(input("Localidad").value).toBe("Xàtiva");
    expect(byText("Guardar esta dirección").disabled).toBe(true);
    await click(byText("Continuar"));
    expect(host.querySelector("[data-map]")).not.toBeNull();
    expect(host.querySelector("input, fake-place-autocomplete, img")).toBeNull();
    expect(host.textContent).not.toContain("Carrer");
    expect(host.textContent).not.toContain("Xàtiva");
    await click(byText("Confirmar este punto"));
    expect(host.querySelector("[data-map]")).toBeNull();
    expect(save).not.toHaveBeenCalled();
    const checkbox = host.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    await click(checkbox);
    await click(byText("Guardar esta dirección"));
    expect(save).toHaveBeenCalledWith("Carrer de la Reina 12, 46800, Xàtiva", { latitude: 38.99, longitude: -0.52 }, fakes.municipalities[0], "google_places");
  });
  it("si se mueve el pin, geocodifica el nuevo punto después de desmontar el mapa y reemplaza la dirección anterior", async () => {
    await selectPrediction(); await click(byText("Continuar")); await click(byText("Mover pin")); await click(byText("Confirmar este punto"));
    expect(fakes.geocode).toHaveBeenCalledWith({ location: { lat: 38.98, lng: -0.51 } });
    expect(host.querySelector("[data-map]")).toBeNull();
    expect(input("Dirección").value).toBe("Carrer Nou 7");
    expect(host.textContent).toContain("dirección inversa es aproximada");
    await click(host.querySelector<HTMLInputElement>('input[type="checkbox"]')!); await click(byText("Guardar esta dirección"));
    expect(save).toHaveBeenCalledWith("Carrer Nou 7, 46800, Xàtiva", { latitude: 38.98, longitude: -0.51 }, fakes.municipalities[0], "google_geocoding");
  });
  it("el GPS aplica la inversa al punto del dispositivo y exige confirmar el pin", async () => {
    await click(byText("Usar GPS"));
    expect(fakes.geocode).toHaveBeenCalledWith({ location: { lat: 38.99, lng: -0.52 } });
    expect(input("Dirección").value).toBe("Carrer Nou 7");
    expect(host.textContent).toContain("15 m");
    expect(byText("Guardar esta dirección").disabled).toBe(true);
    await click(byText("Continuar")); await click(byText("Confirmar este punto"));
    await click(host.querySelector<HTMLInputElement>('input[type="checkbox"]')!); await click(byText("Guardar esta dirección"));
    expect(save.mock.calls[0][1]).toEqual({ latitude: 38.99, longitude: -0.52 });
  });
  it("ignora una selección pendiente si se edita el widget antes de resolver", async () => {
    let release!: () => void;
    const deferred = new Promise<void>(resolve => { release = resolve; });
    const widget = host.querySelector("fake-place-autocomplete") as FakeWidget;
    widget.value = "Carrer de la Reina 12";
    const event = new Event("gmp-select");
    Object.assign(event, { placePrediction: { toPlace: () => ({ fetchFields: () => deferred, addressComponents: components, location: { lat: () => 38.99, lng: () => -0.52 } }) } });
    await act(async () => { widget.dispatchEvent(event); widget.value = "Otra dirección"; widget.dispatchEvent(new Event("input", { bubbles: true })); release(); await deferred; });
    await flush();
    expect(host.querySelector("fake-place-autocomplete")).not.toBeNull();
    expect(byText("Continuar").disabled).toBe(true);
    expect(save).not.toHaveBeenCalled();
  });
  it("permite volver al buscador alternativo y ajustar el pin", async () => { await click(byText("Usar búsqueda alternativa y ajustar el pin en el mapa")); expect(fallback).toHaveBeenCalledOnce(); });
});
