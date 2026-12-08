import { useEffect, useMemo, useState } from "react";
import { useRoute } from "wouter";

const API = (import.meta.env.VITE_API_URL ?? "https://api.pikidelivery.com").replace(/\/$/, "");
type Requirement = { type: string; inputMode?: "file" | "form" | string; label?: string; description?: string };
type FileEntry = { type: string; fileName: string; mimeType: string; sizeBytes: number; sha256: string; contentBase64: string };
type RequestState = { recipientName: string; message?: string; requirements?: Requirement[] };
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
async function encode(file: File, type: string): Promise<FileEntry> {
  const buffer = await file.arrayBuffer(); const bytes = new Uint8Array(buffer); let binary = "";
  for (let index = 0; index < bytes.length; index += 1) binary += String.fromCharCode(bytes[index]);
  const digest = await crypto.subtle.digest("SHA-256", buffer); const digestBytes = new Uint8Array(digest); let sha256 = "";
  for (let index = 0; index < digestBytes.length; index += 1) sha256 += digestBytes[index].toString(16).padStart(2, "0");
  return { type, fileName: file.name, mimeType: file.type, sizeBytes: file.size, sha256, contentBase64: btoa(binary) };
}
export default function RiderDocumentation() {
  const [, params] = useRoute("/repartidores/documentacion/:token"); const token = params?.token || "";
  const [request, setRequest] = useState<RequestState | null>(null); const [form, setForm] = useState<FormValues>({}); const [files, setFiles] = useState<Record<string, File>>({}); const [message, setMessage] = useState(""); const [busy, setBusy] = useState(false);
  const requirements = useMemo(() => request?.requirements?.length ? request.requirements : DEFAULT_REQUIREMENTS, [request]); const formRequirements = requirements.filter(isFormRequirement); const fileRequirements = requirements.filter((requirement) => !isFormRequirement(requirement));
  useEffect(() => { if (!token) return; fetch(`${API}/api/v1/public/document-requests/${encodeURIComponent(token)}`).then((response) => response.ok ? response.json() : Promise.reject(new Error("DOCUMENT_REQUEST_NOT_FOUND"))).then((payload) => setRequest(payload.request as RequestState)).catch(() => setMessage("El enlace no existe o ha caducado.")); }, [token]);
  const submit = async () => {
    const missingForms = formRequirements.filter((requirement) => !form[requirement.type]?.trim()); const missingFiles = fileRequirements.filter((requirement) => !files[requirement.type]);
    if (missingForms.length || missingFiles.length) { setMessage(`Completa los campos requeridos: ${[...missingForms, ...missingFiles].map(requirementLabel).join(", ")}.`); return; }
    setBusy(true); setMessage("");
    try { const documents = await Promise.all(fileRequirements.map((requirement) => encode(files[requirement.type], requirement.type))); const responses = formRequirements.map((requirement) => ({ type: requirement.type, value: form[requirement.type].trim() })); const response = await fetch(`${API}/api/v1/public/document-requests/${encodeURIComponent(token)}/documents`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ documents, responses }) }); const payload = await response.json().catch(() => ({})); if (!response.ok) throw new Error(payload.message || payload.error || "No se pudo enviar la documentación."); setMessage("Documentación recibida. El equipo revisará tu expediente antes de cualquier activación."); } catch (error) { setMessage(error instanceof Error ? error.message : "No se pudo enviar la documentación."); } finally { setBusy(false); }
  };
  const setFormValue = (type: string, value: string) => setForm((current) => ({ ...current, [type]: value }));
  const pick = (requirement: Requirement) => <label className="grid gap-2 text-sm font-bold" key={requirement.type}><span>{requirementLabel(requirement)}</span><input type="file" accept="image/*,application/pdf" onChange={(event) => { const file = event.target.files?.[0]; if (file) setFiles((current) => ({ ...current, [requirement.type]: file })); }} />{requirement.description && <small className="font-normal text-[#5e6b61]">{requirement.description}</small>}</label>;
  const field = (requirement: Requirement) => { const label = requirementLabel(requirement); if (requirement.type === "shifts") return <label className="grid gap-2 text-sm font-bold" key={requirement.type}><span>{label}</span><textarea rows={3} value={form[requirement.type] || ""} onChange={(event) => setFormValue(requirement.type, event.target.value)} placeholder="Ej. comidas y cenas, lunes a domingo…" /></label>; if (["jacket_size", "vest_size", "helmet_size"].includes(requirement.type)) return <label className="grid gap-2 text-sm font-bold" key={requirement.type}><span>{label}</span><select value={form[requirement.type] || ""} onChange={(event) => setFormValue(requirement.type, event.target.value)}><option value="">Selecciona</option>{["XS", "S", "M", "L", "XL", "XXL"].map((size) => <option key={size}>{size}</option>)}</select></label>; return <label className="grid gap-2 text-sm font-bold" key={requirement.type}><span>{label}</span><input value={form[requirement.type] || ""} onChange={(event) => setFormValue(requirement.type, event.target.value)} autoComplete="off" /></label>; };
  if (!request) return <main className="grid min-h-screen place-items-center p-6"><p>{message || "Cargando expediente…"}</p></main>;
  return <main className="min-h-screen bg-[#FFFDF5] p-5 text-[#171715]"><section className="mx-auto max-w-2xl rounded-3xl border border-[#e9dfd5] bg-white p-6 shadow-sm"><p className="text-xs font-bold uppercase tracking-widest text-[#6b5b18]">PIKI · Expediente privado</p><h1 className="mt-3 text-3xl font-bold">Documentación de repartidor</h1><p className="mt-2 text-sm text-[#5e6b61]">Hola {request.recipientName}. Este enlace es individual. La activación operativa queda bloqueada hasta verificar el alta en Seguridad Social.</p>{request.message && <p className="mt-3 rounded-xl bg-[#fff8d8] p-3 text-sm">{request.message}</p>}<div className="mt-6 grid gap-4">{formRequirements.length > 0 && <div className="grid gap-4">{formRequirements.map(field)}</div>}{fileRequirements.length > 0 && <div className="grid gap-4">{fileRequirements.map(pick)}</div>}<button disabled={busy} onClick={() => void submit()} className="rounded-xl bg-[#FFD72E] px-5 py-3 font-extrabold disabled:opacity-50">{busy ? "Enviando…" : "Enviar documentación"}</button>{message && <p role="status" className="rounded-xl bg-[#fff8d8] p-4 text-sm">{message}</p>}</div></section></main>;
}
