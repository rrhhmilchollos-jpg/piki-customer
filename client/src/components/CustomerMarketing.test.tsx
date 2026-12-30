// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AttributionSurvey, CustomerHelpLink, CustomerMarketingFooter, CustomerNewsletter, PostOrderAttributionSurvey } from "./CustomerMarketing";
import CookieConsent from "./CookieConsent";
import { CUSTOMER_ACQUISITION_CHANNELS, CUSTOMER_MARKETING_FAQS, CUSTOMER_NEWSLETTER_COPY } from "@shared/customerMarketingContent";

let container: HTMLDivElement; let root: Root; let request: ReturnType<typeof vi.fn>;
const id = "0123456789abcdef01234567";
const receipt = "Solicitud recibida. Si procede, recibirás un correo para confirmar. La suscripción no se activa sin confirmación. Si no llega, contacta con support@pikidelivery.com.";
const reply = (status: number, body: unknown) => ({ status, json: async () => body });
beforeEach(() => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.clear(); sessionStorage.clear(); container = document.createElement("div"); document.body.append(container); root = createRoot(container); request = vi.fn(); vi.stubGlobal("fetch", request);
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
const render = async (element: React.ReactNode) => { await act(async () => root.render(element)); };
async function input(selector: string, value: string) {
  const node = container.querySelector<HTMLInputElement>(selector)!;
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(node, value); node.dispatchEvent(new Event("input", { bubbles: true })); });
}
async function click(selector: string) { await act(async () => container.querySelector<HTMLElement>(selector)!.click()); }
async function submit(selector = "form") { await act(async () => container.querySelector(selector)!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))); }
async function fillNewsletter(consent = true) { await input('input[name="email"]', " QA@Example.Invalid "); if (consent) await click('input[name="consent"]'); }

describe("marketing compacto de Home", () => {
  it("copy exacto, nueve canales, acordeones editoriales actuales cerrados, sin llamadas ni modal", async () => {
    await render(<CustomerMarketingFooter city="Xàtiva" />);
    expect(container.querySelector('[data-customer-newsletter] h2')?.textContent).toBe(CUSTOMER_NEWSLETTER_COPY);
    expect(Array.from(container.querySelectorAll('input[name="channels"]')).map(node => (node as HTMLInputElement).value)).toEqual(CUSTOMER_ACQUISITION_CHANNELS.map(channel => channel.value));
    for (const channel of CUSTOMER_ACQUISITION_CHANNELS) expect(container.textContent).toContain(channel.label);
    expect(CUSTOMER_MARKETING_FAQS).toHaveLength(3);
    expect(container.querySelectorAll("details")).toHaveLength(CUSTOMER_MARKETING_FAQS.length + 1);
    const surveyDisclosure = container.querySelector<HTMLDetailsElement>('[data-customer-survey="home"] details');
    expect(surveyDisclosure?.open).toBe(false);
    expect(surveyDisclosure?.querySelector('summary [role="heading"]')?.textContent).toBe("¿Cómo nos has conocido?");
    expect(surveyDisclosure?.querySelector('summary [role="heading"]')?.getAttribute("aria-level")).toBe("2");
    for (const faq of CUSTOMER_MARKETING_FAQS) { expect(container.textContent).toContain(faq.question); expect(container.textContent).toContain(faq.answer); } expect(container.querySelectorAll("details[open]")).toHaveLength(0);
    expect(container.querySelectorAll('input[type="checkbox"]:checked')).toHaveLength(0); expect(container.querySelector('[role="dialog"]')).toBeNull(); expect(request).not.toHaveBeenCalled();
  });
  it("Otro es opcional, limitado a 200, y casillas independientes permiten selección múltiple", async () => {
    await render(<AttributionSurvey />); expect(container.querySelector('input[name="other"]')?.getAttribute("maxlength")).toBe("200"); expect(container.querySelector('input[name="other"]')?.hasAttribute("required")).toBe(false);
    await click('input[value="google"]'); await click('input[value="tiktok"]'); expect(container.querySelectorAll('input[name="channels"]:checked')).toHaveLength(2);
    await click('input[value="google"]'); expect(container.querySelectorAll('input[name="channels"]:checked')).toHaveLength(1);
  });
  it("la encuesta pospedido conserva su encabezado y formulario visible, sin disclosure Home", async () => {
    await render(<AttributionSurvey placement="post-order" />);
    expect(container.querySelector(".customer-survey-disclosure")).toBeNull();
    expect(container.querySelector("h2")?.textContent).toBe("¿Cómo nos has conocido?");
    expect(container.querySelector("form")).not.toBeNull();
  });
  it("encuesta vacía comunica error recuperable sin POST", async () => {
    await render(<AttributionSurvey />); await submit(); expect(request).not.toHaveBeenCalled(); expect(container.querySelector('[role="alert"]')?.textContent).toContain("Selecciona");
  });
  it("envía varias casillas y Otra fuente reales en un único POST y muestra recepción honesta", async () => {
    await render(<AttributionSurvey city="Xàtiva" zone="centro" />); await click('input[value="google"]'); await click('input[value="friend_family"]'); await input('input[name="other"]', " Feria local "); request.mockResolvedValueOnce(reply(201, { ok: true })); await submit();
    expect(JSON.parse(request.mock.calls[0][1].body)).toEqual({ channels: ["google", "friend_family", "other"], other: "Feria local", city: "Xàtiva", zone: "centro" });
    expect(container.querySelector('[role="status"]')?.textContent).toBe("Gracias. Hemos recibido tu respuesta."); expect(container.querySelector("form")).toBeNull();
  });
  it("solo Otro también es una respuesta válida", async () => {
    await render(<AttributionSurvey />); await input('input[name="other"]', "Una feria"); request.mockResolvedValueOnce(reply(201, { ok: true })); await submit(); expect(JSON.parse(request.mock.calls[0][1].body)).toEqual({ channels: ["other"], other: "Una feria" });
  });
  it("errores de encuesta conservan casillas/texto y permiten reintentar sin falso éxito", async () => {
    await render(<AttributionSurvey />); await click('input[value="instagram"]'); await input('input[name="other"]', "Evento"); request.mockResolvedValueOnce(reply(503, { ok: false })); await submit();
    expect(container.querySelector('[role="status"]')).toBeNull(); expect(container.querySelector('[role="alert"]')).not.toBeNull(); expect(container.querySelector<HTMLInputElement>('input[value="instagram"]')?.checked).toBe(true); expect(container.querySelector<HTMLInputElement>('input[name="other"]')?.value).toBe("Evento");
    request.mockResolvedValueOnce(reply(201, { ok: true })); await submit(); expect(container.querySelector('[role="alert"]')).toBeNull(); expect(container.querySelector('[role="status"]')).not.toBeNull();
  });
  it("newsletter requiere checkbox sin marcar y enlace a política real", async () => {
    await render(<CustomerNewsletter />); const checkbox = container.querySelector<HTMLInputElement>('input[name="consent"]')!;
    expect(checkbox.checked).toBe(false); expect(checkbox.required).toBe(true); expect(container.querySelector('a[href="/legal/privacidad"]')).not.toBeNull();
    await fillNewsletter(false); await submit(); expect(request).not.toHaveBeenCalled(); expect(container.querySelector('[role="alert"]')?.textContent).toContain("Acepta");
  });
  it("validación programática impide enviar email inválido incluso omitiendo validación nativa", async () => {
    await render(<CustomerNewsletter />); await input('input[name="email"]', "bad"); await click('input[name="consent"]'); await submit(); expect(request).not.toHaveBeenCalled(); expect(container.textContent).toContain("válido");
  });
  it("newsletter muestra loading y bloquea dobles submit mientras espera el POST", async () => {
    await render(<CustomerNewsletter city="Xàtiva" />); await fillNewsletter(); let complete!: (value: unknown) => void; request.mockImplementationOnce(() => new Promise(resolve => { complete = resolve; }));
    await submit(); expect(container.querySelector('form')?.getAttribute("aria-busy")).toBe("true"); expect(container.querySelector<HTMLFieldSetElement>("fieldset")?.disabled).toBe(true); expect(container.textContent).toContain("Enviando…");
    await submit(); expect(request).toHaveBeenCalledTimes(1); await act(async () => complete(reply(200, { ok: true, message: receipt })));
    expect(container.querySelector('[role="status"]')?.textContent).toBe(receipt); expect(container.textContent).not.toContain("ya estás suscrito"); expect(container.querySelector("form")).toBeNull(); expect(localStorage.length).toBe(0);
  });
  it.each([reply(503, { ok: false }), reply(200, { ok: true }), reply(200, { ok: false, message: "welcome" }), reply(429, { error: "RATE_LIMITED" })])("newsletter no finge éxito en errores/recibos incompatibles %j", async response => {
    await render(<CustomerNewsletter />); await fillNewsletter(); request.mockResolvedValueOnce(response); await submit(); expect(container.querySelector('[role="status"]')).toBeNull(); expect(container.querySelector('[role="alert"]')).not.toBeNull(); expect(container.querySelector<HTMLInputElement>('input[name="email"]')?.value).toBe("QA@Example.Invalid"); expect(container.querySelector<HTMLInputElement>('input[name="consent"]')?.checked).toBe(true); expect(container.querySelector<HTMLFieldSetElement>("fieldset")?.disabled).toBe(false);
  });
  it("error de red conserva formulario y luego permite recepción pendiente real", async () => {
    await render(<CustomerNewsletter />); await fillNewsletter(); request.mockRejectedValueOnce(new TypeError("Red bloqueada")); await submit(); expect(container.textContent).toContain("Red bloqueada"); expect(container.querySelector('[role="status"]')).toBeNull();
    request.mockResolvedValueOnce(reply(200, { ok: true, message: receipt })); await submit(); expect(container.querySelector('[role="alert"]')).toBeNull(); expect(container.textContent).toContain("no se activa sin confirmación");
  });
  it("desmontar aborta la solicitud y no acepta el recibo tardío", async () => {
    await render(<CustomerNewsletter />); await fillNewsletter(); let complete!: (value: unknown) => void; request.mockImplementationOnce(() => new Promise(resolve => { complete = resolve; })); await submit(); const signal = request.mock.calls[0][1].signal;
    await render(<p>Otra pantalla</p>); expect(signal.aborted).toBe(true); await act(async () => complete(reply(200, { ok: true, message: receipt }))); expect(container.textContent).toBe("Otra pantalla");
  });
  it("texto de recibo se escapa como texto, nunca HTML ejecutable", async () => {
    await render(<CustomerNewsletter />); await fillNewsletter(); request.mockResolvedValueOnce(reply(200, { ok: true, message: '<img src="x" onerror="alert(1)">' })); await submit(); expect(container.querySelector("img")).toBeNull(); expect(container.textContent).toContain("<img");
  });
  it.each(["Aceptar", "Rechazar"])("%s cookies no marca newsletter, no hace POST y elimina una única barra", async label => {
    await render(<><CustomerMarketingFooter /><CookieConsent /></>); const buttons = Array.from(container.querySelectorAll("button")); await act(async () => buttons.find(button => button.textContent === label)!.click());
    expect(container.querySelector("aside")).toBeNull(); expect(container.querySelector<HTMLInputElement>('input[name="consent"]')?.checked).toBe(false); expect(request).not.toHaveBeenCalled();
  });
  it("soporte reutiliza el teléfono real sin popup ni formulario ficticio", async () => {
    await render(<CustomerHelpLink />); expect(container.querySelector("a")?.getAttribute("href")).toBe("tel:+34634038662"); expect(container.querySelector('[role="dialog"]')).toBeNull(); expect(request).not.toHaveBeenCalled();
  });
});

describe("encuesta solamente tras confirmación auténtica", () => {
  it.each([[undefined, true], [null, true], [{ id: "other" }, true], [{ id }, false]])("pedido no corroborado %j no renderiza encuesta", async (order, verified) => {
    await render(<PostOrderAttributionSurvey expectedOrderId={id} order={order as { id: string } | undefined} fulfillmentVerified={verified as boolean} authenticated />); expect(container.innerHTML).toBe(""); expect(request).not.toHaveBeenCalled();
  });
  it("invitado con pedido verificado puede responder pero no asociar orderId", async () => {
    await render(<PostOrderAttributionSurvey expectedOrderId={id} order={{ id }} fulfillmentVerified authenticated={false} />); await click('input[value="youtube"]'); request.mockResolvedValueOnce(reply(201, { ok: true })); await submit(); expect(JSON.parse(request.mock.calls[0][1].body)).toEqual({ channels: ["youtube"] }); expect(request.mock.calls[0][1].credentials).toBe("omit");
  });
  it("Customer con consulta de su pedido verificada usa orderId y credenciales existentes", async () => {
    await render(<PostOrderAttributionSurvey expectedOrderId={id} order={{ id }} fulfillmentVerified authenticated />); await click('input[value="restaurant_poster"]'); request.mockResolvedValueOnce(reply(201, { ok: true })); await submit(); expect(JSON.parse(request.mock.calls[0][1].body)).toEqual({ channels: ["restaurant_poster"], orderId: id }); expect(request.mock.calls[0][1].credentials).toBe("include");
  });
  it("cambiar de pedido aborta POST anterior y crea una encuesta nueva sin marcar", async () => {
    await render(<PostOrderAttributionSurvey expectedOrderId={id} order={{ id }} fulfillmentVerified authenticated />); await click('input[value="google"]'); let complete!: (value: unknown) => void; request.mockImplementationOnce(() => new Promise(resolve => { complete = resolve; })); await submit(); const signal = request.mock.calls[0][1].signal;
    const second = "abcdef0123456789abcdef01"; await render(<PostOrderAttributionSurvey expectedOrderId={second} order={{ id: second }} fulfillmentVerified authenticated />); expect(signal.aborted).toBe(true); await act(async () => complete(reply(201, { ok: true })));
    expect(container.querySelector('[role="status"]')).toBeNull(); expect(container.querySelectorAll('input[type="checkbox"]:checked')).toHaveLength(0);
  });
});
