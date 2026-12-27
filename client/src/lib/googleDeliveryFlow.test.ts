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
let close: ReturnType<typeof vi.fn>;
const position = { coords: { latitude: 38.99, longitude: -0.52, accuracy: 15 } } as GeolocationPosition;
const POINT = { latitude: 38.99, longitude: -0.52 };
const MUNICIPALITY = { code: "46145", name: "Xàtiva", province: "Valencia/València" };

async function flush() { await act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); }); }
function byText(text: string): HTMLButtonElement { const button = [...host.querySelectorAll("button")].find(item => item.textContent?.trim() === text); if (!button) throw new Error(`No existe el botón ${text}`); return button; }
function maybeByText(text: string): HTMLButtonElement | undefined { return [...host.querySelectorAll("button")].find(item => item.textContent?.trim() === text); }
async function click(element: HTMLElement) { await act(async () => { element.click(); await Promise.resolve(); }); await flush(); }
function input(label: string) { const el = host.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`); if (!el) throw new Error(`Falta ${label}`); return el; }
async function selectPrediction(fetchFields: () => Promise<unknown> = async () => undefined, addressComponents = components, lat = 38.99, lng = -0.52) {
  const widget = host.querySelector("fake-place-autocomplete") as FakeWidget;
  expect(widget).not.toBeNull(); widget.value = "Carrer de la Reina 12";
  const event = new Event("gmp-select");
  Object.assign(event, { placePrediction: { toPlace: () => ({ fetchFields, addressComponents, location: { lat: () => lat, lng: () => lng } }) } });
  await act(async () => { widget.dispatchEvent(event); await Promise.resolve(); });
  await flush();
}
type Props = Partial<React.ComponentProps<typeof GoogleDeliveryAddressFlow>>;
async function mount(props: Props = {}) {
  await act(async () => root.unmount());
  root = createRoot(host);
  await act(async () => { root.render(React.createElement(GoogleDeliveryAddressFlow, { initialAddress: "", saving: false, getPosition: async () => position, onSave: save, onClose: close, ...props })); });
  await flush();
}

beforeEach(async () => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  Object.defineProperty(navigator, "geolocation", { configurable: true, value: {} });
  fakes.places = { PlaceAutocompleteElement: FakeWidget };
  fakes.geocode.mockReset().mockResolvedValue({ results: [{ address_components: reverse, geometry: { location: { lat: () => 0, lng: () => 0 } } }] });
  host = document.createElement("div"); document.body.append(host); root = createRoot(host); save = vi.fn(); close = vi.fn();
  await mount();
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.restoreAllMocks(); });

describe("flujo Google simulado", () => {
  it("una sugerencia exacta de Google confirma el punto sin abrir el mapa: se guarda con un solo toque", async () => {
    await selectPrediction();
    expect(input("Dirección").value).toBe("Carrer de la Reina 12");
    expect(input("Código postal").value).toBe("46800");
    expect(input("Localidad").value).toBe("Xàtiva");
    expect(host.textContent).toContain("Punto de entrega colocado en tu dirección de Google Maps");
    expect(byText("Guardar esta dirección").disabled).toBe(false);
    expect(maybeByText("Continuar")).toBeUndefined();
    await click(byText("Guardar esta dirección"));
    expect(save).toHaveBeenCalledWith("Carrer de la Reina 12, 46800, Xàtiva", { latitude: 38.99, longitude: -0.52 }, fakes.municipalities[0], "google_places", { rememberAsDefault: true });
  });
  it("ajustar el punto es opcional y conserva la doble confirmación del pin sin mover", async () => {
    await selectPrediction();
    await click(byText("Ajustar el punto en el mapa"));
    expect(host.querySelector("[data-map]")).not.toBeNull();
    expect(host.querySelector("input, fake-place-autocomplete, img")).toBeNull();
    expect(host.textContent).not.toContain("Carrer");
    expect(host.textContent).not.toContain("Xàtiva");
    await click(byText("Confirmar este punto"));
    expect(host.textContent).toContain("No has ajustado el pin");
    expect(host.querySelector("[data-map]")).not.toBeNull();
    await click(byText("Confirmar este punto sin mover"));
    expect(host.querySelector("[data-map]")).toBeNull();
    expect(save).not.toHaveBeenCalled();
    await click(byText("Guardar esta dirección"));
    expect(save).toHaveBeenCalledWith("Carrer de la Reina 12, 46800, Xàtiva", { latitude: 38.99, longitude: -0.52 }, fakes.municipalities[0], "google_places", { rememberAsDefault: true });
  });
  it("si se mueve el pin, geocodifica el nuevo punto después de desmontar el mapa y reemplaza la dirección anterior", async () => {
    await selectPrediction(); await click(byText("Ajustar el punto en el mapa")); await click(byText("Mover pin")); await click(byText("Confirmar este punto"));
    expect(fakes.geocode).toHaveBeenCalledWith({ location: { lat: 38.98, lng: -0.51 } });
    expect(host.querySelector("[data-map]")).toBeNull();
    expect(input("Dirección").value).toBe("Carrer Nou 7");
    expect(host.textContent).toContain("dirección inversa es aproximada");
    await click(byText("Guardar esta dirección"));
    expect(save).toHaveBeenCalledWith("Carrer Nou 7, 46800, Xàtiva", { latitude: 38.98, longitude: -0.51 }, fakes.municipalities[0], "google_geocoding", { rememberAsDefault: true });
  });
  it("el GPS aplica la inversa al punto del dispositivo y exige colocar y confirmar el pin", async () => {
    await click(byText("Usar GPS"));
    expect(fakes.geocode).toHaveBeenCalledWith({ location: { lat: 38.99, lng: -0.52 } });
    expect(input("Dirección").value).toBe("Carrer Nou 7");
    expect(host.textContent).toContain("15 m");
    expect(byText("Guardar esta dirección").disabled).toBe(true);
    expect(host.textContent).toContain("Coloca el pin en tu puerta");
    await click(byText("Colocar el punto en el mapa")); await click(byText("Confirmar este punto"));
    expect(host.textContent).toContain("No has ajustado el pin");
    await click(byText("Confirmar este punto sin mover"));
    await click(byText("Guardar esta dirección"));
    expect(save.mock.calls[0][1]).toEqual({ latitude: 38.99, longitude: -0.52 });
  });
  it("extremo a extremo: doble confirmación en el mapa opcional emite el rastreo anónimo", async () => {
    const gtag = vi.fn();
    Object.defineProperty(window, "gtag", { configurable: true, value: gtag });
    window.localStorage.setItem("piki-cookie-consent-v1", "accepted");
    try {
      await selectPrediction();
      await click(byText("Ajustar el punto en el mapa"));
      await click(byText("Confirmar este punto"));
      expect(host.textContent).toContain("No has ajustado el pin");
      expect(save).not.toHaveBeenCalled();
      expect(gtag).not.toHaveBeenCalledWith("event", "delivery_pin_unmoved_confirmed", expect.anything());
      await click(byText("Confirmar este punto sin mover"));
      expect(gtag).toHaveBeenCalledWith("event", "delivery_pin_unmoved_confirmed", { pin_moved: false });
      expect(JSON.stringify(gtag.mock.calls)).not.toContain("Carrer de la Reina");
      expect(JSON.stringify(gtag.mock.calls)).not.toContain("38.99");
      await click(byText("Guardar esta dirección"));
      expect(save).toHaveBeenCalledWith("Carrer de la Reina 12, 46800, Xàtiva", { latitude: 38.99, longitude: -0.52 }, fakes.municipalities[0], "google_places", { rememberAsDefault: true });
    } finally {
      window.localStorage.removeItem("piki-cookie-consent-v1");
      delete (window as Window & { gtag?: unknown }).gtag;
    }
  });
  it("extremo a extremo: confirmar tras mover el pin emite el evento de pin ajustado", async () => {
    const gtag = vi.fn();
    Object.defineProperty(window, "gtag", { configurable: true, value: gtag });
    window.localStorage.setItem("piki-cookie-consent-v1", "accepted");
    try {
      await selectPrediction(); await click(byText("Ajustar el punto en el mapa")); await click(byText("Mover pin")); await click(byText("Confirmar este punto"));
      expect(gtag).toHaveBeenCalledWith("event", "delivery_pin_adjusted_confirmed", { pin_moved: true });
      await click(byText("Guardar esta dirección"));
      expect(save).toHaveBeenCalledWith("Carrer Nou 7, 46800, Xàtiva", { latitude: 38.98, longitude: -0.51 }, fakes.municipalities[0], "google_geocoding", { rememberAsDefault: true });
    } finally {
      window.localStorage.removeItem("piki-cookie-consent-v1");
      delete (window as Window & { gtag?: unknown }).gtag;
    }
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
    expect(host.textContent).toContain("Selecciona tu dirección en la lista de Google para continuar");
    expect(byText("Guardar esta dirección").disabled).toBe(true);
    expect(save).not.toHaveBeenCalled();
  });
});

describe("dirección guardada y dirección alternativa", () => {
  it("una dirección ya validada arranca confirmada: el cliente solo pulsa una vez", async () => {
    await mount({ initialAddress: "Calle Mayor 5 · planta 3º, puerta B · instrucciones: Llamar al timbre, 46800, Xàtiva", initialPoint: POINT, initialMunicipality: MUNICIPALITY });
    expect(input("Dirección").value).toBe("Calle Mayor 5");
    expect(input("Código postal").value).toBe("46800");
    expect(input("Localidad").value).toBe("Xàtiva");
    expect(host.querySelector<HTMLTextAreaElement>("textarea")!.value).toBe("Llamar al timbre");
    expect(host.textContent).toContain("Tu dirección guardada");
    expect(byText("Guardar esta dirección").disabled).toBe(false);
    await click(byText("Guardar esta dirección"));
    expect(save).toHaveBeenCalledWith("Calle Mayor 5 · planta 3º, puerta B · instrucciones: Llamar al timbre, 46800, Xàtiva", POINT, MUNICIPALITY, "google_places", { rememberAsDefault: true });
  });
  it("sin punto validado la dirección escrita no se da por confirmada", async () => {
    await mount({ initialAddress: "Calle Mayor 5, 46800, Xàtiva", initialPoint: null, initialMunicipality: MUNICIPALITY });
    expect(byText("Guardar esta dirección").disabled).toBe(true);
  });
  it("otra dirección distinta no sustituye el domicilio habitual salvo que el cliente lo marque", async () => {
    await mount({ guest: false, savedDefaultAddress: "Calle Mayor 5, 46800, Xàtiva" });
    await selectPrediction();
    expect(host.textContent).toContain("Guardar también como mi dirección habitual");
    expect(byText("Usar solo para este pedido").disabled).toBe(false);
    expect(host.textContent).toContain("tu domicilio habitual no cambia");
    await click(byText("Usar solo para este pedido"));
    expect(save).toHaveBeenLastCalledWith("Carrer de la Reina 12, 46800, Xàtiva", { latitude: 38.99, longitude: -0.52 }, fakes.municipalities[0], "google_places", { rememberAsDefault: false });
    await click(host.querySelector<HTMLInputElement>('input[type="checkbox"]')!);
    await click(byText("Guardar esta dirección"));
    expect(save).toHaveBeenLastCalledWith("Carrer de la Reina 12, 46800, Xàtiva", { latitude: 38.99, longitude: -0.52 }, fakes.municipalities[0], "google_places", { rememberAsDefault: true });
  });
  it("con el mismo domicilio habitual no se muestra la opción de dirección alternativa", async () => {
    await mount({ savedDefaultAddress: "Carrer de la Reina 12, 46800, Xàtiva" });
    await selectPrediction();
    expect(host.textContent).not.toContain("Guardar también como mi dirección habitual");
    expect(byText("Guardar esta dirección").disabled).toBe(false);
  });
  it("las indicaciones se explican como solo para esta entrega", async () => {
    await selectPrediction();
    expect(host.textContent).toContain("solo para esta entrega");
  });
});
