import { parsePublicLeadReceipt, type PublicLeadReceipt } from "./publicLeadReceipt";
import { DEFAULT_PUBLIC_API_ORIGIN, type RecruitmentSelection, type RecruitmentTarget } from "./recruitmentAreas";

export const RIDER_CONTRACT_HOURS = [12, 20, 30, 40] as const;
export const RIDER_EQUIPMENT_SIZES = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "3XL"] as const;
export const RIDER_VEHICLES = ["bike", "electric_bike", "electric_scooter", "motorcycle", "scooter", "car"] as const;
export type RiderContractHours = typeof RIDER_CONTRACT_HOURS[number];
export type RiderEquipmentSize = typeof RIDER_EQUIPMENT_SIZES[number];
export type RiderRequestedShifts = { weekdays: number[]; startTime: string; endTime: string };
export type RiderEquipmentSizes = { jacket: RiderEquipmentSize | ""; vest: RiderEquipmentSize | ""; helmet: RiderEquipmentSize | "" };
export type RecruitmentLeadForm = {
  name: string; email: string; phone: string; address: string; dniNie: string; socialSecurityNumber: string;
  vehicle: string; availability: string; privacyNoticeAccepted: boolean;
  contractHoursPerWeek?: RiderContractHours;
  requestedShifts?: RiderRequestedShifts;
  equipmentSizes?: RiderEquipmentSizes;
};
export type RiderOnboardingFiles = { identityFront: File | null; identityBack: File | null; drivingLicense: File | null };

/** The public contract accepts daytime and overnight ranges, but not equal times. */
export function validateRiderSchedule(form: RecruitmentLeadForm) {
  if (!RIDER_CONTRACT_HOURS.includes(form.contractHoursPerWeek as RiderContractHours)) throw new Error("Selecciona una jornada de 12, 20, 30 o 40 horas semanales.");
  const shifts = form.requestedShifts;
  if (!shifts || !Array.isArray(shifts.weekdays) || !shifts.weekdays.length || shifts.weekdays.some(day => !Number.isInteger(day) || day < 1 || day > 7) || new Set(shifts.weekdays).size !== shifts.weekdays.length) throw new Error("Selecciona al menos un día de la semana para los turnos solicitados.");
  const validTime = (value: unknown) => typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
  if (!validTime(shifts.startTime) || !validTime(shifts.endTime) || shifts.startTime === shifts.endTime) throw new Error("Indica un horario válido: la hora de inicio y la hora de fin deben ser distintas (también se permiten turnos nocturnos).");
  if (!form.equipmentSizes || [form.equipmentSizes.jacket, form.equipmentSizes.vest, form.equipmentSizes.helmet].some(size => !RIDER_EQUIPMENT_SIZES.includes(size as RiderEquipmentSize))) throw new Error("Selecciona una talla válida para chaqueta, chaleco y casco.");
  return {
    contractHoursPerWeek: form.contractHoursPerWeek!,
    requestedShifts: { weekdays: [...shifts.weekdays].sort((a, b) => a - b), startTime: shifts.startTime, endTime: shifts.endTime },
    equipmentSizes: { ...form.equipmentSizes },
  };
}

export function recruitmentLeadBody(target: RecruitmentTarget, selection: RecruitmentSelection, form: RecruitmentLeadForm) {
  if (!form.privacyNoticeAccepted) throw new Error("Acepta el aviso de privacidad para enviar la solicitud.");
  const locality = selection.locality;
  if (locality.provinceCode !== selection.province.code || !(target === "partner" ? locality.acceptingPartners : locality.acceptingRiders)) throw new Error("Selecciona una localidad válida para tu solicitud.");
  if (target === "rider" && !RIDER_VEHICLES.includes(form.vehicle as typeof RIDER_VEHICLES[number])) throw new Error("Selecciona un vehículo válido.");
  return {
    name: form.name.trim(), email: form.email.trim(), phone: form.phone.trim(),
    ...(target === "partner" ? { address: form.address.trim() } : {
      dniNie: form.dniNie.trim(), socialSecurityNumber: form.socialSecurityNumber.trim(), vehicle: form.vehicle,
      availability: form.availability.trim(), safetyDeclarationAccepted: true, ...validateRiderSchedule(form),
    }),
    city: locality.name, provinceCode: selection.province.code, localityCode: locality.code,
    ...(locality.zoneSlug ? { requestedZoneSlug: locality.zoneSlug } : {}), privacyNoticeAccepted: true, website: "",
  };
}

async function filePayload(type: "identity_front" | "identity_back" | "driving_license", file: File) {
  if (!["application/pdf", "image/jpeg", "image/png"].includes(file.type) || file.size < 1 || file.size > 2_500_000) throw new Error("Cada documento debe ser PDF, JPG o PNG y no superar 2,5 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const sha256 = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  let binary = "";
  for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode(...Array.from(bytes.subarray(index, index + 0x8000)));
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
    const body = recruitmentLeadBody(target, selection, form);
    if (target === "rider" && (!files?.identityFront || !files.identityBack || !files.drivingLicense)) throw new Error("Adjunta el anverso y reverso del DNI/NIE y el carné de conducir para la revisión.");
    const documents = target === "rider" ? await Promise.all([
      filePayload("identity_front", files!.identityFront!),
      filePayload("identity_back", files!.identityBack!),
      filePayload("driving_license", files!.drivingLicense!),
    ]) : undefined;
    if (controller.signal.aborted) throw new DOMException("Cancelled", "AbortError");
    const response = await fetch(`${api}/api/v1/public/${target === "partner" ? "partner-leads" : "rider-onboarding"}`, {
      method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ ...body, ...(documents ? { documents } : {}) }), credentials: "omit", signal: controller.signal,
    });
    const payload: unknown = await response.json().catch(() => null);
    if (controller.signal.aborted) throw new DOMException("Cancelled", "AbortError");
    return parsePublicLeadReceipt(payload, response.ok);
  } catch (error) {
    if (controller.signal.aborted && !signal.aborted) throw new Error("La solicitud ha tardado demasiado. Tus datos siguen en el formulario; vuelve a intentarlo.");
    if (error instanceof TypeError) throw new Error("No hemos podido conectar con el servicio. Tus datos siguen en el formulario; comprueba tu conexión y reinténtalo.");
    throw error;
  } finally { clearTimeout(timeout); signal.removeEventListener("abort", abort); }
}
