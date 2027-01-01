import { parsePublicLeadReceipt, type PublicLeadReceipt } from "./publicLeadReceipt";
import { DEFAULT_PUBLIC_API_ORIGIN, type RecruitmentSelection, type RecruitmentTarget } from "./recruitmentAreas";

export const PIKI_OPERATIONS_WHATSAPP_NUMBER = "34634038662";

export type RecruitmentLeadForm = {
  name: string;
  email: string;
  phone: string;
  address: string;
  vehicle: string;
  availability: string;
  employmentStatus: string;
  privacyNoticeAccepted: boolean;
  responsibleDeclarationAccepted: boolean;
};

export function formatRiderApplicationCode(lead: { id: string; applicationCode?: string }): string {
  if (lead.applicationCode && lead.applicationCode.trim()) return lead.applicationCode.trim();
  const suffix = lead.id.replace(/[^a-zA-Z0-9]/g, "").slice(-6).toUpperCase();
  return `PIKI-R-${suffix || "PENDIENTE"}`;
}

export function buildRiderOperationsWhatsAppUrl(input: { name: string; zoneName: string; code: string }): string {
  const zone = input.zoneName.trim() || "mi zona";
  const code = input.code.trim() || "PIKI-R-PENDIENTE";
  const name = input.name.trim();
  const text = name
    ? `Hola, acabo de registrarme como rider en Piki Delivery para la zona ${zone}, código ${code}. Mi nombre es ${name}.`
    : `Hola, acabo de registrarme como rider en Piki Delivery para la zona ${zone}, código ${code}.`;
  return `https://wa.me/${PIKI_OPERATIONS_WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
}

export function recruitmentLeadBody(target: RecruitmentTarget, selection: RecruitmentSelection, form: RecruitmentLeadForm) {
  if (!form.privacyNoticeAccepted) throw new Error("Acepta el aviso de privacidad para enviar la solicitud.");
  const locality = selection.locality;
  if (locality.provinceCode !== selection.province.code || !(target === "partner" ? locality.acceptingPartners : locality.acceptingRiders)) {
    throw new Error("Selecciona una localidad válida para tu solicitud.");
  }
  if (!form.responsibleDeclarationAccepted) throw new Error("Acepta la declaración responsable para enviar la solicitud.");
  return {
    name: form.name.trim(),
    email: form.email.trim(),
    phone: form.phone.trim(),
    ...(target === "partner"
      ? {}
      : { vehicle: form.vehicle, employmentStatus: (form.employmentStatus || "indiferente") as "autonomo" | "contrato" | "indiferente", availability: form.availability.trim() || "Sin especificar (confirmar por WhatsApp)" }),
    city: locality.name,
    provinceCode: selection.province.code,
    localityCode: locality.code,
    ...(locality.zoneSlug ? { requestedZoneSlug: locality.zoneSlug } : {}),
    privacyNoticeAccepted: true,
    responsibleDeclarationAccepted: true,
    website: "",
  };
}

export async function submitRecruitmentLead(
  target: RecruitmentTarget,
  selection: RecruitmentSelection,
  form: RecruitmentLeadForm,
  signal: AbortSignal,
): Promise<PublicLeadReceipt> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal.addEventListener("abort", abort, { once: true });
  if (signal.aborted) abort();
  const timeout = setTimeout(abort, 15_000);
  const api = (import.meta.env.VITE_API_URL ?? DEFAULT_PUBLIC_API_ORIGIN).replace(/\/$/, "");
  try {
    const response = await fetch(`${api}/api/v1/public/${target === "partner" ? "partner-leads" : "rider-leads"}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(recruitmentLeadBody(target, selection, form)),
      credentials: "omit",
      signal: controller.signal,
    });
    const payload: unknown = await response.json().catch(() => null);
    if (controller.signal.aborted) throw new DOMException("Cancelled", "AbortError");
    return parsePublicLeadReceipt(payload, response.ok);
  } catch (error) {
    if (controller.signal.aborted && !signal.aborted) {
      throw new Error("La solicitud ha tardado demasiado. Tus datos siguen en el formulario; vuelve a intentarlo.");
    }
    throw error;
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener("abort", abort);
  }
}
