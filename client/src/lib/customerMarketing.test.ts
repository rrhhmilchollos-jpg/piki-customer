// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { attributionSurveyBody, newsletterBody, postOrderSurveyContext, submitAttributionSurvey, submitCustomerNewsletter } from "./customerMarketing";
import { COOKIE_CONSENT_EVENT, COOKIE_CONSENT_KEY, optionalCookiesAccepted } from "./cookiePreferences";

const id = "0123456789abcdef01234567";
const message = "Solicitud recibida. Si procede, recibirás un correo para confirmar. La suscripción no se activa sin confirmación. Si no llega, contacta con support@pikidelivery.com.";
let request: ReturnType<typeof vi.fn>;
const reply = (status: number, body: unknown) => ({ status, json: async () => body });
beforeEach(() => { localStorage.clear(); sessionStorage.clear(); request = vi.fn(); vi.stubGlobal("fetch", request); });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });
const signal = () => new AbortController().signal;

describe("contrato marketing y consentimiento explícito", () => {
  it("deduplica, preserva los canales exactos y añade Otro únicamente si se escribe", () => {
    expect(attributionSurveyBody({ channels: ["google", "google", "tiktok"], city: " Xàtiva ", zone: " centro ", other: " prensa " })).toEqual({ channels: ["google", "tiktok", "other"], city: "Xàtiva", zone: "centro", other: "prensa" });
  });
  it("acepta solo texto Otro, sin checkbox ni canal prefijado", () => {
    expect(attributionSurveyBody({ channels: [], other: " Una feria " })).toEqual({ channels: ["other"], other: "Una feria" });
  });
  it.each([{ channels: [] }, { channels: [], other: "   " }, { channels: ["fake"] }, { channels: ["other"], other: "x".repeat(201) }, { channels: ["google"], city: "x".repeat(81) }, { channels: ["google"], zone: "x".repeat(81) }, { channels: ["google"], orderId: "PUBLIC-CODE" }])("rechaza payload inválido sin POST: %j", async value => {
    await expect(submitAttributionSurvey(value as Parameters<typeof submitAttributionSurvey>[0], signal())).rejects.toThrow(); expect(request).not.toHaveBeenCalled();
  });
  it("normaliza correo y exige consent true independiente de cookies", () => {
    localStorage.setItem(COOKIE_CONSENT_KEY, "accepted");
    expect(newsletterBody(" QA@Example.Invalid ", true, { city: " Xàtiva " })).toEqual({ email: "qa@example.invalid", consent: true, city: "Xàtiva" });
    expect(() => newsletterBody("qa@example.invalid", false)).toThrow("Acepta");
    expect(() => newsletterBody("qa@example.invalid", "true" as unknown as boolean)).toThrow("Acepta");
  });
  it.each(["bad", "a@b", " a b@c.es ", "a".repeat(255) + "@b.es"])("no envía newsletter con correo inválido: %s", async email => {
    await expect(submitCustomerNewsletter(email, true, {}, signal())).rejects.toThrow("válido"); expect(request).not.toHaveBeenCalled();
  });
  it("envía POST newsletter sin sesión, sin tracking ni evidencias inyectables", async () => {
    localStorage.setItem("piki-customer-session", "do-not-send"); request.mockResolvedValueOnce(reply(200, { ok: true, message }));
    expect(await submitCustomerNewsletter(" QA@Example.Invalid ", true, { city: "Xàtiva" }, signal())).toBe(message);
    const [url, options] = request.mock.calls[0]; expect(url).toMatch(/\/api\/v1\/public\/newsletter$/);
    expect(options.credentials).toBe("omit"); expect(options.headers).not.toHaveProperty("X-PIKI-Session"); expect(options.method).toBe("POST");
    expect(JSON.parse(options.body)).toEqual({ email: "qa@example.invalid", consent: true, city: "Xàtiva" }); expect(localStorage.length).toBe(1);
  });
  it("encuesta sin pedido no envía sesión y responde solo al recibo 201 ok true", async () => {
    request.mockResolvedValueOnce(reply(201, { ok: true })); expect(await submitAttributionSurvey({ channels: ["google"] }, signal())).toContain("recibido");
    expect(request.mock.calls[0][1].credentials).toBe("omit"); expect(JSON.parse(request.mock.calls[0][1].body)).toEqual({ channels: ["google"] });
  });
  it("encuesta del pedido conserva transporte Customer existente y no códigos públicos", async () => {
    localStorage.setItem("piki-customer-session", "fixture-session"); sessionStorage.setItem("manus-cookie", "app_session_id=fixture-bearer");
    request.mockResolvedValueOnce(reply(201, { ok: true })); await submitAttributionSurvey({ channels: ["friend_family"], orderId: id }, signal());
    const options = request.mock.calls[0][1]; expect(options.credentials).toBe("include"); expect(options.headers["X-PIKI-Session"]).toBe("fixture-session"); expect(options.headers["X-PIKI-Surface"]).toBe("customer"); expect(options.headers.Authorization).toBe("Bearer fixture-bearer");
    expect(JSON.parse(options.body)).toEqual({ channels: ["friend_family"], orderId: id });
  });
  it.each([reply(200, { ok: true }), reply(201, { ok: false }), reply(201, null), reply(201, { success: true }), reply(503, { ok: true })])("no anuncia encuesta recibida con status/body incorrectos: %j", async response => {
    request.mockResolvedValueOnce(response); await expect(submitAttributionSurvey({ channels: ["google"] }, signal())).rejects.toThrow("confirmar");
  });
  it.each([reply(201, { ok: true, message }), reply(200, { ok: false, message }), reply(200, { ok: true }), reply(200, { ok: true, message: " " }), reply(200, { ok: true, message: "x".repeat(1001) }), reply(200, [])])("no anuncia alta con newsletter incompatible: %j", async response => {
    request.mockResolvedValueOnce(response); await expect(submitCustomerNewsletter("qa@example.invalid", true, {}, signal())).rejects.toThrow();
  });
  it.each([401, 403])("auth fallida %s no cambia sesión ni reintenta sin orderId", async status => {
    request.mockResolvedValueOnce(reply(status, { error: "no" })); await expect(submitAttributionSurvey({ channels: ["google"], orderId: id }, signal())).rejects.toThrow("acceso"); expect(request).toHaveBeenCalledTimes(1);
  });
  it("429 comunica espera y no éxito", async () => {
    request.mockResolvedValueOnce(reply(429, { error: "RATE_LIMITED" })); await expect(submitCustomerNewsletter("qa@example.invalid", true, {}, signal())).rejects.toThrow("Espera");
  });
  it("HTML/JSON corrupto no se acepta como recibo", async () => {
    request.mockResolvedValueOnce({ status: 200, json: async () => { throw new Error("html"); } }); await expect(submitCustomerNewsletter("qa@example.invalid", true, {}, signal())).rejects.toThrow("confirmar");
  });
  it("timeout acotado aborta el POST y nunca inventa recepción", async () => {
    vi.useFakeTimers(); request.mockImplementationOnce((_url, init) => new Promise((_resolve, reject) => init.signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")))));
    const pending = expect(submitCustomerNewsletter("qa@example.invalid", true, {}, signal())).rejects.toThrow("demasiado");
    await vi.advanceTimersByTimeAsync(15_000); await pending; expect(request.mock.calls[0][1].signal.aborted).toBe(true);
  });
  it("respuesta tardía incluso tras un fetch que ignora abort no se convierte en éxito", async () => {
    const controller = new AbortController(); let done!: (value: unknown) => void;
    request.mockImplementationOnce(() => new Promise(resolve => { done = resolve; }));
    const pending = expect(submitCustomerNewsletter("qa@example.invalid", true, {}, controller.signal)).rejects.toThrow("Cancelado"); controller.abort(); done(reply(200, { ok: true, message })); await pending;
  });
});

describe("contexto auténtico tras pedido", () => {
  it.each([[null, true], [undefined, true], [{ id: "other-id" }, true], [{ id }, false]])("no muestra encuesta si el pedido no está verificado: %j", (order, verified) => {
    expect(postOrderSurveyContext(id, order as { id: string } | null, verified as boolean, true)).toBeNull();
  });
  it("un invitado verificado ve la encuesta pero no incluye orderId", () => { expect(postOrderSurveyContext(id, { id }, true, false)).toEqual({}); });
  it("identidad Customer y pedido canónico coincidentes permiten asociación, sujeta al servidor", () => { expect(postOrderSurveyContext(id, { id }, true, true)).toEqual({ orderId: id }); });
  it("ni un código público ni una identidad independiente inventan Mongo ObjectId", () => { expect(postOrderSurveyContext("#PUBLIC", { id: "#PUBLIC" }, true, true)).toEqual({}); });
});

describe("cookies opcionales sin suscripción implícita", () => {
  it.each([null, "rejected", "other"])("ausencia/rechazo %s mantiene analítica desactivada", value => {
    if (value) localStorage.setItem(COOKIE_CONSENT_KEY, value); expect(optionalCookiesAccepted()).toBe(false); expect(request).not.toHaveBeenCalled();
  });
  it("solo accepted permite analytics y no provoca POST newsletter", () => { localStorage.setItem(COOKIE_CONSENT_KEY, "accepted"); window.dispatchEvent(new Event(COOKIE_CONSENT_EVENT)); expect(optionalCookiesAccepted()).toBe(true); expect(request).not.toHaveBeenCalled(); });
  it("almacenamiento bloqueado rechaza opcionales de forma segura", () => { vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("Blocked"); }); expect(optionalCookiesAccepted()).toBe(false); });
});
