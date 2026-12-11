import { useEffect, useMemo, useRef, useState } from "react";
import { useRoute } from "wouter";
import { DOCUMENT_ACCEPT, documentMime, encodeDocument, uploadError } from "@/lib/riderDocumentUpload";

// Do not use the customer/Vercel API proxy for large base64 document bodies.
const API = "https://api.pikidelivery.com";
type Requirement = { type: string; inputMode?: "file" | "form" | string; optional?: boolean; label?: string; description?: string };
type RequestState = { recipientName: string; message?: string; requirements?: Requirement[]; uploadedTypes?: string[]; formResponses?: { type: string; value: string; completed?: boolean }[]; status?: string };
type FormValues = Record<string, string>;
const FORM_LABELS: Record<string, string> = { shifts: "Jornada y turnos", jacket_size: "Talla de chaqueta", vest_size: "Talla de chaleco", helmet_size: "Talla de casco", nss: "Número de Seguridad Social" };
const DEFAULT_REQUIREMENTS: Requirement[] = [
  { type: "shifts", inputMode: "form", label: FORM_LABELS.shifts }, { type: "jacket_size", inputMode: "form", label: FORM_LABELS.jacket_size },
  { type: "vest_size", inputMode: "form", label: FORM_LABELS.vest_size }, { type: "helmet_size", inputMode: "form", label: FORM_LABELS.helmet_size },
  { type: "nss", inputMode: "form", label: FORM_LABELS.nss }, { type: "identity_front", inputMode: "file", label: "DNI/NIE · anverso" },
  { type: "identity_back", inputMode: "file", label: "DNI/NIE · reverso" }, { type: "driving_license", inputMode: "file", label: "Carné de conducir" },
  { type: "social_security_number", inputMode: "file", label: "NSS · documento acreditativo" },
];
function requirementLabel(requirement: Requirement): string { return requirement.label || FORM_LABELS[requirement.type] || requirement.type.replaceAll("_", " "); }
function isFormRequirement(requirement: Requirement): boolean { return (requirement.inputMode || "file") === "form"; }

export default function RiderDocumentation() {
  const [, params] = useRoute("/repartidores/documentacion/:token");
  const token = params?.token || "";
  const [request, setRequest] = useState<RequestState | null>(null);
  const [form, setForm] = useState<FormValues>({});
  const [files, setFiles] = useState<Record<string, File>>({});
  const [received, setReceived] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [finished, setFinished] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const submitting = useRef(false);
  const savedResponses = useRef<FormValues>({});
  const uncertainUpload = useRef<{ type?: string; previouslyReceived: string[]; responses: { type: string; value: string }[] } | null>(null);
  const requirements = useMemo(() => request?.requirements ?? DEFAULT_REQUIREMENTS, [request]);
  const formRequirements = requirements.filter(isFormRequirement);
  const fileRequirements = requirements.filter((requirement) => !isFormRequirement(requirement));
  const required = (requirement: Requirement) => !requirement.optional && !(requirement.type === "residence_permit" && form.identity_type === "dni");

  const load = async () => {
    const response = await fetch(`${API}/api/v1/public/document-requests/${encodeURIComponent(token)}`, { headers: { Accept: "application/json" }, cache: "no-store" });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(uploadError(response.status, payload));
    const next = payload.request as RequestState;
    setRequest(next);
    setReceived(next.uploadedTypes || []);
    for (const entry of next.formResponses || []) {
      if (!(entry.type in savedResponses.current)) savedResponses.current[entry.type] = "";
      if (entry.type === "identity_type" && entry.value) setForm((current) => ({ ...current, identity_type: current.identity_type || entry.value }));
    }
    const pending = uncertainUpload.current;
    if (pending) {
      // The public DTO has types, not checksums: a replacement cannot be reconciled safely.
      if (pending.type && !pending.previouslyReceived.includes(pending.type) && next.uploadedTypes?.includes(pending.type)) {
        setFiles((current) => { const copy = { ...current }; delete copy[pending.type!]; return copy; });
        for (const entry of pending.responses) savedResponses.current[entry.type] = entry.value;
        uncertainUpload.current = null; setUncertain(false);
        setMessage("El archivo ya fue recibido. Puedes continuar con los requisitos pendientes.");
      } else {
        setMessage("Estado actualizado. No podemos confirmar la última carga con seguridad; tus archivos siguen seleccionados. Contacta con PIKI antes de reenviarla para evitar duplicados.");
      }
    }
  };
  useEffect(() => {
    setRequest(null); setForm({}); setFiles({}); setReceived([]); setFinished(false); setUncertain(false);
    savedResponses.current = {}; uncertainUpload.current = null;
    if (!token) return;
    void load().catch(() => setMessage("El enlace no existe o ha caducado."));
  }, [token]);

  const submit = async () => {
    if (submitting.current || uncertain || finished) return;
    const missingForms = formRequirements.filter((item) => required(item) && !form[item.type]?.trim() && !(item.type in savedResponses.current));
    const missingFiles = fileRequirements.filter((item) => required(item) && !files[item.type] && !received.includes(item.type));
    if (missingForms.length || missingFiles.length) { setMessage(`Completa los campos requeridos: ${[...missingForms, ...missingFiles].map(requirementLabel).join(", ")}.`); return; }
    // Optional files go first, so the final required file completes the request only once.
    const pending = fileRequirements.filter((item) => files[item.type]).sort((a, b) => Number(required(a)) - Number(required(b)));
    const responses = formRequirements.map((item) => ({ type: item.type, value: form[item.type]?.trim() || "" })).filter((item) => item.value && savedResponses.current[item.type] !== item.value);
    const tooLong = responses.find((item) => item.value.length > 500);
    if (tooLong) { setMessage(`El campo ${requirementLabel(formRequirements.find((item) => item.type === tooLong.type)!)} admite un máximo de 500 caracteres.`); return; }
    if (!pending.length && !responses.length) { setMessage("No hay nuevos datos que enviar. Los requisitos recibidos se conservan."); return; }
    try { pending.forEach((item) => documentMime(files[item.type])); } catch (error) { setMessage((error as Error).message); return; }
    submitting.current = true; setBusy(true); setMessage("");
    let acknowledged = 0;
    let activeType: string | undefined;
    let postStarted = false;
    try {
      const total = Math.max(pending.length, 1);
      for (let index = 0; index < total; index += 1) {
        activeType = pending[index]?.type; postStarted = false;
        setProgress(`Enviando ${index + 1} de ${total}…`);
        const documents = activeType ? [await encodeDocument(files[activeType], activeType)] : [];
        const currentResponses = index === 0 ? responses : [];
        postStarted = true;
        const response = await fetch(`${API}/api/v1/public/document-requests/${encodeURIComponent(token)}/documents`, {
          method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ documents, responses: currentResponses, batchContinues: index < total - 1 }),
        });
        const payload = await response.json().catch(() => ({}));
        postStarted = false;
        if (!response.ok) throw new Error(uploadError(response.status, payload));
        for (const entry of currentResponses) savedResponses.current[entry.type] = entry.value;
        if (activeType) {
          const confirmedType = activeType;
          setReceived((current) => Array.from(new Set([...current, confirmedType])));
          setFiles((current) => { const copy = { ...current }; delete copy[confirmedType]; return copy; });
        }
        acknowledged += 1;
        if (payload.request) setRequest(payload.request);
      }
      setFinished(true);
      setMessage("Documentación recibida. El equipo revisará tu expediente antes de cualquier activación.");
    } catch (error) {
      if (postStarted) {
        uncertainUpload.current = { type: activeType, previouslyReceived: received, responses: acknowledged === 0 ? responses : [] }; setUncertain(true);
        setMessage("Se perdió la conexión y no podemos confirmar la última carga. Los archivos confirmados se conservan y los pendientes siguen seleccionados. Actualiza el estado antes de continuar; no se reenviará nada automáticamente.");
      } else {
        const detail = error instanceof Error ? error.message : "No se pudo enviar la documentación.";
        setMessage(`${acknowledged ? `${acknowledged} envío(s) confirmado(s). Solo se reenviarán los pendientes. ` : ""}${detail}`);
      }
    } finally { submitting.current = false; setBusy(false); setProgress(""); }
  };
  const setFormValue = (type: string, value: string) => { setForm((current) => ({ ...current, [type]: value })); setFinished(false); };
  const pick = (requirement: Requirement) => <label htmlFor={`file-${requirement.type}`} className="grid gap-2 text-sm font-bold" key={requirement.type}>
    <span>{requirementLabel(requirement)}{requirement.optional && " (opcional)"}</span>
    <input id={`file-${requirement.type}`} name={requirement.type} type="file" accept={DOCUMENT_ACCEPT} disabled={busy || uncertain} onChange={(event) => {
      const file = event.target.files?.[0]; if (!file) return;
      try { documentMime(file); setFiles((current) => ({ ...current, [requirement.type]: file })); setFinished(false); setMessage(""); }
      catch (error) { event.target.value = ""; setMessage((error as Error).message); }
    }} />
    <small className="font-normal text-[#5e6b61]">PDF, JPG, PNG o WebP · máximo 25 MiB por archivo. {files[requirement.type]?.name || (received.includes(requirement.type) ? "Archivo ya recibido." : "")}</small>
    {requirement.description && <small className="font-normal text-[#5e6b61]">{requirement.description}</small>}
  </label>;
  const field = (requirement: Requirement) => {
    const label = requirementLabel(requirement); const id = `field-${requirement.type}`;
    const common = { id, name: requirement.type, disabled: busy || uncertain, value: form[requirement.type] || "", onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setFormValue(requirement.type, event.target.value) };
    return <label htmlFor={id} className="grid gap-2 text-sm font-bold" key={requirement.type}><span>{label}{requirement.optional && " (opcional)"}</span>
      {requirement.type === "shifts" ? <textarea {...common} rows={3} placeholder="Ej. comidas y cenas, lunes a domingo…" /> : ["jacket_size", "vest_size", "helmet_size"].includes(requirement.type) ? <select {...common}><option value="">Selecciona</option>{["XS", "S", "M", "L", "XL", "XXL"].map((size) => <option key={size}>{size}</option>)}</select> : requirement.type === "identity_type" ? <select {...common}><option value="">Selecciona</option><option value="dni">DNI español</option><option value="nie">NIE</option><option value="passport">Pasaporte / otro</option></select> : <input {...common} type="text" autoComplete="off" />}
      {requirement.type in savedResponses.current && <small className="font-normal text-[#5e6b61]">Dato ya recibido. Solo rellénalo para corregirlo.</small>}
      {requirement.description && <small className="font-normal text-[#5e6b61]">{requirement.description}</small>}
    </label>;
  };
  if (!request) return <main className="grid min-h-screen place-items-center p-6"><p>{message || "Cargando expediente…"}</p></main>;
  return <main className="min-h-screen bg-[#FFFDF5] p-5 text-[#171715]"><section className="mx-auto max-w-2xl rounded-3xl border border-[#e9dfd5] bg-white p-6 shadow-sm"><p className="text-xs font-bold uppercase tracking-widest text-[#6b5b18]">PIKI · Expediente privado</p><h1 className="mt-3 text-3xl font-bold">Documentación de repartidor</h1><p className="mt-2 text-sm text-[#5e6b61]">Hola {request.recipientName}. Este enlace es individual. La activación operativa queda bloqueada hasta verificar el alta en Seguridad Social.</p>{request.message && <p className="mt-3 rounded-xl bg-[#fff8d8] p-3 text-sm">{request.message}</p>}<div className="mt-6 grid gap-4">{formRequirements.map(field)}{fileRequirements.map(pick)}<button disabled={busy || uncertain || finished} onClick={() => void submit()} className="rounded-xl bg-[#FFD72E] px-5 py-3 font-extrabold disabled:opacity-50">{busy ? progress || "Enviando…" : finished ? "Documentación recibida" : "Enviar documentación"}</button>{uncertain && <button disabled={busy} onClick={() => void load().catch(() => setMessage("No se pudo actualizar el estado. Conserva tus archivos y contacta con PIKI."))}>Actualizar estado</button>}{message && <p role="status" aria-live="polite" className="rounded-xl bg-[#fff8d8] p-4 text-sm">{message}</p>}</div></section></main>;
}
