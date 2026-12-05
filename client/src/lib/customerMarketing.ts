import { CUSTOMER_ACQUISITION_CHANNELS, type CustomerAcquisitionChannel } from "@shared/customerMarketingContent";
import { customerSessionHeaders } from "./customerSessionHeaders";
import { hasPersistedCustomerOrderId } from "./checkoutSafety";

const API_ORIGIN = (import.meta.env.VITE_API_URL ?? "https://api.pikidelivery.com").replace(/\/$/, "");
export type CustomerMarketingLocation = { city?: string; zone?: string };
export type AttributionSurvey = CustomerMarketingLocation & { channels: CustomerAcquisitionChannel[]; other?: string; orderId?: string };

function locationBody(location: CustomerMarketingLocation): CustomerMarketingLocation {
  const body: CustomerMarketingLocation = {};
  for (const key of ["city", "zone"] as const) {
    const value = location[key]?.trim();
    if (value && value.length > 80) throw new Error("La ciudad o zona es demasiado larga. Vuelve a seleccionar tu zona.");
    if (value) body[key] = value;
  }
  return body;
}

export function attributionSurveyBody(input: AttributionSurvey): AttributionSurvey {
  const allowed = new Set<string>(CUSTOMER_ACQUISITION_CHANNELS.map(channel => channel.value));
  if (input.channels.some(channel => !allowed.has(channel))) throw new Error("Selecciona un canal válido.");
  const channels = Array.from(new Set(input.channels));
  const other = input.other?.trim();
  if (other && other.length > 200) throw new Error("Otro puede tener como máximo 200 caracteres.");
  if (!channels.length && !other) throw new Error("Selecciona al menos una opción o escribe en Otro.");
  if (other && !channels.includes("other")) channels.push("other");
  if (input.orderId !== undefined && !/^[a-f0-9]{24}$/i.test(input.orderId)) throw new Error("No se ha verificado el pedido para esta encuesta.");
  return { channels, ...(other ? { other } : {}), ...locationBody(input), ...(input.orderId ? { orderId: input.orderId } : {}) };
}

export function newsletterBody(email: string, consent: boolean, location: CustomerMarketingLocation = {}) {
  const normalizedEmail = email.trim().toLowerCase();
  if (normalizedEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) throw new Error("Introduce un correo electrónico válido.");
  if (consent !== true) throw new Error("Acepta la política de privacidad y las comunicaciones del Club PIKI para continuar.");
  return { email: normalizedEmail, consent: true as const, ...locationBody(location) };
}

/** Only a fresh canonical order lookup may show the post-order survey. Guest access
 * can show it, but must never associate an order with the anonymous public endpoint. */
export function postOrderSurveyContext(expectedOrderId: string, order: { id: string } | null | undefined, fulfillmentVerified: boolean, authenticated: boolean): { orderId?: string } | null {
  if (!fulfillmentVerified || !order || !hasPersistedCustomerOrderId(expectedOrderId) || order.id !== expectedOrderId) return null;
  return authenticated && /^[a-f0-9]{24}$/i.test(order.id) ? { orderId: order.id } : {};
}

async function marketingPost(path: string, body: object, expectedStatus: number, signal: AbortSignal, authenticated = false): Promise<Record<string, unknown>> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal.addEventListener("abort", abort, { once: true });
  if (signal.aborted) abort();
  const timeout = setTimeout(abort, 15_000);
  try {
    const headers = { "Content-Type": "application/json", Accept: "application/json" };
    const response = await fetch(`${API_ORIGIN}${path}`, {
      method: "POST", body: JSON.stringify(body), signal: controller.signal,
      credentials: authenticated ? "include" : "omit",
      headers: authenticated ? customerSessionHeaders(headers) : headers,
      cache: "no-store",
    });
    const payload: unknown = await response.json().catch(() => null);
    if (controller.signal.aborted) throw new DOMException("Cancelado", "AbortError");
    if (response.status === 429) throw new Error("Has enviado varias solicitudes. Espera unos minutos antes de volver a intentarlo.");
    if (response.status === 401 || response.status === 403) throw new Error("No se pudo verificar tu acceso. Vuelve a iniciar sesión antes de enviar la encuesta del pedido.");
    if (response.status !== expectedStatus || !payload || typeof payload !== "object" || Array.isArray(payload) || !("ok" in payload) || payload.ok !== true) {
      throw new Error("No hemos podido confirmar la recepción. Tus datos siguen en el formulario; comprueba la conexión y vuelve a intentarlo.");
    }
    return payload as Record<string, unknown>;
  } catch (error) {
    if (controller.signal.aborted && !signal.aborted) throw new Error("El envío ha tardado demasiado. No se ha confirmado la recepción; vuelve a intentarlo en unos instantes.");
    throw error;
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener("abort", abort);
  }
}

export async function submitAttributionSurvey(input: AttributionSurvey, signal: AbortSignal): Promise<string> {
  const body = attributionSurveyBody(input);
  await marketingPost("/api/v1/public/attribution-survey", body, 201, signal, Boolean(body.orderId));
  return "Gracias. Hemos recibido tu respuesta.";
}

export async function submitCustomerNewsletter(email: string, consent: boolean, location: CustomerMarketingLocation, signal: AbortSignal): Promise<string> {
  const payload = await marketingPost("/api/v1/public/newsletter", newsletterBody(email, consent, location), 200, signal);
  if (typeof payload.message !== "string" || !payload.message.trim() || payload.message.length > 1000) {
    throw new Error("No hemos podido confirmar la solicitud de suscripción. No damos el alta por confirmada; vuelve a comprobarlo.");
  }
  // Display the API's uniform receipt verbatim, without claiming active subscription
  // or an email confirmation that the API has not actually sent.
  return payload.message;
}
