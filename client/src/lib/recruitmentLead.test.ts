import { afterEach, describe, expect, it, vi } from "vitest";
import {
  RIDER_CONTRACT_HOURS, RIDER_EQUIPMENT_SIZES, recruitmentLeadBody, submitRecruitmentLead,
  type RecruitmentLeadForm, type RiderOnboardingFiles,
} from "./recruitmentLead";
import type { RecruitmentSelection } from "./recruitmentAreas";

const locality: RecruitmentSelection["locality"] = { code: "46145", name: "Xàtiva", provinceCode: "46", zoneSlug: "costera", acceptingRiders: true, acceptingPartners: true, priorityRecruitment: true, coverage: "partial", coverageCheck: "coordinates_required", intakeMode: "operational_area", aliases: [] };
const selection: RecruitmentSelection = { province: { code: "46", name: "Valencia", localities: [locality] }, locality };
const form = (): RecruitmentLeadForm => ({ name: " Persona Fixture ", email: " qa@example.invalid ", phone: " 600000000 ", address: " Calle Fixture 1 ", dniNie: " X1234567L ", socialSecurityNumber: " 461234567890 ", vehicle: "motorcycle", availability: " Fines de semana ", privacyNoticeAccepted: true, contractHoursPerWeek: 20, requestedShifts: { weekdays: [7, 6], startTime: "12:00", endTime: "22:00" }, equipmentSizes: { jacket: "L", vest: "XL", helmet: "M" } });
function file(name = "fixture.png", mime = "image/png", size = 8): File {
  return { name, type: mime, size, arrayBuffer: async () => new TextEncoder().encode("document").buffer } as File;
}
const files = (): RiderOnboardingFiles => ({ identityFront: file("front.png"), identityBack: file("back.png"), drivingLicense: file("license.pdf", "application/pdf") });
const signal = () => new AbortController().signal;
const receipt = { lead: { id: "fixture-only", status: "pending_review" }, message: "Solicitud recibida para revisión" };
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("rider onboarding · contrato público acordado", () => {
  it.each(RIDER_CONTRACT_HOURS)("envía %i horas semanales como número y días ordenados 1=lunes..7=domingo", hours => {
    const value = form(); value.contractHoursPerWeek = hours;
    expect(recruitmentLeadBody("rider", selection, value)).toMatchObject({ name: "Persona Fixture", dniNie: "X1234567L", socialSecurityNumber: "461234567890", requestedZoneSlug: "costera", contractHoursPerWeek: hours, requestedShifts: { weekdays: [6, 7], startTime: "12:00", endTime: "22:00" }, equipmentSizes: { jacket: "L", vest: "XL", helmet: "M" } });
    expect(value.requestedShifts?.weekdays).toEqual([7, 6]);
  });
  it.each(RIDER_EQUIPMENT_SIZES)("admite la talla %s en las tres prendas", size => {
    const value = form(); value.equipmentSizes = { jacket: size, vest: size, helmet: size };
    expect(recruitmentLeadBody("rider", selection, value)).toMatchObject({ equipmentSizes: { jacket: size, vest: size, helmet: size } });
  });
  it.each([undefined, 0, 10, 13, 80, "20"])("rechaza jornada inválida %s", hours => {
    const value = { ...form(), contractHoursPerWeek: hours } as RecruitmentLeadForm;
    expect(() => recruitmentLeadBody("rider", selection, value)).toThrow("jornada");
  });
  it.each([[], [0], [8], [1.5], [1, 1], ["6"]])("rechaza días vacíos, fuera de rango o duplicados: %j", days => {
    const value = form(); value.requestedShifts!.weekdays = days as number[];
    expect(() => recruitmentLeadBody("rider", selection, value)).toThrow("día");
  });
  it.each([["", "22:00"], ["9:00", "22:00"], ["12:00", "24:00"], ["12:60", "22:00"], ["12:00", "12:00"], ["12:00:00", "22:00"], [null, "22:00"], [1200, "22:00"]])("rechaza rango horario inválido/igual %s–%s", (startTime, endTime) => {
    const value = form(); value.requestedShifts = { weekdays: [6, 7], startTime: startTime as string, endTime };
    expect(() => recruitmentLeadBody("rider", selection, value)).toThrow("horario válido");
  });
  it.each([["22:00", "02:00"], ["22:00", "12:00"], ["23:59", "00:00"]])("admite turno nocturno %s–%s incluso con 12 h y lunes solicitado", (startTime, endTime) => {
    const value = form(); value.contractHoursPerWeek = 12; value.requestedShifts = { weekdays: [1], startTime, endTime };
    expect(recruitmentLeadBody("rider", selection, value)).toMatchObject({ contractHoursPerWeek: 12, requestedShifts: { weekdays: [1], startTime, endTime } });
  });
  it.each(RIDER_CONTRACT_HOURS)("admite %i h cualquier día entre semana sin regla especial de fin de semana", hours => {
    const value = form(); value.contractHoursPerWeek = hours; value.requestedShifts!.weekdays = [1, 3, 5];
    expect(recruitmentLeadBody("rider", selection, value)).toMatchObject({ contractHoursPerWeek: hours, requestedShifts: { weekdays: [1, 3, 5] } });
  });
  it.each(["", "4XL", "m", "MEDIUM"])("rechaza talla inválida %s", size => {
    const value = form(); value.equipmentSizes!.helmet = size as "M";
    expect(() => recruitmentLeadBody("rider", selection, value)).toThrow("talla válida");
  });
  it("no envía campos de riders a partner-leads", () => {
    expect(recruitmentLeadBody("partner", selection, form())).toEqual({ name: "Persona Fixture", email: "qa@example.invalid", phone: "600000000", address: "Calle Fixture 1", city: "Xàtiva", provinceCode: "46", localityCode: "46145", requestedZoneSlug: "costera", privacyNoticeAccepted: true, website: "" });
  });
  it("no admite falta de consentimiento, vehículo ficticio ni municipio ajeno", () => {
    expect(() => recruitmentLeadBody("rider", selection, { ...form(), privacyNoticeAccepted: false })).toThrow("privacidad");
    expect(() => recruitmentLeadBody("rider", selection, { ...form(), vehicle: "helicopter" })).toThrow("vehículo válido");
    expect(() => recruitmentLeadBody("rider", { ...selection, locality: { ...locality, provinceCode: "28" } }, form())).toThrow("localidad válida");
  });
});

describe("rider onboarding · envío y errores sin efectos remotos", () => {
  it("usa solo el endpoint existente y preserva documento base64 y digest para el cifrado backend", async () => {
    const request = vi.fn().mockResolvedValue({ ok: true, json: async () => receipt }); vi.stubGlobal("fetch", request);
    const accepted = await submitRecruitmentLead("rider", selection, form(), signal(), files());
    expect(accepted).toEqual(receipt); expect(request).toHaveBeenCalledOnce();
    const [url, options] = request.mock.calls[0];
    expect(url).toBe("https://api.pikidelivery.com/api/v1/public/rider-onboarding"); expect(options.credentials).toBe("omit");
    const body = JSON.parse(options.body);
    expect(body.documents).toHaveLength(3);
    expect(body.documents.map((item: { type: string }) => item.type)).toEqual(["identity_front", "identity_back", "driving_license"]);
    expect(body.documents[0]).toMatchObject({ fileName: "front.png", mimeType: "image/png", sizeBytes: 8, contentBase64: "ZG9jdW1lbnQ=" });
    expect(body.documents[0].sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(body).not.toHaveProperty("ssRegistered"); expect(body).not.toHaveProperty("accountActive");
  });
  it("integra fetch, envío nocturno y application real DocuSign sin perder el mensaje pending_configuration", async () => {
    const application = { id: "onboarding-fixture", status: "pending_review", applicationCode: "PIKI-R-0123456789ABCDEF01234567", requestedZoneSlug: "costera", contractStatus: "pending_configuration", signatureProvider: "docusign", operationalAccess: false };
    const message = "Solicitud recibida. Contrato pendiente de configuración (pending_configuration); no se ha enviado para firma ni habilitado el acceso operativo.";
    const request = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ application, message }) }); vi.stubGlobal("fetch", request);
    const value = form(); value.contractHoursPerWeek = 12; value.requestedShifts = { weekdays: [1], startTime: "22:00", endTime: "02:00" };
    await expect(submitRecruitmentLead("rider", selection, value, signal(), files())).resolves.toEqual({ lead: { id: application.id, status: application.status, applicationCode: application.applicationCode }, message });
    expect(request).toHaveBeenCalledOnce();
    expect(JSON.parse(request.mock.calls[0][1].body)).toMatchObject({ requestedZoneSlug: "costera", contractHoursPerWeek: 12, requestedShifts: { weekdays: [1], startTime: "22:00", endTime: "02:00" } });
  });
  it.each(["identityFront", "identityBack", "drivingLicense"] as const)("no hace POST sin documento %s", async key => {
    const request = vi.fn(); vi.stubGlobal("fetch", request); const documents = files(); documents[key] = null;
    await expect(submitRecruitmentLead("rider", selection, form(), signal(), documents)).rejects.toThrow("Adjunta"); expect(request).not.toHaveBeenCalled();
  });
  it.each([["text/plain", 8], ["image/png", 0], ["image/png", 2_500_001]])("rechaza documento de tipo/tamaño %s/%i antes de POST", async (mime, size) => {
    const request = vi.fn(); vi.stubGlobal("fetch", request);
    await expect(submitRecruitmentLead("rider", selection, form(), signal(), { ...files(), identityFront: file("bad.txt", mime, size) })).rejects.toThrow("2,5 MB"); expect(request).not.toHaveBeenCalled();
  });
  it.each([
    { ok: false, payload: { message: "Ya existe una solicitud activa con este correo." }, expected: "Ya existe" },
    { ok: false, payload: { error: "INVALID_REQUESTED_SHIFTS" }, expected: "INVALID_REQUESTED_SHIFTS" },
    { ok: true, payload: {}, expected: "confirmar la recepción" },
    { ok: true, payload: { application: { id: "invalid", status: "pending_review", applicationCode: "invalid" }, message: "Solicitud recibida" }, expected: "confirmar la recepción" },
    { ok: true, payload: { application: null, message: "Solicitud recibida" }, expected: "confirmar la recepción" },
  ])("preserva rechazo/duplicado y no inventa éxito: $expected", async ({ ok, payload, expected }) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok, json: async () => payload }));
    await expect(submitRecruitmentLead("rider", selection, form(), signal(), files())).rejects.toThrow(expected);
  });
  it("explica fallo de conexión sin convertirlo en recepción", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await expect(submitRecruitmentLead("rider", selection, form(), signal(), files())).rejects.toThrow("Tus datos siguen en el formulario");
  });
  it("no envía si se desmonta/cancela antes de leer los archivos", async () => {
    const request = vi.fn(); vi.stubGlobal("fetch", request); const controller = new AbortController(); controller.abort();
    await expect(submitRecruitmentLead("rider", selection, form(), controller.signal, files())).rejects.toMatchObject({ name: "AbortError" }); expect(request).not.toHaveBeenCalled();
  });
  it("convierte timeout en un error reintentable y conserva el estado del formulario", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", vi.fn((_url, options) => new Promise((_resolve, reject) => options.signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true }))));
    const pending = submitRecruitmentLead("partner", selection, form(), signal());
    const rejection = expect(pending).rejects.toThrow("ha tardado demasiado");
    await vi.advanceTimersByTimeAsync(15_000); await rejection;
  });
});
