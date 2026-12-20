// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ExpansionSearch } from "./ExpansionSearch";
import type { ExpansionResolution } from "@/lib/expansion";
const active: ExpansionResolution = { resolutionToken: "fixture-active", city: "Xàtiva", postalCode: "46800", localityCode: "46145", province: "Valencia/València", label: "46800 · Xàtiva", precision: "postal", coverage: "address_required", latitude: 38.99, longitude: -.52 };
const outside: ExpansionResolution = { ...active, resolutionToken: "fixture-outside", city: "Madrid", province: "Madrid", localityCode: "28079", postalCode: "28001", label: "28001 · Madrid", coverage: "not_covered" };
let container: HTMLDivElement; let root: Root; const onResolution = vi.fn<(result: ExpansionResolution | null) => void>(); const onBrowse = vi.fn<() => void>(); let request: ReturnType<typeof vi.fn>;
const response = (results: ExpansionResolution[], message?: string) => ({ ok: true, status: 200, json: async () => ({ results, source: "fixture", message }) });
beforeEach(async () => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div"); document.body.append(container); root = createRoot(container);
  onResolution.mockClear(); onBrowse.mockClear(); request = vi.fn(); vi.stubGlobal("fetch", request); localStorage.clear();
  await act(async () => root.render(<ExpansionSearch onResolution={onResolution} onBrowse={onBrowse} />));
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
async function input(selector: string, value: string) {
  const node = container.querySelector<HTMLInputElement>(selector)!;
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(node, value); node.dispatchEvent(new Event("input", { bubbles: true })); });
}
async function submit(selector = 'form[aria-label="Buscar mi zona"]') { await act(async () => { container.querySelector(selector)!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); }); }
async function clickText(value: string) { const button = Array.from(container.querySelectorAll("button")).find(button => button.textContent?.includes(value)); expect(button).toBeDefined(); await act(async () => button!.click()); }
async function resolve(results: ExpansionResolution[], message?: string) { request.mockResolvedValueOnce(response(results, message)); await input("#expansion-query", results[0]?.postalCode || "00000"); await submit(); }
async function fillWaitlist() { await input("#expansion-contact", "qa@example.invalid"); await act(async () => container.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click()); }

describe("Home · búsqueda nacional y lista de espera", () => {
  it("presenta contexto exacto y permite explorar sin registro ni llamadas automáticas", async () => {
    expect(container.querySelector("h1")?.textContent).toBe("¿Dónde te lo llevamos?");
    expect(request).not.toHaveBeenCalled();
    expect(container.textContent).toContain("GeoNames");
    expect(container.textContent).toContain("Xàtiva, Algemesí, Canals u otra localidad");
    expect(container.textContent).toContain("el comercio y el horario");
    await clickText("Prefiero explorar"); expect(onBrowse).toHaveBeenCalledOnce();
  });
  it("CP activo pasa inmediatamente al catálogo sólo como contexto no verificado", async () => {
    await resolve([active]);
    expect(onResolution).toHaveBeenLastCalledWith(active);
    expect(container.textContent).toContain("Consulta las opciones de delivery disponibles en Xàtiva");
    expect(container.textContent).toContain("no confirma el reparto a tu puerta");
    expect(container.textContent).toContain("Se aplica automáticamente si tu cuenta y cesta cumplen los requisitos");
    expect(container.textContent).toContain("no es una garantía personal");
    expect(container.textContent).not.toMatch(/5 €|8 €|Envío Gratis/);
    expect(container.querySelector("[data-expansion-waitlist]")).toBeNull();
    expect(localStorage.length).toBe(0);
  });
  it("la dirección puntual se delega como candidato, sin ninguna confirmación de entrega", async () => {
    const address = { ...active, precision: "address" as const, coverage: "covered" as const, label: "Carrer de la Reina 1, 46800 Xàtiva" };
    await resolve([address]); expect(onResolution).toHaveBeenLastCalledWith(address);
    expect(container.textContent).toContain("Revisa tu dirección y el punto del mapa antes de pedir.");
  });
  it("una respuesta ambigua requiere elegir explícitamente una opción", async () => {
    await resolve([active, { ...active, resolutionToken: "second", city: "Otra ciudad", label: "Otra ciudad" }]);
    expect(onResolution.mock.calls.every(call => call[0] === null)).toBe(true);
    expect(container.querySelectorAll('ul[aria-label="Elige tu ubicación"] button')).toHaveLength(2);
    await clickText("Otra ciudad"); expect(onResolution.mock.calls.at(-1)?.[0]?.city).toBe("Otra ciudad");
  });
  it("CP sin resultado permite precisar dirección o ciudad sin error frío", async () => {
    await resolve([]); expect(container.textContent).toContain("añade el nombre de la ciudad");
    expect(container.querySelector('[role="alert"]')).toBeNull(); expect(container.querySelector("#expansion-query")).not.toBeNull();
    expect(container.querySelector("[data-expansion-waitlist]")).toBeNull();
  });
  it("muestra error recuperable de consulta y permite reintentar", async () => {
    request.mockRejectedValueOnce(new Error("Red desconectada")); await input("#expansion-query", "46800"); await submit();
    expect(container.querySelector('[role="alert"]')?.textContent).toContain("Red desconectada");
    request.mockResolvedValueOnce(response([active])); await submit(); expect(container.querySelector('[role="alert"]')).toBeNull();
  });
  it("edición cancela la petición y descarta incluso una respuesta obsoleta que ignore abort", async () => {
    let complete!: (value: unknown) => void;
    request.mockImplementationOnce(() => new Promise(resolve => { complete = resolve; }));
    await input("#expansion-query", "46800"); await submit();
    expect(container.textContent).toContain("Consultando…");
    const signal = request.mock.calls[0][1].signal as AbortSignal;
    await input("#expansion-query", "28001"); expect(signal.aborted).toBe(true);
    await act(async () => complete(response([active])));
    expect(onResolution.mock.calls.every(call => call[0] === null)).toBe(true);
    expect(container.textContent).not.toContain("Consulta las opciones de delivery disponibles");
    expect(container.querySelector("#expansion-query")?.getAttribute("value")).toBe("28001");
  });
  it("cancelación explícita no deja loading, error ni selección de respuesta tardía", async () => {
    let complete!: (value: unknown) => void; request.mockImplementationOnce(() => new Promise(resolve => { complete = resolve; }));
    await input("#expansion-query", "46800"); await submit(); await clickText("Cancelar búsqueda");
    expect(request.mock.calls[0][1].signal.aborted).toBe(true);
    await act(async () => complete(response([active]))); expect(container.textContent).not.toContain("Consultando…");
    expect(onResolution.mock.calls.every(call => call[0] === null)).toBe(true);
  });
  it("fuera de zona muestra copy condicionado, no fecha y consentimiento sin marcar", async () => {
    await resolve([outside]);
    expect(container.textContent).toContain("queremos llegar a Madrid"); expect(container.textContent).toContain("Condiciones de lanzamiento por confirmar");
    expect(container.textContent).toContain("La campaña actual no garantiza una oferta futura");
    expect(container.textContent).not.toMatch(/5 €|Envío Gratis/);
    expect(container.querySelector<HTMLInputElement>('input[type="checkbox"]')?.checked).toBe(false);
    expect(container.querySelector('a[href="/legal/politica-privacidad"]')).not.toBeNull();
    expect(container.querySelector('input[name="website"]')?.getAttribute("tabindex")).toBe("-1");
  });
  it("valida contacto y consentimiento sin realizar POST inválidos", async () => {
    await resolve([outside]); await input("#expansion-contact", "inválido"); await submit('form[aria-label="Avisarme cuando PIKI llegue"]');
    expect(request).toHaveBeenCalledTimes(1); expect(container.querySelector('[role="alert"]')?.textContent).toContain("teléfono español válido");
    await input("#expansion-contact", "qa@example.invalid"); await submit('form[aria-label="Avisarme cuando PIKI llegue"]');
    expect(request).toHaveBeenCalledTimes(1); expect(container.querySelector('[role="alert"]')?.textContent).toContain("Acepta");
  });
  it("envía contrato POST real y muestra recepción sólo con 202 accepted", async () => {
    await resolve([outside]); await fillWaitlist();
    request.mockResolvedValueOnce({ status: 202, json: async () => ({ accepted: true, message: "Solicitud recibida para esta zona" }) });
    await submit('form[aria-label="Avisarme cuando PIKI llegue"]');
    const [url, options] = request.mock.calls[1]; expect(url).toContain("/api/v1/public/expansion/demand");
    expect(JSON.parse(options.body)).toEqual({ resolutionToken: outside.resolutionToken, contact: "qa@example.invalid", privacyNoticeAccepted: true, website: "" });
    expect(container.textContent).toContain("Solicitud recibida para esta zona"); expect(container.querySelector("#expansion-contact")).toBeNull();
    expect(localStorage.length).toBe(0);
  });
  it("error de persistencia no muestra falso éxito y conserva el contacto para reintentar", async () => {
    await resolve([outside]); await fillWaitlist(); request.mockResolvedValueOnce({ status: 503, json: async () => ({ message: "DB unavailable" }) });
    await submit('form[aria-label="Avisarme cuando PIKI llegue"]'); expect(container.querySelector('[role="alert"]')?.textContent).toContain("No hemos podido confirmar");
    expect(container.querySelector<HTMLInputElement>("#expansion-contact")?.value).toBe("qa@example.invalid"); expect(container.textContent).not.toContain("Solicitud recibida");
  });
  it("honeypot no envía contactos ni muestra éxito ficticio", async () => {
    await resolve([outside]); await fillWaitlist(); await input('input[name="website"]', "robot"); await submit('form[aria-label="Avisarme cuando PIKI llegue"]');
    expect(request).toHaveBeenCalledTimes(1); expect(container.textContent).not.toContain("Solicitud recibida");
  });
  it("cancelar o cambiar búsqueda mientras envía no acepta la recepción vieja", async () => {
    await resolve([outside]); await fillWaitlist(); let complete!: (value: unknown) => void; request.mockImplementationOnce(() => new Promise(resolve => { complete = resolve; }));
    await submit('form[aria-label="Avisarme cuando PIKI llegue"]'); await input("#expansion-query", "46800");
    expect(request.mock.calls[1][1].signal.aborted).toBe(true);
    await act(async () => complete({ status: 202, json: async () => ({ accepted: true, message: "Solicitud vieja" }) }));
    expect(container.textContent).not.toContain("Solicitud vieja"); expect(localStorage.length).toBe(0);
  });
});
