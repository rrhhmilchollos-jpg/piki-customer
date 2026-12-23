// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { CustomerImage } from "./CustomerImage";
import { CheckoutBreakdown } from "./CheckoutBreakdown";
import { GoogleDeliveryAddressFlow } from "./GoogleDeliveryAddressFlow";
import CustomerSupport from "./CustomerSupport";
import WelcomeConditions from "../pages/WelcomeConditions";
import type { CanonicalOrderQuote } from "../../../shared/customerQuote";

const mocks = vi.hoisted(() => ({ places: vi.fn(), supportQuery: vi.fn(), retrySupport: vi.fn(), createTicket: vi.fn(), toastError: vi.fn() }));
vi.mock("@/lib/googlePlacesLoader", () => ({ loadGooglePlaces: mocks.places, loadGoogleGeocoding: vi.fn(), reportGoogleMapsFailure: vi.fn() }));
vi.mock("./GooglePlacesAddressPrototype", () => ({ GooglePlacesAddressPrototype: () => createElement("input", { "aria-label": "Dirección" }) }));
vi.mock("./AddressPinMap", () => ({ AddressPinMap: () => null }));
vi.mock("@/lib/trpc", () => ({ trpc: { useUtils: () => ({ customer: { support: { list: { invalidate: vi.fn() } } } }), customer: { support: { list: { useQuery: mocks.supportQuery }, create: { useMutation: () => ({ mutate: mocks.createTicket, isPending: false }) } } } } }));
vi.mock("sonner", () => ({ toast: { error: mocks.toastError, success: vi.fn() } }));

let root: Root;
let host: HTMLDivElement;
async function render(node: React.ReactNode) { await act(async () => root.render(node)); }
async function click(element: HTMLElement) { await act(async () => element.click()); }
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.clearAllMocks();
  mocks.places.mockResolvedValue({});
  mocks.supportQuery.mockReturnValue({ data: [], isLoading: false, isError: false, refetch: mocks.retrySupport });
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals(); });

const quote: CanonicalOrderQuote = { subtotalCents: 1200, minimumOrderCents: 800, minimumOrderMet: true, minimumOrderMessage: "", deliveryFeeCents: 399, serviceFeeCents: 100, creditAppliedCents: 0, promoDiscountCents: 0, totalCents: 1699, needsAddress: false, expectation: { subtotalCents: 1200, deliveryFeeCents: 399, serviceFeeCents: 100, creditAppliedCents: 0, promoDiscountCents: 0, totalCents: 1699, quoteToken: "a".repeat(64) } };

describe("UX cliente · regresiones de interacción", () => {
  it("una imagen rota no bloquea carta y una fuente nueva se vuelve a cargar", async () => {
    await render(createElement(CustomerImage, { src: "/broken.webp", alt: "Logo del comercio" }));
    await act(async () => host.querySelector("img")!.dispatchEvent(new Event("error")));
    expect(host.querySelector("img")).toBeNull();
    expect(host.querySelector('[role="img"]')?.getAttribute("aria-label")).toContain("Imagen no disponible");
    await render(createElement(CustomerImage, { src: "/new.webp", alt: "Logo del comercio" }));
    expect(host.querySelector("img")?.getAttribute("src")).toBe("/new.webp");
  });
  it("no presenta subtotal como total con envío desconocido", () => {
    const html = renderToStaticMarkup(createElement(CheckoutBreakdown, { subtotalCents: 1260, ready: false, message: "Selecciona una dirección" }));
    expect(html).toContain("Productos de la cesta");
    expect(html).toContain("Envío, tasas y mínimo pendientes de comprobar");
    expect(html).not.toContain("Total del pedido");
  });
  it("muestra productos, envío, tasa, mínimo y total canónicos sin inventar promociones", () => {
    const html = renderToStaticMarkup(createElement(CheckoutBreakdown, { quote, subtotalCents: 1200, ready: true, message: "" }));
    for (const text of ["Total del pedido", "16,99", "Envío a tu dirección", "3,99", "Tasa de servicio", "1,00", "Pedido mínimo de productos", "8,00"]) expect(html).toContain(text);
    expect(html).not.toContain("BIENVENIDA");
    expect(html).not.toContain("Descuento promocional");
  });
  it("muestra cero solo como cantidad devuelta en una quote canónica, sin presentarlo como gratuidad", () => {
    const zeroFee = { ...quote, serviceFeeCents: 0, totalCents: 1599, expectation: { ...quote.expectation!, serviceFeeCents: 0, totalCents: 1599 } };
    const html = renderToStaticMarkup(createElement(CheckoutBreakdown, { quote: zeroFee, subtotalCents: 1200, ready: true, message: "" }));
    expect(html).toContain("Tasa de servicio");
    expect(html).toContain("0,00");
    expect(html).not.toMatch(/tasa de servicio 0|gratis|gratuita/i);
  });
  it("oculta importes no canónicos y conserva un mensaje neutral de comprobación pendiente", () => {
    const html = renderToStaticMarkup(createElement(CheckoutBreakdown, { quote: { ...quote, serviceFeeCents: null, totalCents: null, expectation: null }, subtotalCents: 1200, ready: true, message: "" }));
    expect(html).toContain("Envío, tasas y mínimo pendientes de comprobar");
    expect(html).not.toContain("Tasa de servicio");
    expect(html).not.toContain("Envío a tu dirección");
    expect(html).not.toContain("Total del pedido");
  });
  it("indica déficit de productos sin contar envío o tasas y tiene fallback de mensaje", () => {
    const html = renderToStaticMarkup(createElement(CheckoutBreakdown, { quote: { ...quote, minimumOrderCents: 1500, minimumOrderMet: false, minimumOrderMessage: "Actualiza el importe" }, subtotalCents: 1200, ready: false, message: "Actualiza el importe" }));
    expect(html).toContain("Añade 3,00");
    expect(html).toContain("El envío y las tasas no cuentan");
    expect(html).toContain("Actualiza el importe");
    expect(html).not.toContain("Total del pedido");
  });
  it.each([1, 2, 3])("GPS error %s vuelve a habilitar botón, ofrece alternativa y no guarda dirección", async code => {
    Object.defineProperty(navigator, "geolocation", { configurable: true, value: { getCurrentPosition: vi.fn() } });
    const onSave = vi.fn(); const getPosition = vi.fn().mockRejectedValue({ code });
    await render(createElement(GoogleDeliveryAddressFlow, { initialAddress: "", saving: false, guest: true, getPosition, onSave, onClose: vi.fn() }));
    const button = Array.from(host.querySelectorAll("button")).find(b => b.textContent === "Usar GPS")!;
    await click(button);
    expect(host.querySelector('[role="alert"]')?.textContent).toMatch(/dirección/);
    expect(button.disabled).toBe(false);
    expect(onSave).not.toHaveBeenCalled();
    expect(host.querySelector('a[href="tel:+34634038662"]')).not.toBeNull();
    const save = Array.from(host.querySelectorAll("button")).find(b => b.textContent === "Usar esta dirección")!;
    expect(save.disabled).toBe(true);
  });
  it("Google caído no queda cargando eternamente ni habilita una dirección sin validar", async () => {
    mocks.places.mockRejectedValue(new Error("SECRET_KEY_OR_QUOTA"));
    const onSave = vi.fn();
    await render(createElement(GoogleDeliveryAddressFlow, { initialAddress: "", saving: false, getPosition: vi.fn(), onSave, onClose: vi.fn() }));
    expect(host.textContent).toContain("Buscador no disponible");
    expect(host.textContent).not.toContain("Cargando buscador");
    expect(host.textContent).not.toContain("SECRET_KEY_OR_QUOTA");
    const retry = Array.from(host.querySelectorAll("button")).find(b => b.textContent === "Reintentar buscador")!;
    mocks.places.mockResolvedValue({}); await click(retry);
    expect(host.querySelector('input[aria-label="Dirección"]')).not.toBeNull();
    expect(onSave).not.toHaveBeenCalled();
  });
  it("soporte caído no declara que no existen solicitudes y ofrece reintento", async () => {
    mocks.supportQuery.mockReturnValue({ data: [], isLoading: false, isError: true, refetch: mocks.retrySupport });
    await render(createElement(CustomerSupport));
    expect(host.textContent).not.toContain("Todavía no has enviado ninguna solicitud");
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("No significa que no hayas enviado ninguna");
    await click(Array.from(host.querySelectorAll("button")).find(b => b.textContent === "Reintentar solicitudes")!);
    expect(mocks.retrySupport).toHaveBeenCalledOnce();
    expect(host.querySelector('a[href="tel:+34634038662"]')).not.toBeNull();
  });
  it("soporte no envía campos compuestos solo por espacios", async () => {
    await render(createElement(CustomerSupport));
    await act(async () => host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
    expect(mocks.createTicket).not.toHaveBeenCalled();
    expect(mocks.toastError).toHaveBeenCalledWith("Completa el asunto y la descripción", expect.any(Object));
  });
  it("condiciones no prometen BIENVENIDA ni una semana nueva de envío gratis", async () => {
    await render(createElement(WelcomeConditions));
    expect(host.textContent).toContain("BIENVENIDA ya no está disponible");
    expect(host.textContent).toContain("no se aplica a cuentas nuevas ni antiguas");
    expect(host.textContent).not.toMatch(/5 €|primer pedido elegible|envío gratis/);
    expect(document.title).toContain("retirada");
  });
});
