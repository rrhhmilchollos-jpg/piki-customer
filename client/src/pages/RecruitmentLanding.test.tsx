// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import RecruitmentLanding from "./RecruitmentLanding";
vi.mock("wouter", () => ({ Link: (props: Record<string, unknown>) => createElement("a", props) }));
const locality = { code: "28079", name: "Madrid", provinceCode: "28", zoneSlug: null, acceptingRiders: true, acceptingPartners: true, priorityRecruitment: false, coverage: "not_operational", coverageCheck: "not_operational", intakeMode: "national_interest", aliases: [] };
const areas = { provinces: [{ code: "28", name: "Madrid", localities: [locality] }] };
const duplicateCanalsAreas = { provinces: [{ code: "46", name: "Valencia/València", localities: Array.from({ length: 6 }, (_, index) => ({ code: index === 5 ? "46081" : `4608${index + 1}`, name: "Canals", municipalityName: "Canals", provinceCode: "46", zoneSlug: index === 5 ? "canals" : `canals-postal-${index}`, acceptingRiders: true, acceptingPartners: true, priorityRecruitment: index === 5, coverage: index === 5 ? "full" : "partial", coverageCheck: "coordinates_required", intakeMode: "operational_area", aliases: [] })) }] };
const receipt = { lead: { id: "69d4a50b1f2c3a0011223344", status: "new", applicationCode: "PIKI-R-223344" }, message: "Solicitud recibida para revisión" };
let root: Root; let container: HTMLDivElement; let request: ReturnType<typeof vi.fn>;
beforeEach(() => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div"); document.body.append(container); root = createRoot(container);
  localStorage.clear(); request = vi.fn().mockResolvedValue({ ok: true, json: async () => areas }); vi.stubGlobal("fetch", request);
  vi.stubGlobal("crypto", { subtle: { digest: vi.fn(async () => new ArrayBuffer(32)) } });
  document.head.innerHTML = '<title>PIKI Home</title><meta name="description" content="Home"><link rel="canonical" href="https://pikidelivery.com/">';
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
async function render(target: "partner" | "rider" = "partner") { await act(async () => root.render(<RecruitmentLanding target={target} />)); }
async function inputLabel(label: string, value: string) {
  const node = Array.from(container.querySelectorAll("label")).find(node => node.textContent === label)!.querySelector<HTMLInputElement>("input")!;
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(node, value); node.dispatchEvent(new Event("input", { bubbles: true })); });
}
async function select(selector: string, value: string) { await act(async () => { const node = container.querySelector<HTMLSelectElement>(selector)!; node.value = value; node.dispatchEvent(new Event("change", { bubbles: true })); }); }
async function fill(target: "partner" | "rider" = "partner") {
  await inputLabel(target === "partner" ? "Nombre del restaurante o comercio" : "Nombre y apellidos", target === "partner" ? "Restaurante Fixture" : "Persona Fixture");
  await inputLabel("Email de contacto", "qa@example.invalid");
  await inputLabel(target === "partner" ? "Teléfono de contacto" : "Teléfono móvil (con WhatsApp)", "600000000");
  if (target === "rider") await inputLabel("Disponibilidad (opcional, la confirmamos por WhatsApp)", "Fines de semana");
  await select(`#landing-${target}-province`, "28"); await select(`#landing-${target}-locality`, JSON.stringify(["28079", null]));
  for (const box of Array.from(container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'))) await act(async () => { box.click(); });
}
async function submit() {
  await act(async () => {
    await Promise.resolve();
    const form = container.querySelector<HTMLFormElement>("form")!;
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await new Promise(resolve => setTimeout(resolve, 50));
  });
}

describe("landings nacionales · formularios públicos reales", () => {
  it.each(["partner", "rider"] as const)("%s tiene navegación cruzada, privacidad sin marcar y catálogo nacional sin afirmar apertura", async target => {
    await render(target);
    expect(container.querySelector('header a[href="/unete-como-restaurante"]')).not.toBeNull();
    expect(container.querySelector('header a[href="/repartidores"]')).not.toBeNull();
    expect(container.querySelector('footer a[href="/unete-como-restaurante"]')).not.toBeNull();
    expect(container.querySelector<HTMLInputElement>('input[type="checkbox"]')?.checked).toBe(false);
    expect(container.querySelector('a[href="https://www.ine.es/"]')).not.toBeNull(); expect(container.textContent).not.toContain("GeoNames");
    expect(container.textContent).toContain("ni garantiza aceptación o fecha de apertura");
    expect(request.mock.calls[0][0]).toBe("https://api.pikidelivery.com/api/v1/public/recruitment/areas");
  });
  it("mantiene comisiones, liquidaciones y flota condicionadas a acuerdo y operación real", async () => {
    await render(); expect(container.textContent).toContain("Comisiones justas y transparentes acordadas contigo");
    expect(container.textContent).toContain("Glovo y Uber Eats"); expect(container.textContent).toContain("Consulta el calendario de pagos");
    expect(container.textContent).toContain("flota PIKI en zonas operativas"); expect(container.textContent).not.toMatch(/\d+\s*%/);
  });
  it.each(["partner", "rider"] as const)("%s envía el esquema existente normalizado y confirma recepción persistida", async target => {
    await render(target); await fill(target); request.mockResolvedValueOnce({ ok: true, json: async () => receipt }); await submit();
    const expectedUrl = `https://api.pikidelivery.com/api/v1/public/${target === "partner" ? "partner-leads" : "rider-leads"}`;
    const onboardingCall = request.mock.calls.find(([candidate]) => candidate === expectedUrl);
    expect(onboardingCall).toBeDefined();
    const [url, options] = onboardingCall!; expect(url).toBe(expectedUrl);
    expect(options.method).toBe("POST"); const body = JSON.parse(options.body);
    if (target === "partner") expect(body).toEqual({ name: "Restaurante Fixture", email: "qa@example.invalid", phone: "600000000", city: "Madrid", provinceCode: "28", localityCode: "28079", privacyNoticeAccepted: true, responsibleDeclarationAccepted: true, website: "" });
    else {
      expect(body).toEqual({ name: "Persona Fixture", email: "qa@example.invalid", phone: "600000000", vehicle: "motorcycle", employmentStatus: "indiferente", availability: "Fines de semana", city: "Madrid", provinceCode: "28", localityCode: "28079", privacyNoticeAccepted: true, responsibleDeclarationAccepted: true, website: "" });
      const whatsappLink = container.querySelector<HTMLAnchorElement>('a[href^="https://wa.me/34634038662"]');
      expect(whatsappLink).not.toBeNull();
      const decodedHref = decodeURIComponent(whatsappLink!.href);
      expect(decodedHref).toContain("Madrid");
      expect(decodedHref).toContain("PIKI-R-223344");
      expect(decodedHref).toContain("Persona Fixture");
    }
    expect(body.requestedZoneSlug).toBeUndefined(); expect(container.textContent).toContain("Solicitud recibida para revisión");
    expect(container.textContent).toContain("No se ha creado una cuenta"); expect(container.querySelector("form")).toBeNull(); expect(localStorage.length).toBe(0);
  });
  it("el alta simplificada de repartidores no exige subir documentos ni NSS en la Fase 1", async () => {
    await render("rider");
    expect(container.querySelector('input[type="file"]')).toBeNull();
    expect(container.textContent).not.toContain("DNI o NIE");
    expect(container.textContent).toContain("Xàtiva, Canals y Algemesí");
  });
  it("deduplica seis entradas de Canals, conserva una opción y habilita Enviar solicitud", async () => {
    request.mockResolvedValueOnce({ ok: true, json: async () => duplicateCanalsAreas });
    await render("rider");
    await inputLabel("Nombre y apellidos", "Persona Canals");
    await inputLabel("Email de contacto", "canals@example.invalid");
    await inputLabel("Teléfono móvil (con WhatsApp)", "600000000");
    await inputLabel("Disponibilidad (opcional, la confirmamos por WhatsApp)", "Fines de semana");
    await select("#landing-rider-province", "46");
    expect(Array.from(container.querySelectorAll<HTMLSelectElement>("#landing-rider-locality option")).filter(option => option.textContent === "Canals")).toHaveLength(1);
    await select("#landing-rider-locality", JSON.stringify(["46081", "canals"]));
    for (const box of Array.from(container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'))) await act(async () => { box.click(); });
    expect(container.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(false);
  });
  it("no envía sin localidad oficial y sin consentimiento", async () => {
    await render(); await submit(); expect(request).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[role="alert"]')?.textContent).toContain("Selecciona tu provincia");
    await fill(); for (const box of Array.from(container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'))) await act(async () => { box.click(); }); await submit();
    expect(request).toHaveBeenCalledTimes(1); expect(container.querySelector('[role="alert"]')?.textContent).toContain("Acepta");
  });
  it("búsqueda nacional filtra municipios y cambiar provincia invalida selección previa", async () => {
    await render(); await select("#landing-partner-province", "28");
    const search = container.querySelector<HTMLInputElement>("#landing-partner-locality-search")!;
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(search, "Sin coincidencia"); search.dispatchEvent(new Event("input", { bubbles: true })); });
    expect(container.querySelectorAll("#landing-partner-locality option")).toHaveLength(1);
    await select("#landing-partner-province", ""); expect(container.querySelector<HTMLSelectElement>("#landing-partner-locality")?.value).toBe("");
  });
  it("error de localidades no inventa ciudades y permite reintentar", async () => {
    request.mockResolvedValueOnce({ ok: false, json: async () => ({}) }); await render(); expect(container.querySelector('[role="alert"]')).not.toBeNull();
    expect(container.querySelector<HTMLSelectElement>("#landing-partner-province")?.disabled).toBe(true);
    const retry = Array.from(container.querySelectorAll("button")).find(button => button.textContent?.includes("Reintentar"))!;
    await act(async () => retry.click()); expect(container.querySelector<HTMLSelectElement>("#landing-partner-province")?.disabled).toBe(false);
  });
  it.each([{ ok: true, payload: {} }, { ok: false, payload: { message: "Servicio no disponible" } }])("no convierte respuesta incompleta/error en éxito", async scenario => {
    await render(); await fill(); request.mockResolvedValueOnce({ ok: scenario.ok, json: async () => scenario.payload }); await submit();
    expect(container.querySelector('[role="alert"]')).not.toBeNull(); expect(container.textContent).not.toContain("Solicitud recibida");
    expect(container.querySelector<HTMLInputElement>('input[type="email"]')?.value).toBe("qa@example.invalid");
  });
  it("honeypot no realiza POST ni éxito ficticio", async () => {
    await render(); await fill(); const website = container.querySelector<HTMLInputElement>('input[name="website"]')!; website.value = "robot"; await submit();
    expect(request).toHaveBeenCalledTimes(1); expect(container.textContent).not.toContain("Solicitud recibida");
  });
  it("metadata de cada landing es individual y se restaura al salir", async () => {
    await render("partner"); expect(document.title).toContain("Únete como restaurante"); expect(document.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe("https://pikidelivery.com/unete-como-restaurante");
    await render("rider"); expect(document.title).toContain("Repartidores PIKI"); expect(document.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe("https://pikidelivery.com/repartidores");
  });
});
