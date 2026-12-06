// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import RecruitmentLanding from "./RecruitmentLanding";
vi.mock("wouter", () => ({ Link: (props: Record<string, unknown>) => createElement("a", props) }));
const locality = { code: "28079", name: "Madrid", provinceCode: "28", zoneSlug: null, acceptingRiders: true, acceptingPartners: true, priorityRecruitment: false, coverage: "not_operational", coverageCheck: "not_operational", intakeMode: "national_interest", aliases: [] };
const riderLocalities = [["46145", "Xàtiva", "costera"], ["46081", "Canals", "costera"], ["46029", "Algemesí", "algemesi"]].map(([code, name, zoneSlug]) => ({ ...locality, code, name, provinceCode: "46", zoneSlug, coverage: "partial", coverageCheck: "coordinates_required", intakeMode: "operational_area" }));
const areas = { provinces: [{ code: "28", name: "Madrid", localities: [locality] }, { code: "46", name: "Valencia", localities: riderLocalities }] };
const receipt = { lead: { id: "fixture-only", status: "new" }, message: "Solicitud recibida para revisión" };
const onboardingReceipt = { application: { id: "onboarding-fixture", status: "pending_review", applicationCode: "PIKI-R-0123456789ABCDEF01234567", requestedZoneSlug: "costera", contractStatus: "pending_configuration", signatureProvider: "docusign", operationalAccess: false }, message: "Solicitud recibida para revisión. Contrato pendiente de configuración (pending_configuration); no se ha enviado para firma ni habilitado acceso operativo." };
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
async function input(selector: string, value: string) {
  const node = container.querySelector<HTMLInputElement>(selector)!;
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(node, value); node.dispatchEvent(new Event("input", { bubbles: true })); });
}
async function inputLabel(label: string, value: string) {
  const node = Array.from(container.querySelectorAll("label")).find(node => node.textContent === label)!.querySelector<HTMLInputElement>("input")!;
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(node, value); node.dispatchEvent(new Event("input", { bubbles: true })); });
}
async function upload(selector: string, file: File) {
  Object.defineProperty(file, "arrayBuffer", { configurable: true, value: async () => new TextEncoder().encode("document").buffer });
  const node = container.querySelector<HTMLInputElement>(selector)!;
  Object.defineProperty(node, "files", { configurable: true, value: [file] });
  await act(async () => node.dispatchEvent(new Event("change", { bubbles: true })));
}
async function consent() { await act(async () => container.querySelector<HTMLInputElement>('input[type="checkbox"][required]')!.click()); }
async function select(selector: string, value: string) { await act(async () => { const node = container.querySelector<HTMLSelectElement>(selector)!; node.value = value; node.dispatchEvent(new Event("change", { bubbles: true })); }); }
async function fill(target: "partner" | "rider" = "partner") {
  await inputLabel(target === "partner" ? "Nombre del restaurante o comercio" : "Nombre y apellidos", target === "partner" ? "Restaurante Fixture" : "Persona Fixture");
  await inputLabel("Email de contacto", "qa@example.invalid"); await inputLabel("Teléfono de contacto", "600000000");
  if (target === "partner") await inputLabel("Dirección del establecimiento", "Calle Fixture 1");
  else {
    await inputLabel("DNI o NIE", "X1234567L"); await inputLabel("Número de Seguridad Social", "281234567890");
    await inputLabel("Disponibilidad o comentarios adicionales (opcional)", "Tardes");
    await select("#rider-contract-hours", "20");
    for (const day of [7, 6]) await act(async () => container.querySelector<HTMLInputElement>(`input[name="requestedWeekday"][value="${day}"]`)!.click());
    await input("#rider-shift-start", "12:00"); await input("#rider-shift-end", "22:00");
    for (const [key, value] of [["jacket", "L"], ["vest", "XL"], ["helmet", "M"]]) await select(`#rider-size-${key}`, value);
    for (const name of ["identityFront", "identityBack", "drivingLicense"]) await upload(`input[name="${name}"]`, new File(["document"], `${name}.png`, { type: "image/png" }));
  }
  await select(`#landing-${target}-province`, target === "partner" ? "28" : "46"); await select(`#landing-${target}-locality`, JSON.stringify(target === "partner" ? ["28079", null] : ["46145", "costera"]));
  await consent();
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
    await render(target); await fill(target); request.mockResolvedValueOnce({ ok: true, json: async () => target === "partner" ? receipt : onboardingReceipt }); await submit();
    const expectedUrl = `https://api.pikidelivery.com/api/v1/public/${target === "partner" ? "partner-leads" : "rider-onboarding"}`;
    const onboardingCall = request.mock.calls.find(([candidate]) => candidate === expectedUrl);
    expect(onboardingCall).toBeDefined();
    const [url, options] = onboardingCall!; expect(url).toBe(expectedUrl);
    expect(options.method).toBe("POST"); const body = JSON.parse(options.body);
    if (target === "partner") { expect(body).toEqual({ name: "Restaurante Fixture", email: "qa@example.invalid", phone: "600000000", address: "Calle Fixture 1", city: "Madrid", provinceCode: "28", localityCode: "28079", privacyNoticeAccepted: true, website: "" }); expect(body.requestedZoneSlug).toBeUndefined(); }
    else { expect(body).toMatchObject({ name: "Persona Fixture", email: "qa@example.invalid", phone: "600000000", dniNie: "X1234567L", socialSecurityNumber: "281234567890", vehicle: "electric_bike", availability: "Tardes", contractHoursPerWeek: 20, requestedShifts: { weekdays: [6, 7], startTime: "12:00", endTime: "22:00" }, equipmentSizes: { jacket: "L", vest: "XL", helmet: "M" }, safetyDeclarationAccepted: true, city: "Xàtiva", provinceCode: "46", localityCode: "46145", requestedZoneSlug: "costera", privacyNoticeAccepted: true, website: "" }); expect(body.documents).toHaveLength(3); expect(body.documents.map((document: { type: string }) => document.type)).toEqual(["identity_front", "identity_back", "driving_license"]); expect(container.textContent).toContain(onboardingReceipt.message); }
    expect(container.textContent).toContain("Solicitud recibida para revisión");
    expect(container.textContent).toContain(target === "partner" ? "No se ha creado una cuenta" : "Enviar esta solicitud no activa una cuenta"); expect(container.querySelector("form")).toBeNull(); expect(localStorage.length).toBe(0);
  });
  it("no envía sin localidad oficial y sin consentimiento", async () => {
    await render(); await submit(); expect(request).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[role="alert"]')?.textContent).toContain("Selecciona tu provincia");
    await fill(); await consent(); await submit();
    expect(request).toHaveBeenCalledTimes(1); expect(container.querySelector('[role="alert"]')?.textContent).toContain("Acepta");
  });
  it("búsqueda nacional filtra municipios y cambiar provincia invalida selección previa", async () => {
    await render(); await select("#landing-partner-province", "28");
    const search = container.querySelector<HTMLInputElement>("#landing-partner-locality-search")!;
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(search, "Sin coincidencia"); search.dispatchEvent(new Event("input", { bubbles: true })); });
    expect(container.querySelectorAll("#landing-partner-locality option")).toHaveLength(1);
    await select("#landing-partner-province", ""); expect(container.querySelector<HTMLSelectElement>("#landing-partner-locality")?.value).toBe("");
  });
  it("solo ofrece los tres municipios operativos a rider y conserva Madrid para partners", async () => {
    await render("rider");
    expect(Array.from(container.querySelectorAll("#landing-rider-province option")).map(option => option.getAttribute("value"))).toEqual(["", "46"]);
    await select("#landing-rider-province", "46");
    expect(Array.from(container.querySelectorAll("#landing-rider-locality option")).slice(1).map(option => option.textContent)).toEqual(["Xàtiva", "Canals", "Algemesí"]);
    expect(container.textContent).not.toContain("Otros municipios pueden enviar");
    await render("partner"); await select("#landing-partner-province", "28");
    expect(container.querySelector(`#landing-partner-locality option[value='["28079",null]']`)).not.toBeNull();
  });
  it("catálogo con zona no soportada no inventa un fallback ni permite POST de rider", async () => {
    request.mockResolvedValueOnce({ ok: true, json: async () => ({ provinces: [areas.provinces[0]] }) });
    await render("rider");
    expect(container.querySelectorAll("#landing-rider-province option")).toHaveLength(1);
    expect(container.querySelectorAll("#landing-rider-locality option")).toHaveLength(1);
    expect(container.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(true);
    await select("#landing-rider-province", "28"); await select("#landing-rider-locality", JSON.stringify(["28079", null]));
    await submit(); expect(request).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[role="alert"]')?.textContent).toContain("Selecciona tu provincia");
    expect(container.querySelector("form")).not.toBeNull();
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

  it("muestra jornada, turnos y tallas solo en la solicitud completa de rider", async () => {
    await render("partner"); expect(container.querySelector("#rider-contract-hours")).toBeNull();
    await render("rider");
    expect(container.textContent).toContain("Zonas operativas: Xàtiva, Canals y Algemesí");
    expect(Array.from(container.querySelectorAll("#rider-contract-hours option")).map(option => option.getAttribute("value"))).toEqual(["", "12", "20", "30", "40"]);
    expect(container.querySelectorAll('input[name="requestedWeekday"]')).toHaveLength(7);
    for (const key of ["jacket", "vest", "helmet"]) {
      expect(Array.from(container.querySelectorAll(`#rider-size-${key} option`)).map(option => option.getAttribute("value"))).toEqual(["", "XXS", "XS", "S", "M", "L", "XL", "XXL", "3XL"]);
      expect(container.querySelector<HTMLSelectElement>(`#rider-size-${key}`)?.required).toBe(true);
    }
    expect(container.textContent).toContain("El backend cifra la documentación y el número de Seguridad Social");
    expect(container.textContent).not.toContain("Se escanean");
    expect(container.textContent).toContain("El contrato firmado, la documentación y el alta en Seguridad Social deben verificarse");
  });
  it("envía una preferencia de 12 h en fin de semana sin afirmar turnos adjudicados", async () => {
    await render("rider"); await fill("rider"); await select("#rider-contract-hours", "12");
    await input("#rider-shift-start", "16:00"); request.mockResolvedValueOnce({ ok: true, json: async () => receipt }); await submit();
    const body = JSON.parse(request.mock.calls[1][1].body);
    expect(body).toMatchObject({ contractHoursPerWeek: 12, requestedShifts: { weekdays: [6, 7], startTime: "16:00", endTime: "22:00" } });
    expect(container.textContent).toContain("cuando el servicio de contratación esté configurado");
    expect(container.textContent).toContain("Alta en Seguridad Social pendiente de verificación");
    expect(container.textContent).toContain("La firma por sí sola no permite conectarse ni recibir pedidos");
  });
  it("envía turno nocturno de 12 h solicitado entre semana sin restricciones inventadas", async () => {
    await render("rider"); await fill("rider"); await select("#rider-contract-hours", "12");
    for (const day of [6, 7, 1]) await act(async () => container.querySelector<HTMLInputElement>(`input[name="requestedWeekday"][value="${day}"]`)!.click());
    await input("#rider-shift-start", "22:00"); await input("#rider-shift-end", "02:00");
    expect(container.textContent).toContain("el turno termina al día siguiente");
    expect(container.textContent).not.toContain("dentro del mismo día");
    request.mockResolvedValueOnce({ ok: true, json: async () => onboardingReceipt }); await submit();
    expect(JSON.parse(request.mock.calls[1][1].body)).toMatchObject({ contractHoursPerWeek: 12, requestedShifts: { weekdays: [1], startTime: "22:00", endTime: "02:00" } });
    expect(container.textContent).toContain(onboardingReceipt.message); expect(container.querySelector("form")).toBeNull();
  });
  it.each([["", "22:00"], ["12:00", "12:00"]])("no envía horario inválido/igual %s–%s y conserva datos/documentos", async (start, end) => {
    await render("rider"); await fill("rider"); await input("#rider-shift-start", start); await input("#rider-shift-end", end); await submit();
    expect(request).toHaveBeenCalledTimes(1); expect(container.querySelector('[role="alert"]')?.textContent).toContain("hora de fin");
    expect(container.querySelector<HTMLInputElement>('input[type="email"]')?.value).toBe("qa@example.invalid");
    expect(container.querySelector<HTMLInputElement>('input[name="identityFront"]')?.files?.[0].name).toBe("identityFront.png");
  });
  it("no envía sin ningún día seleccionado", async () => {
    await render("rider"); await fill("rider");
    for (const day of [6, 7]) await act(async () => container.querySelector<HTMLInputElement>(`input[name="requestedWeekday"][value="${day}"]`)!.click());
    await submit(); expect(request).toHaveBeenCalledTimes(1); expect(container.querySelector('[role="alert"]')?.textContent).toContain("al menos un día");
  });
  it("no envía sin una talla y conserva la jornada elegida", async () => {
    await render("rider"); await fill("rider"); await select("#rider-size-helmet", ""); await submit();
    expect(request).toHaveBeenCalledTimes(1); expect(container.querySelector('[role="alert"]')?.textContent).toContain("talla válida");
    expect(container.querySelector<HTMLSelectElement>("#rider-contract-hours")?.value).toBe("20");
  });
  it("muestra un error de archivo inválido antes de hacer POST", async () => {
    await render("rider"); await fill("rider"); await upload('input[name="identityFront"]', new File(["bad"], "bad.txt", { type: "text/plain" })); await submit();
    expect(request).toHaveBeenCalledTimes(1); expect(container.querySelector('[role="alert"]')?.textContent).toContain("PDF, JPG o PNG");
    expect(container.querySelector("form")).not.toBeNull(); expect(localStorage.length).toBe(0);
  });
  it.each([{ ok: true, payload: {} }, { ok: true, payload: { application: { ...onboardingReceipt.application, id: "" }, message: "Solicitud recibida" } }, { ok: false, payload: { message: "Ya existe una solicitud activa." } }])("onboarding fallido no borra NSS ni turnos ni muestra éxito", async scenario => {
    await render("rider"); await fill("rider"); request.mockResolvedValueOnce({ ok: scenario.ok, json: async () => scenario.payload }); await submit();
    expect(container.querySelector('[role="alert"]')).not.toBeNull(); expect(container.textContent).not.toContain("Solicitud recibida");
    expect(container.querySelector<HTMLSelectElement>("#rider-size-jacket")?.value).toBe("L");
    expect(container.querySelector<HTMLInputElement>("#rider-shift-start")?.value).toBe("12:00");
    expect(Array.from(container.querySelectorAll("label")).find(label => label.textContent === "Número de Seguridad Social")?.querySelector("input")?.value).toBe("281234567890");
    expect(localStorage.length).toBe(0);
  });
  it("bloquea un segundo envío síncrono y deshabilita campos mientras está pendiente", async () => {
    await render("rider"); await fill("rider");
    let resolve!: (value: unknown) => void;
    request.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
    await act(async () => {
      const node = container.querySelector("form")!;
      node.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      node.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      await new Promise(done => setTimeout(done, 20));
    });
    expect(request).toHaveBeenCalledTimes(2); expect(container.querySelector<HTMLFieldSetElement>("form > fieldset")?.disabled).toBe(true);
    await act(async () => resolve({ ok: true, json: async () => receipt }));
    expect(container.querySelector("form")).toBeNull();
  });
});
