import { parsePublicLeadReceipt, type PublicLeadReceipt } from "./publicLeadReceipt";
import { DEFAULT_PUBLIC_API_ORIGIN, type RecruitmentSelection, type RecruitmentTarget } from "./recruitmentAreas";
export type RecruitmentLeadForm = { name: string; email: string; phone: string; address: string; dniNie: string; socialSecurityNumber: string; vehicle: string; availability: string; privacyNoticeAccepted: boolean };
export type RiderOnboardingFiles = { identityFront: File | null; identityBack: File | null; drivingLicense: File | null };
export function recruitmentLeadBody(target: RecruitmentTarget, selection: RecruitmentSelection, form: RecruitmentLeadForm) {
  if (!form.privacyNoticeAccepted) throw new Error("Acepta el aviso de privacidad para enviar la solicitud.");
  const locality = selection.locality;
  if (locality.provinceCode !== selection.province.code || !(target === "partner" ? locality.acceptingPartners : locality.acceptingRiders)) throw new Error("Selecciona una localidad válida para tu solicitud.");
  return {
    name: form.name.trim(), email: form.email.trim(), phone: form.phone.trim(),
    ...(target === "partner" ? { address: form.address.trim() } : { dniNie: form.dniNie.trim(), socialSecurityNumber: form.socialSecurityNumber.trim(), vehicle: form.vehicle, availability: form.availability.trim(), safetyDeclarationAccepted: true }),
    city: locality.name, provinceCode: selection.province.code, localityCode: locality.code,
    ...(locality.zoneSlug ? { requestedZoneSlug: locality.zoneSlug } : {}), privacyNoticeAccepted: true, website: "",
  };
}
async function filePayload(type: "identity_front" | "identity_back" | "driving_license", file: File) {
  if (!["application/pdf", "image/jpeg", "image/png"].includes(file.type) || file.size < 1 || file.size > 2_500_000) throw new Error("Cada documento debe ser PDF, JPG o PNG y no superar 2,5 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const sha256 = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  let binary = ""; for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode(...Array.from(bytes.subarray(index, index + 0x8000)));
  return { type, fileName: file.name.slice(0, 180), mimeType: file.type, sizeBytes: file.size, sha256, contentBase64: btoa(binary) };
}

export async function submitRecruitmentLead(target: RecruitmentTarget, selection: RecruitmentSelection, form: RecruitmentLeadForm, signal: AbortSignal, files?: RiderOnboardingFiles): Promise<PublicLeadReceipt> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal.addEventListener("abort", abort, { once: true });
  if (signal.aborted) abort();
  const timeout = setTimeout(abort, 15_000);
  const api = (import.meta.env.VITE_API_URL ?? DEFAULT_PUBLIC_API_ORIGIN).replace(/\/$/, "");
  try {
    const response = await fetch(`${api}/api/v1/public/${target === "partner" ? "partner-leads" : "rider-onboarding"}`, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ ...recruitmentLeadBody(target, selection, form), ...(target === "rider" ? { documents: [files?.identityFront ? await filePayload("identity_front", files.identityFront) : null, files?.identityBack ? await filePayload("identity_back", files.identityBack) : null, files?.drivingLicense ? await filePayload("driving_license", files.drivingLicense) : null].filter(Boolean) } : {}) }), credentials: "omit", signal: controller.signal });
    const payload: unknown = await response.json().catch(() => null);
    if (controller.signal.aborted) throw new DOMException("Cancelled", "AbortError");
    return parsePublicLeadReceipt(payload, response.ok);
  } catch (error) {
    if (controller.signal.aborted && !signal.aborted) throw new Error("La solicitud ha tardado demasiado. Tus datos siguen en el formulario; vuelve a intentarlo.");
    throw error;
  } finally { clearTimeout(timeout); signal.removeEventListener("abort", abort); }
}
