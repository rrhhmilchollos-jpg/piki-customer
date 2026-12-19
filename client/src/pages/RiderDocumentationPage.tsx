import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";

const DEFAULT_API_ORIGIN = "https://api.pikidelivery.com";
const API_ORIGIN = (import.meta.env.VITE_API_URL ?? DEFAULT_API_ORIGIN).replace(/\/$/, "");
const DOCUMENTATION_PATH = "/api/v1/public/rider-documentation";

type CandidateStatus = "draft" | "partial" | "submitted" | "contract_pending_signature" | "expired";
type Candidate = {
  name?: string;
  email?: string;
  status?: CandidateStatus | string;
  documents?: Record<string, boolean>;
  preferences?: { jacketSize?: string; vestSize?: string; helmetSize?: string; workday?: string; shifts?: string[] };
};
type ApiPayload = { candidate?: Candidate; status?: CandidateStatus | string; message?: string; error?: string };

type FormState = {
  dniFront: File | null;
  dniBack: File | null;
  drivingLicence: File | null;
  nss: File | null;
  jacketSize: string;
  vestSize: string;
  helmetSize: string;
  workday: string;
  shifts: string[];
};

const initialForm: FormState = { dniFront: null, dniBack: null, drivingLicence: null, nss: null, jacketSize: "", vestSize: "", helmetSize: "", workday: "", shifts: [] };
const sizes = ["XS", "S", "M", "L", "XL", "XXL"];
const shiftOptions = ["Mañana", "Tarde", "Noche", "Fin de semana"];

function apiUrl(token: string) {
  return `${API_ORIGIN}${DOCUMENTATION_PATH}/${encodeURIComponent(token)}`;
}

function ensureHttps() {
  if (typeof window === "undefined") return;
  const api = new URL(API_ORIGIN, window.location.origin);
  const pageIsLocal = ["localhost", "127.0.0.1"].includes(window.location.hostname);
  if (api.protocol !== "https:" && !(pageIsLocal && api.hostname === window.location.hostname)) throw new Error("SECURE_API_REQUIRED");
}

function statusCopy(status: CandidateStatus | string | undefined) {
  if (status === "expired") return { title: "Este enlace ya no está disponible", body: "El acceso personal ha caducado. Solicita a PIKI un nuevo enlace para continuar." };
  if (status === "submitted") return { title: "Documentación enviada", body: "Hemos recibido tu expediente. PIKI revisará los documentos y te avisará de los siguientes pasos." };
  if (status === "contract_pending_signature") return { title: "Contrato pendiente de firma", body: "Tu documentación está registrada. Revisa y firma el contrato desde el enlace que te ha enviado PIKI." };
  return { title: "Completa tu expediente", body: "Sube tus documentos y dinos qué equipación y modalidad de jornada prefieres." };
}

export default function RiderDocumentationPage() {
  const token = useMemo(() => window.location.pathname.split("/").filter(Boolean).at(-1) || "", []);
  const [candidate, setCandidate] = useState<Candidate | null>(null);
  const [form, setForm] = useState<FormState>(initialForm);
  const [status, setStatus] = useState<CandidateStatus | string>("draft");
  const [notice, setNotice] = useState("Cargando tu enlace personal…");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!token) { setStatus("expired"); setNotice("Este enlace no contiene un acceso personal válido."); return; }
    try { ensureHttps(); } catch { setStatus("error"); setNotice("No se puede abrir este formulario porque la conexión segura no está disponible."); return; }
    void fetch(apiUrl(token), { headers: { Accept: "application/json" }, cache: "no-store" })
      .then(async (response) => { const body = await response.json().catch(() => ({})) as ApiPayload; if (!response.ok) throw Object.assign(new Error(body.error || "TOKEN_INVALID"), { status: response.status, body }); return body; })
      .then((body) => {
        const next = body.candidate ?? {};
        setCandidate(next); setStatus(body.status ?? next.status ?? "draft");
        setForm((current) => ({ ...current, jacketSize: next.preferences?.jacketSize ?? "", vestSize: next.preferences?.vestSize ?? "", helmetSize: next.preferences?.helmetSize ?? "", workday: next.preferences?.workday ?? "", shifts: next.preferences?.shifts ?? [] }));
        setNotice(body.message ?? "Tu enlace es personal y seguro. Puedes guardar un borrador antes de enviarlo.");
      })
      .catch((error: { status?: number }) => { if (error.status === 410 || error.status === 404) setStatus("expired"); setNotice(error.status === 410 || error.status === 404 ? statusCopy("expired").body : "No se ha podido abrir tu expediente. Comprueba el enlace o solicita uno nuevo a PIKI."); });
  }, [token]);

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((current) => ({ ...current, [key]: value }));
  const toggleShift = (shift: string) => update("shifts", form.shifts.includes(shift) ? form.shifts.filter((item) => item !== shift) : [...form.shifts, shift]);
  const save = async (submit: boolean) => {
    if (!token || busy || status === "expired" || status === "submitted" || status === "contract_pending_signature") return;
    if (submit && (!form.dniFront || !form.dniBack || !form.drivingLicence || !form.nss || !form.jacketSize || !form.vestSize || !form.helmetSize || !form.workday || form.shifts.length === 0)) { setNotice("Para enviar, completa todos los documentos, tallas y preferencias de jornada."); return; }
    setBusy(true);
    try {
      ensureHttps();
      const body = new FormData();
      if (form.dniFront) body.append("dni_front", form.dniFront);
      if (form.dniBack) body.append("dni_back", form.dniBack);
      if (form.drivingLicence) body.append("driving_licence", form.drivingLicence);
      if (form.nss) body.append("nss", form.nss);
      body.append("jacket_size", form.jacketSize); body.append("vest_size", form.vestSize); body.append("helmet_size", form.helmetSize); body.append("workday", form.workday); form.shifts.forEach((shift) => body.append("shifts[]", shift)); body.append("submit", String(submit));
      const response = await fetch(apiUrl(`${token}/submit`), { method: "POST", headers: { Accept: "application/json" }, body, cache: "no-store" });
      const payload = await response.json().catch(() => ({})) as ApiPayload;
      if (!response.ok) throw new Error(payload.message || payload.error || "No se ha podido guardar el expediente.");
      setCandidate(payload.candidate ?? candidate); setStatus(payload.status ?? (submit ? "submitted" : "partial")); setNotice(payload.message ?? (submit ? "Documentación enviada correctamente." : "Borrador guardado. Puedes volver a este enlace para continuar."));
    } catch (error) { setNotice(error instanceof Error && error.message !== "SECURE_API_REQUIRED" ? error.message : "No se ha podido guardar porque la conexión segura no está disponible."); }
    finally { setBusy(false); }
  };

  const locked = status === "expired" || status === "submitted" || status === "contract_pending_signature";
  const copy = statusCopy(status);
  return <main className="min-h-screen bg-[#fffdf5] text-[#171715]">
    <header className="border-b border-[#eee3d8] bg-[#fffdf5]"><div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5"><Link href="/" className="font-display text-2xl font-black tracking-[-.06em]">PIKI<span className="text-[#dc5c35]">.</span></Link><span className="rounded-full bg-[#eaf4e6] px-3 py-1.5 text-xs font-black uppercase tracking-[.12em] text-[#31513c]">Expediente privado</span></div></header>
    <section className="mx-auto max-w-6xl px-5 pb-7 pt-12 sm:pt-16"><p className="text-xs font-black uppercase tracking-[.18em] text-[#dc5c35]">PIKI Riders · Fase B</p><h1 className="mt-4 max-w-3xl font-display text-5xl font-semibold leading-[.95] tracking-[-.07em] sm:text-7xl">Tu expediente, listo para avanzar.</h1><p className="mt-6 max-w-2xl text-lg leading-relaxed text-[#59675e]">{candidate?.name ? `Hola, ${candidate.name}. ` : ""}Completa la documentación y la equipación desde este enlace personal. La información se envía directamente a PIKI mediante conexión HTTPS.</p></section>
    <section className="mx-auto max-w-6xl px-5 pb-14"><div className="rounded-2xl border border-[#eadfd4] bg-white p-5 text-sm shadow-[0_8px_28px_rgba(48,40,28,.05)]" role="status"><strong>{copy.title}</strong><p className="mt-1 text-[#637166]">{notice || copy.body}</p></div>
      {locked ? <div className="mt-6 rounded-[1.5rem] border border-[#eadfd4] bg-[#fff4be] p-6 leading-relaxed text-[#39483e]"><strong>{copy.title}</strong><p className="mt-2">{copy.body}</p></div> : <div className="mt-6 grid gap-6 lg:grid-cols-[1.2fr_.8fr]">
        <div className="space-y-6"><section className="rounded-[1.5rem] border border-[#eadfd4] bg-white p-6"><p className="text-xs font-black uppercase tracking-[.15em] text-[#5f8068]">01 · Documentación</p><h2 className="mt-2 font-display text-3xl font-semibold">Sube una foto clara de cada documento</h2><p className="mt-2 text-sm leading-relaxed text-[#637166]">Formatos admitidos: PDF, JPG o PNG. No guardamos secretos en el navegador ni necesitas cifrar nada.</p><div className="mt-5 grid gap-4 sm:grid-cols-2">{([["dniFront", "DNI/NIE · anverso"], ["dniBack", "DNI/NIE · reverso"], ["drivingLicence", "Carné de conducir"], ["nss", "Número de la Seguridad Social"]] as const).map(([key, label]) => <label key={key} className="rounded-2xl border border-[#e4e8df] bg-[#f8faf6] p-4 text-sm font-bold">{label}<input className="mt-3 block w-full text-xs font-normal" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={(event) => update(key, event.target.files?.[0] ?? null)} /><span className="mt-2 block truncate text-xs font-normal text-[#748178]">{form[key]?.name ?? "Ningún archivo seleccionado"}</span></label>)}</div></section>
          <section className="rounded-[1.5rem] border border-[#eadfd4] bg-white p-6"><p className="text-xs font-black uppercase tracking-[.15em] text-[#5f8068]">02 · Equipación</p><h2 className="mt-2 font-display text-3xl font-semibold">Elige tus tallas</h2><div className="mt-5 grid gap-4 sm:grid-cols-3">{([ ["jacketSize", "Chaqueta"], ["vestSize", "Chaleco"], ["helmetSize", "Casco"] ] as const).map(([key, label]) => <label key={key} className="text-sm font-bold">{label}<select className="mt-2 w-full rounded-xl border border-[#dfe6d8] bg-white px-3 py-3" value={form[key]} onChange={(event) => update(key, event.target.value)}><option value="">Selecciona</option>{sizes.map((size) => <option key={size}>{size}</option>)}</select></label>)}</div></section></div>
        <div className="space-y-6"><section className="rounded-[1.5rem] bg-[#171715] p-6 text-white"><p className="text-xs font-black uppercase tracking-[.15em] text-[#b7d7bb]">03 · Disponibilidad</p><h2 className="mt-2 font-display text-3xl font-semibold">Cuéntanos cómo quieres repartir</h2><label className="mt-5 block text-sm font-bold">Modalidad de jornada<select className="mt-2 w-full rounded-xl border-0 bg-white px-3 py-3 text-[#171715]" value={form.workday} onChange={(event) => update("workday", event.target.value)}><option value="">Selecciona</option><option value="parcial">Jornada parcial</option><option value="completa">Jornada completa</option><option value="flexible">Flexible / por disponibilidad</option></select></label><fieldset className="mt-5"><legend className="text-sm font-bold">Turnos preferidos</legend><div className="mt-3 grid gap-2">{shiftOptions.map((shift) => <label key={shift} className="flex items-center gap-3 rounded-xl border border-white/15 p-3 text-sm"><input type="checkbox" checked={form.shifts.includes(shift)} onChange={() => toggleShift(shift)} />{shift}</label>)}</div></fieldset></section><div className="rounded-[1.5rem] border border-[#eadfd4] bg-white p-6"><p className="text-sm leading-relaxed text-[#637166]">Puedes guardar un borrador y continuar más tarde usando este mismo enlace. Al enviar, PIKI revisará tu expediente y te indicará si queda contrato pendiente de firma.</p><div className="mt-5 grid gap-3"><button type="button" onClick={() => void save(false)} disabled={busy} className="rounded-full border-2 border-[#171715] px-5 py-3 font-black disabled:opacity-50">{busy ? "Guardando…" : "Guardar borrador"}</button><button type="button" onClick={() => void save(true)} disabled={busy} className="rounded-full bg-[#ffd72e] px-5 py-3 font-black text-[#171715] disabled:opacity-50">Enviar documentación</button></div></div></div>
      </div>}
    </section><footer className="border-t border-[#eee3d8] px-5 py-8 text-center text-sm text-[#66736a]">PIKI Delivery · <Link href="/legal/privacidad" className="font-bold text-[#171715]">Privacidad</Link></footer>
  </main>;
}

export { apiUrl, ensureHttps, DOCUMENTATION_PATH };
