import { afterEach, describe, expect, it, vi } from "vitest";
import { expansionAddressCandidate, expansionMunicipality, isExpansionRestaurantOpen, parseExpansionResponse, resolveExpansion, submitExpansionDemand, validExpansionContact, type ExpansionResolution } from "./expansion";
import type { Restaurant } from "../../../server/catalog";
const resolution: ExpansionResolution = { resolutionToken: "signed-fixture", postalCode: "46800", city: "Xàtiva", province: "Valencia/València", localityCode: "46145", label: "46800 · Xàtiva", precision: "postal", coverage: "address_required", latitude: 38.99, longitude: -.52 };
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
describe("expansión · contrato y separación de reparto", () => {
  it("un CP con centroide jamás produce un punto de entrega", () => {
    expect(expansionMunicipality(resolution)).toEqual({ name: "Xàtiva", province: "Valencia/València", code: "46145" });
    expect(expansionAddressCandidate(resolution)).toBeNull();
    expect(expansionAddressCandidate({ ...resolution, precision: "municipality", coverage: "covered" })).toBeNull();
  });
  it("sólo una dirección puntual cubierta entrega candidato sin confirmar", () => {
    expect(expansionAddressCandidate({ ...resolution, precision: "address", coverage: "covered" })).toEqual({ latitude: 38.99, longitude: -.52 });
    expect(expansionAddressCandidate({ ...resolution, precision: "address", coverage: "not_covered" })).toBeNull();
    expect(expansionAddressCandidate({ ...resolution, precision: "address", coverage: "covered", latitude: NaN })).toBeNull();
  });
  it("acepta resultados vacíos útiles y contratos válidos sin inventar geografía", () => {
    expect(parseExpansionResponse({ results: [], source: "GeoNames", message: "Añade ciudad" })).toEqual({ results: [], source: "GeoNames", message: "Añade ciudad" });
    expect(parseExpansionResponse({ results: [resolution], source: "fixture" }).results).toEqual([resolution]);
  });
  it.each([{ ...resolution, postalCode: "00000" }, { ...resolution, city: "" }, { ...resolution, coverage: "soon" }, { ...resolution, resolutionToken: "" }, { ...resolution, localityCode: "inventada" }])("rechaza una resolución incompleta o no contractual", invalid => {
    expect(() => parseExpansionResponse({ results: [invalid], source: "fixture" })).toThrow();
  });
  it("exige señales positivas de apertura runtime, no lifecycle available ni horas inventadas", () => {
    const open = { isOpen: true, withinHours: true, canOrder: true, availabilityStatus: "available", onboardingStatus: "approved", menu: [{}] } as Restaurant;
    expect(isExpansionRestaurantOpen(open)).toBe(true);
    for (const change of [{ isOpen: false }, { withinHours: false }, { canOrder: false }, { isOpen: undefined }, { withinHours: undefined }, { canOrder: undefined }, { availabilityStatus: "coming_soon" }, { menu: [] }]) expect(isExpansionRestaurantOpen({ ...open, ...change } as Restaurant)).toBe(false);
  });
  it.each(["qa@example.invalid", "+34 600 000 000", "0034 900 000 000", "700000000", "800000000"])("valida contacto español/email %s", contact => expect(validExpansionContact(contact)).toBe(true));
  it.each(["", "nombre", "a@b", "+33 600000000", "123456789", "a b@example.invalid", "a".repeat(255)])("rechaza contacto %s", contact => expect(validExpansionContact(contact)).toBe(false));
  it("resuelve únicamente al endpoint del contrato y conserva señal cancelable", async () => {
    const request = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ results: [resolution], source: "fixture" }) }); vi.stubGlobal("fetch", request);
    const controller = new AbortController();
    await resolveExpansion(" 46800 ", controller.signal);
    expect(request.mock.calls[0][0]).toBe("https://api.pikidelivery.com/api/v1/public/expansion/resolve?q=46800");
    expect(request.mock.calls[0][1]).toMatchObject({ cache: "no-store", credentials: "omit" });
    expect(request.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
  });
  it("lista espera envía sólo token firmado, contacto, consentimiento y honeypot", async () => {
    const request = vi.fn().mockResolvedValue({ status: 202, json: async () => ({ accepted: true, message: "Solicitud recibida" }) }); vi.stubGlobal("fetch", request);
    const message = await submitExpansionDemand({ ...resolution, coverage: "not_covered" }, " qa@example.invalid ", true, "", new AbortController().signal);
    expect(message).toBe("Solicitud recibida");
    expect(request.mock.calls[0][0]).toBe("https://api.pikidelivery.com/api/v1/public/expansion/demand");
    expect(JSON.parse(request.mock.calls[0][1].body)).toEqual({ resolutionToken: "signed-fixture", contact: "qa@example.invalid", privacyNoticeAccepted: true, website: "" });
  });
  it("rechaza captación en zona activa y no envía sin consentimiento o con honeypot", async () => {
    const request = vi.fn(); vi.stubGlobal("fetch", request);
    await expect(submitExpansionDemand(resolution, "qa@example.invalid", true, "", new AbortController().signal)).rejects.toThrow("explorar");
    await expect(submitExpansionDemand({ ...resolution, coverage: "not_covered" }, "qa@example.invalid", false, "", new AbortController().signal)).rejects.toThrow("Acepta");
    await expect(submitExpansionDemand({ ...resolution, coverage: "not_covered" }, "qa@example.invalid", true, "robot", new AbortController().signal)).rejects.toThrow();
    expect(request).not.toHaveBeenCalled();
  });
  it.each([[200, { accepted: true, message: "ok" }], [202, {}], [500, { accepted: true, message: "ok" }], [202, { accepted: false, message: "ok" }]])("no convierte respuesta incompleta o error %s en éxito", async (status, payload) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ status, json: async () => payload }));
    await expect(submitExpansionDemand({ ...resolution, coverage: "not_covered" }, "qa@example.invalid", true, "", new AbortController().signal)).rejects.toThrow("confirmar");
  });
});
