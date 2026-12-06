import {
  RIDER_CONTRACT_HOURS,
  RIDER_EQUIPMENT_SIZES,
  type RecruitmentLeadForm,
  type RiderContractHours,
  type RiderEquipmentSize,
  type RiderOnboardingFiles,
} from "@/lib/recruitmentLead";
import { Field } from "./JoinPiki";

const controlClass = "rounded-xl border border-[#e2d8cd] bg-white px-3 py-3 font-normal focus:outline-2 focus:outline-[#171715]";
const weekdays = [[1, "Lunes"], [2, "Martes"], [3, "Miércoles"], [4, "Jueves"], [5, "Viernes"], [6, "Sábado"], [7, "Domingo"]] as const;
const vehicles = [["bike", "Bicicleta"], ["electric_bike", "Bicicleta eléctrica"], ["electric_scooter", "Patinete eléctrico"], ["motorcycle", "Moto"], ["scooter", "Scooter"], ["car", "Coche"]] as const;

export default function RiderOnboardingFields({ form, onChange, onDocumentChange }: {
  form: RecruitmentLeadForm;
  onChange: (changes: Partial<RecruitmentLeadForm>) => void;
  onDocumentChange: (key: keyof RiderOnboardingFiles, file: File | null) => void;
}) {
  const shifts = form.requestedShifts ?? { weekdays: [], startTime: "", endTime: "" };
  const equipment = form.equipmentSizes ?? { jacket: "", vest: "", helmet: "" };
  const toggleDay = (day: number) => onChange({ requestedShifts: { ...shifts, weekdays: shifts.weekdays.includes(day) ? shifts.weekdays.filter(value => value !== day) : [...shifts.weekdays, day].sort((a, b) => a - b) } });

  return <>
    <label className="grid gap-2 text-sm font-bold">Vehículo<select id="rider-onboarding-vehicle" value={form.vehicle} onChange={event => onChange({ vehicle: event.target.value })} required className={controlClass}>{vehicles.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
    <fieldset className="space-y-4 rounded-2xl border border-[#e9dfd5] p-4" aria-describedby="rider-schedule-notice">
      <legend className="px-1 text-sm font-extrabold">Jornada y turnos solicitados</legend>
      <label className="grid gap-2 text-sm font-bold">Jornada solicitada (horas semanales)<select id="rider-contract-hours" value={form.contractHoursPerWeek ?? ""} onChange={event => onChange({ contractHoursPerWeek: Number(event.target.value) as RiderContractHours })} required className={controlClass}><option value="">Selecciona tu jornada</option>{RIDER_CONTRACT_HOURS.map(hours => <option key={hours} value={hours}>{hours} horas por semana</option>)}</select></label>
      <fieldset aria-describedby="rider-weekdays-help"><legend className="mb-2 text-sm font-bold">Días solicitados</legend><div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{weekdays.map(([day, label]) => <label key={day} className="flex min-h-11 items-center gap-2 rounded-xl border border-[#e9dfd5] px-3 py-2 text-sm"><input type="checkbox" name="requestedWeekday" value={day} checked={shifts.weekdays.includes(day)} onChange={() => toggleDay(day)} />{label}</label>)}</div><p id="rider-weekdays-help" className="mt-2 text-xs leading-relaxed text-[#68746a]">Selecciona al menos un día. Cualquier jornada permite solicitar días entre semana o de fin de semana.</p></fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-2 text-sm font-bold">Hora de inicio<input id="rider-shift-start" type="time" step={60} value={shifts.startTime} onChange={event => onChange({ requestedShifts: { ...shifts, startTime: event.target.value } })} required className={controlClass} /></label>
        <label className="grid gap-2 text-sm font-bold">Hora de fin<input id="rider-shift-end" type="time" step={60} value={shifts.endTime} onChange={event => onChange({ requestedShifts: { ...shifts, endTime: event.target.value } })} required className={controlClass} /></label>
      </div>
      <p id="rider-schedule-notice" className="text-xs leading-relaxed text-[#68746a]">La franja se aplica a los días seleccionados. Inicio y fin deben ser distintos; si el fin es anterior al inicio, el turno termina al día siguiente. Son preferencias para revisión: no asignan turnos ni confirman una jornada contratada.</p>
      <Field label="Disponibilidad o comentarios adicionales (opcional)" value={form.availability} onChange={availability => onChange({ availability })} maxLength={160} />
    </fieldset>
    <fieldset className="rounded-2xl border border-[#e9dfd5] p-4"><legend className="px-1 text-sm font-extrabold">Tallas de equipación solicitadas</legend><div className="grid gap-4 sm:grid-cols-3">{([["jacket", "Chaqueta"], ["vest", "Chaleco"], ["helmet", "Casco"]] as const).map(([key, label]) => <label key={key} className="grid gap-2 text-sm font-bold">{label}<select id={`rider-size-${key}`} value={equipment[key]} onChange={event => onChange({ equipmentSizes: { ...equipment, [key]: event.target.value as RiderEquipmentSize | "" } })} required className={controlClass}><option value="">Elige talla</option>{RIDER_EQUIPMENT_SIZES.map(size => <option key={size} value={size}>{size}</option>)}</select></label>)}</div><p className="mt-3 text-xs leading-relaxed text-[#68746a]">Las tallas solicitadas son orientativas. El ajuste de la equipación se confirmará durante la incorporación.</p></fieldset>
    <div className="grid gap-4 sm:grid-cols-2"><Field label="DNI o NIE" value={form.dniNie} onChange={dniNie => onChange({ dniNie })} autoComplete="off" maxLength={32} required /><Field label="Número de Seguridad Social" value={form.socialSecurityNumber} onChange={socialSecurityNumber => onChange({ socialSecurityNumber })} autoComplete="off" maxLength={32} required /></div>
    <p className="rounded-xl bg-[#fff8d8] p-3 text-xs leading-relaxed text-[#665713]">El backend cifra la documentación y el número de Seguridad Social para su revisión por Administración. No se guardan en el almacenamiento de este navegador. Enviar estos datos no tramita ni confirma un alta en Seguridad Social y no activa una cuenta.</p>
    <div className="grid gap-3 rounded-2xl border border-[#e9dfd5] bg-[#fffdf8] p-4"><p className="text-sm font-extrabold">Documentación para la revisión de identidad</p>{([["identityFront", "DNI/NIE · anverso"], ["identityBack", "DNI/NIE · reverso"], ["drivingLicense", "Carné de conducir"]] as const).map(([key, label]) => <label key={key} className="grid gap-1 text-xs font-bold">{label}<input type="file" name={key} accept="image/jpeg,image/png,application/pdf" required onChange={event => onDocumentChange(key, event.target.files?.[0] ?? null)} className="rounded-xl border border-[#e2d8cd] bg-white px-3 py-2 font-normal file:mr-3 file:rounded-lg file:border-0 file:bg-[#FFD72E] file:px-3 file:py-1 file:font-bold" /></label>)}<p className="text-[11px] leading-relaxed text-[#68746a]">PDF, JPG o PNG · máximo 2,5 MB por archivo. El servicio revisará los documentos; adjuntarlos no confirma su validez.</p></div>
  </>;
}
