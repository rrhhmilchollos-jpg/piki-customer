import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowRight, Bike, CheckCircle2, Handshake, Loader2, MapPin, Store, Zap } from "lucide-react";
import { Link } from "wouter";
import { toast } from "sonner";
import {
  availableRecruitmentLocalities,
  availableRecruitmentProvinces,
  fetchRecruitmentAreas,
  filterRecruitmentLocalities,
  getRecruitmentSelection,
  recruitmentLocalitySelectionKey,
  recruitmentCoverageMessage,
  type RecruitmentAreas,
  type RecruitmentTarget,
} from "@/lib/recruitmentAreas";
import { parsePublicLeadReceipt } from "@/lib/publicLeadReceipt";

const API_URL = (import.meta.env.VITE_API_URL ?? "https://api.pikidelivery.com").replace(/\/$/, "");
const REQUEST_TIMEOUT_MS = 15_000;
type Vehicle = "bike" | "electric_bike" | "electric_scooter" | "motorcycle" | "scooter" | "car";
type LeadStatus = "idle" | "loading" | "success";
type AreasStatus = "loading" | "ready" | "error";
type LeadResponse = { message?: string; error?: string };

const vehicles: Record<Vehicle, string> = {
  bike: "Bicicleta", electric_bike: "Bicicleta eléctrica", electric_scooter: "Patinete eléctrico", motorcycle: "Moto", scooter: "Scooter", car: "Coche",
};

async function submitLead(path: string, body: Record<string, unknown>): Promise<LeadResponse> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`${API_URL}${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: controller.signal });
    const payload: unknown = await response.json().catch(() => null);
    return parsePublicLeadReceipt(payload, response.ok);
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw new Error("La solicitud ha tardado demasiado. Comprueba tu conexión e inténtalo de nuevo.");
    throw error;
  } finally { window.clearTimeout(timeout); }
}

export default function JoinPiki() {
  const [areas, setAreas] = useState<RecruitmentAreas | null>(null);
  const [areasStatus, setAreasStatus] = useState<AreasStatus>("loading");
  const [areasError, setAreasError] = useState("");
  const [rider, setRider] = useState({ name: "", email: "", phone: "", provinceCode: "", localitySelectionKey: "", vehicle: "electric_bike" as Vehicle, availability: "Tardes y fines de semana", privacyNoticeAccepted: false });
  const [partner, setPartner] = useState({ name: "", email: "", phone: "", address: "", provinceCode: "", localitySelectionKey: "", privacyNoticeAccepted: false });
  const [riderState, setRiderState] = useState<LeadStatus>("idle");
  const [partnerState, setPartnerState] = useState<LeadStatus>("idle");
  const [riderError, setRiderError] = useState("");
  const [partnerError, setPartnerError] = useState("");
  const areasRequest = useRef<AbortController | null>(null);

  const loadRecruitmentAreas = useCallback(async () => {
    areasRequest.current?.abort();
    const controller = new AbortController();
    areasRequest.current = controller;
    setAreasStatus("loading"); setAreasError("");
    try {
      const confirmedAreas = await fetchRecruitmentAreas(fetch, API_URL, controller.signal);
      if (controller.signal.aborted) return;
      setAreas(confirmedAreas);
      setAreasStatus("ready");
    } catch (error) {
      if (controller.signal.aborted) return;
      setAreas(null); setAreasStatus("error");
      setAreasError(error instanceof Error ? error.message : "No hemos podido cargar las zonas de incorporación. Reinténtalo.");
    } finally {
      if (areasRequest.current === controller) areasRequest.current = null;
    }
  }, []);

  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id === "riders" || id === "partners") {
      const frame = requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: "start" }));
      return () => cancelAnimationFrame(frame);
    }
  }, []);
  useEffect(() => { void loadRecruitmentAreas(); return () => areasRequest.current?.abort(); }, [loadRecruitmentAreas]);

  const riderSelection = getRecruitmentSelection(areas, "rider", rider.provinceCode, rider.localitySelectionKey);
  const partnerSelection = getRecruitmentSelection(areas, "partner", partner.provinceCode, partner.localitySelectionKey);

  const submitRider = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!rider.privacyNoticeAccepted) return toast.error("Debes aceptar el aviso de privacidad para enviar la solicitud.");
    if (!riderSelection) return toast.error("Selecciona una provincia y una localidad disponibles para riders.");
    const website = new FormData(event.currentTarget).get("website");
    if (typeof website === "string" && website.trim()) return;
    setRiderError(""); setRiderState("loading");
    try {
      const payload = await submitLead("/api/v1/public/rider-leads", {
        name: rider.name, email: rider.email, phone: rider.phone, vehicle: rider.vehicle, availability: rider.availability, privacyNoticeAccepted: rider.privacyNoticeAccepted,
        city: riderSelection.locality.name, provinceCode: riderSelection.province.code, localityCode: riderSelection.locality.code, requestedZoneSlug: riderSelection.locality.zoneSlug || undefined, website: "",
      });
      setRiderState("success");
      setRider({ name: "", email: "", phone: "", provinceCode: "", localitySelectionKey: "", vehicle: "electric_bike", availability: "Tardes y fines de semana", privacyNoticeAccepted: false });
      toast.success("Solicitud recibida", { description: payload.message || "El equipo Fleet revisará tus datos." });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Revisa los datos e inténtalo de nuevo.";
      setRiderState("idle"); setRiderError(message); toast.error("No se pudo enviar", { description: message });
    }
  };

  const submitPartner = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!partner.privacyNoticeAccepted) return toast.error("Debes aceptar el aviso de privacidad para enviar la solicitud.");
    if (!partnerSelection) return toast.error("Selecciona una provincia y una localidad disponibles para partners.");
    const website = new FormData(event.currentTarget).get("website");
    if (typeof website === "string" && website.trim()) return;
    setPartnerError(""); setPartnerState("loading");
    try {
      const payload = await submitLead("/api/v1/public/partner-leads", {
        name: partner.name, email: partner.email, phone: partner.phone, address: partner.address, privacyNoticeAccepted: partner.privacyNoticeAccepted,
        city: partnerSelection.locality.name, provinceCode: partnerSelection.province.code, localityCode: partnerSelection.locality.code, requestedZoneSlug: partnerSelection.locality.zoneSlug || undefined, website: "",
      });
      setPartnerState("success");
      setPartner({ name: "", email: "", phone: "", address: "", provinceCode: "", localitySelectionKey: "", privacyNoticeAccepted: false });
      toast.success("Solicitud recibida", { description: payload.message || "El equipo comercial revisará tus datos." });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Revisa los datos e inténtalo de nuevo.";
      setPartnerState("idle"); setPartnerError(message); toast.error("No se pudo enviar", { description: message });
    }
  };

  return <main className="min-h-screen bg-[#f7f3ed] text-[#171715]">
    <header className="border-b border-[#eadfd3] bg-[#fffdf8]"><div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8"><Link href="/" className="font-display text-2xl font-black tracking-[-.06em]">PIKI<span className="text-[#dc5c35]">.</span></Link><nav className="flex items-center gap-4 text-sm font-bold text-[#5e6b61]" aria-label="Navegación pública"><Link href="/noticias" className="hover:text-[#171715]">Noticias</Link><Link href="/" className="hover:text-[#171715]">Volver a pedir <ArrowRight className="ml-1 inline h-4 w-4" /></Link></nav></div></header>
    <section className="mx-auto max-w-7xl px-5 pb-12 pt-14 sm:px-8 sm:pt-20">
      <div className="mb-10 overflow-hidden rounded-[1.75rem] border border-[#e7d92c] bg-[#ffd72e]"><img src="/piki-join-banner.png" alt="PIKI. Pide. Recibe. Disfruta." className="h-auto w-full object-cover" /></div>
      <div className="max-w-3xl"><p className="text-xs font-black uppercase tracking-[.2em] text-[#171715]">PIKI · Pide. Recibe. Disfruta.</p><h1 className="mt-4 font-display text-5xl font-semibold leading-[.98] tracking-[-.07em] sm:text-7xl">Únete al equipo PIKI.</h1><p className="mt-6 max-w-2xl text-lg leading-relaxed text-[#66736a]">Envía una solicitud inicial. Quedará registrada en el sistema central para que el equipo responsable la revise y, si procede, te pida el expediente completo. En este primer paso no te pediremos archivos ni documentación.</p></div>
      <div className="mt-8 flex flex-wrap gap-3"><a href="#partners" className="rounded-xl bg-[#ffd72e] px-6 py-3 font-extrabold">Tengo un negocio <ArrowRight className="ml-2 inline h-4 w-4" /></a><a href="#riders" className="rounded-xl bg-[#171715] px-6 py-3 font-extrabold text-white">Quiero repartir <Bike className="ml-2 inline h-4 w-4" /></a></div>
      <div className="mt-10 grid gap-4 sm:grid-cols-3"><Benefit icon={MapPin} title="Solicitudes abiertas en España" text="Selecciona tu provincia y localidad para solicitar información. La revisión no garantiza aceptación ni activación." /><Benefit icon={Zap} title="Reparto por zona" text="Una solicitud no implica reparto activo: la cobertura real de pedidos se confirma por dirección y catálogo." /><Benefit icon={Handshake} title="Proceso por etapas" text="Primero revisamos el contacto; después solicitamos solo la información necesaria." /></div>
    </section>
    <section className="mx-auto grid max-w-7xl gap-8 px-5 pb-20 sm:px-8 lg:grid-cols-2">
      <FormShell id="riders" icon={Bike} eyebrow="Para repartidores" title="Solicita tu alta como rider" description="Comparte tus datos básicos y disponibilidad. Fleet te contactará para completar documentación y verificaciones." success={riderState === "success"}>
        <form onSubmit={submitRider} className="space-y-4">
          <Field label="Nombre y apellidos" value={rider.name} onChange={(value) => setRider({ ...rider, name: value })} autoComplete="name" maxLength={160} required />
          <div className="grid gap-4 sm:grid-cols-2"><Field label="Email" type="email" value={rider.email} onChange={(value) => setRider({ ...rider, email: value })} autoComplete="email" maxLength={254} required /><Field label="Teléfono" type="tel" value={rider.phone} onChange={(value) => setRider({ ...rider, phone: value })} autoComplete="tel" maxLength={32} required /></div>
          <RecruitmentAreaFields target="rider" idPrefix="rider" areas={areas} status={areasStatus} error={areasError} provinceCode={rider.provinceCode} localitySelectionKey={rider.localitySelectionKey} onRetry={loadRecruitmentAreas} onProvinceChange={(provinceCode) => setRider((current) => ({ ...current, provinceCode, localitySelectionKey: "" }))} onLocalityChange={(localitySelectionKey) => setRider((current) => ({ ...current, localitySelectionKey }))} />
          <label className="grid gap-2 text-sm font-bold">Vehículo<select value={rider.vehicle} onChange={(event) => setRider({ ...rider, vehicle: event.target.value as Vehicle })} className="rounded-xl border border-[#e2d8cd] bg-white px-3 py-3 font-normal outline-none focus:border-[#dc5c35]">{Object.entries(vehicles).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <Field label="Disponibilidad habitual" value={rider.availability} onChange={(value) => setRider({ ...rider, availability: value })} maxLength={160} required />
          <PrivacyConsent checked={rider.privacyNoticeAccepted} onChange={(checked) => setRider({ ...rider, privacyNoticeAccepted: checked })} /><Honeypot />
          {riderError && <p role="alert" className="rounded-xl bg-[#fff0e9] px-3 py-2 text-sm font-semibold text-[#a85135]">{riderError}</p>}
          <button disabled={riderState === "loading" || !rider.privacyNoticeAccepted || !riderSelection} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#171715] px-5 py-3.5 text-sm font-black text-white disabled:opacity-60">{riderState === "loading" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Bike className="h-4 w-4" />} {riderState === "loading" ? "Enviando…" : "Enviar solicitud de rider"}</button>
        </form>
      </FormShell>
      <FormShell id="partners" icon={Store} eyebrow="Para restaurantes y comercios" title="Hazte partner de PIKI" description="Déjanos los datos de contacto del negocio. El equipo comercial revisará la solicitud y te pedirá la información fiscal y documental necesaria." success={partnerState === "success"}>
        <form onSubmit={submitPartner} className="space-y-4">
          <Field label="Nombre del establecimiento" value={partner.name} onChange={(value) => setPartner({ ...partner, name: value })} autoComplete="organization" maxLength={160} required />
          <div className="grid gap-4 sm:grid-cols-2"><Field label="Email de contacto" type="email" value={partner.email} onChange={(value) => setPartner({ ...partner, email: value })} autoComplete="email" maxLength={254} required /><Field label="Teléfono" type="tel" value={partner.phone} onChange={(value) => setPartner({ ...partner, phone: value })} autoComplete="tel" maxLength={32} required /></div>
          <Field label="Dirección del establecimiento" value={partner.address} onChange={(value) => setPartner({ ...partner, address: value })} autoComplete="street-address" maxLength={280} required />
          <RecruitmentAreaFields target="partner" idPrefix="partner" areas={areas} status={areasStatus} error={areasError} provinceCode={partner.provinceCode} localitySelectionKey={partner.localitySelectionKey} onRetry={loadRecruitmentAreas} onProvinceChange={(provinceCode) => setPartner((current) => ({ ...current, provinceCode, localitySelectionKey: "" }))} onLocalityChange={(localitySelectionKey) => setPartner((current) => ({ ...current, localitySelectionKey }))} />
          <div className="rounded-xl bg-[#fff4be] p-4 text-sm leading-relaxed text-[#5d531f]"><strong>Para nuevas solicitudes:</strong> comisión del 20% y alta de 150 € con PDA y marketing incluidos. Esta información no modifica contratos ni órdenes existentes; el contrato definitivo detallará base de cálculo, impuestos, liquidación y servicios antes de la firma.</div>
          <PrivacyConsent checked={partner.privacyNoticeAccepted} onChange={(checked) => setPartner({ ...partner, privacyNoticeAccepted: checked })} /><Honeypot />
          {partnerError && <p role="alert" className="rounded-xl bg-[#fff0e9] px-3 py-2 text-sm font-semibold text-[#a85135]">{partnerError}</p>}
          <button disabled={partnerState === "loading" || !partner.privacyNoticeAccepted || !partnerSelection} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#ffd72e] px-5 py-3.5 text-sm font-black text-[#171715] disabled:opacity-60">{partnerState === "loading" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Store className="h-4 w-4" />} {partnerState === "loading" ? "Enviando…" : "Solicitar información para mi negocio"}</button>
        </form>
      </FormShell>
    </section>
  </main>;
}

function RecruitmentAreaFields({ target, idPrefix, areas, status, error, provinceCode, localitySelectionKey, onRetry, onProvinceChange, onLocalityChange }: { target: RecruitmentTarget; idPrefix: string; areas: RecruitmentAreas | null; status: AreasStatus; error: string; provinceCode: string; localitySelectionKey: string; onRetry: () => void; onProvinceChange: (provinceCode: string) => void; onLocalityChange: (localitySelectionKey: string) => void }) {
  const [localityQuery, setLocalityQuery] = useState("");
  useEffect(() => { setLocalityQuery(""); }, [provinceCode]);
  const provinces = areas ? availableRecruitmentProvinces(areas, target) : [];
  const localities = areas ? availableRecruitmentLocalities(areas, target, provinceCode) : [];
  const selection = getRecruitmentSelection(areas, target, provinceCode, localitySelectionKey);
  const filtered = filterRecruitmentLocalities(localities, localityQuery);
  const visibleLocalities = selection && !filtered.includes(selection.locality) ? [...filtered, selection.locality] : filtered;
  const unavailable = status !== "ready";
  const coverageMessage = selection ? recruitmentCoverageMessage(selection.locality) : null;
  const targetLabel = target === "rider" ? "riders" : "partners";
  return <fieldset className="grid gap-4" aria-describedby={`${idPrefix}-areas-status`}>
    <legend className="text-sm font-bold">Provincia y localidad de tu solicitud</legend>
    <label className="grid gap-2 text-sm font-bold">Buscar localidad<input id={`${idPrefix}-locality-search`} type="search" value={localityQuery} onChange={(event) => setLocalityQuery(event.target.value)} placeholder="Nombre, variante oficial o código municipal" maxLength={120} disabled={unavailable || !provinceCode} className="rounded-xl border border-[#e2d8cd] bg-white px-3 py-3 font-normal outline-none focus:border-[#dc5c35] disabled:bg-[#f4efe8]" /></label>
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="grid gap-2 text-sm font-bold">Provincia<select id={`${idPrefix}-province`} value={provinceCode} onChange={(event) => onProvinceChange(event.target.value)} required disabled={unavailable} className="rounded-xl border border-[#e2d8cd] bg-white px-3 py-3 font-normal outline-none focus:border-[#dc5c35] disabled:bg-[#f4efe8]"><option value="">{status === "loading" ? "Cargando provincias…" : provinces.length ? "Selecciona una provincia" : "Sin provincias disponibles"}</option>{provinces.map((province) => <option key={province.code} value={province.code}>{province.name}</option>)}</select></label>
      <label className="grid gap-2 text-sm font-bold">Localidad<select id={`${idPrefix}-locality`} value={localitySelectionKey} onChange={(event) => onLocalityChange(event.target.value)} required disabled={unavailable || !provinceCode || !visibleLocalities.length} className="rounded-xl border border-[#e2d8cd] bg-white px-3 py-3 font-normal outline-none focus:border-[#dc5c35] disabled:bg-[#f4efe8]"><option value="">{!provinceCode ? "Selecciona primero una provincia" : !visibleLocalities.length ? "Sin coincidencias" : "Selecciona una localidad"}</option>{visibleLocalities.map((locality) => { const key = recruitmentLocalitySelectionKey(locality); return <option key={key} value={key}>{locality.name}{locality.intakeMode === "national_interest" ? " · Solicitud de interés" : ""}</option>; })}</select></label>
    </div>
    <div id={`${idPrefix}-areas-status`}>
      {status === "loading" && <p role="status" className="text-xs leading-relaxed text-[#68746a]">Cargando localidades de incorporación confirmadas por PIKI…</p>}
      {status === "error" && <div role="alert" className="rounded-xl bg-[#fff0e9] p-3 text-sm leading-relaxed text-[#8a4734]"><p>{error}</p><button type="button" onClick={onRetry} className="mt-2 rounded-lg border border-[#d7a18d] bg-white px-3 py-2 text-xs font-extrabold text-[#8a4734]">Reintentar</button></div>}
      {status === "ready" && !provinces.length && <p role="status" className="rounded-xl bg-[#fffaf0] p-3 text-sm leading-relaxed text-[#6b5c3f]">No hay zonas de incorporación disponibles para {targetLabel} en este momento. No mostraremos una selección ficticia.</p>}
      {status === "ready" && <p className="text-xs leading-relaxed text-[#68746a]">Las solicitudes abiertas no equivalen a cobertura de reparto. La cobertura activa Costera se confirma por dirección y catálogo antes de pedir.</p>}
      {selection?.locality.priorityRecruitment && <p className="flex items-center gap-1.5 text-xs font-extrabold text-[#a64a2d]"><span aria-hidden="true">🔥</span><span>Campaña de incorporación prioritaria</span></p>}
      {coverageMessage && <p className="text-xs leading-relaxed text-[#68746a]">{coverageMessage}</p>}
    </div>
  </fieldset>;
}

function Benefit({ icon: Icon, title, text }: { icon: typeof MapPin; title: string; text: string }) { return <div className="flex gap-3 rounded-2xl border border-[#eadfd3] bg-white p-5"><div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#fff4be]"><Icon className="h-5 w-5" /></div><div><p className="font-black">{title}</p><p className="mt-1 text-sm leading-relaxed text-[#6c786e]">{text}</p></div></div>; }
function FormShell({ id, icon: Icon, eyebrow, title, description, success, children }: { id: string; icon: typeof MapPin; eyebrow: string; title: string; description: string; success: boolean; children: ReactNode }) { return <article id={id} className="scroll-mt-8 rounded-[2rem] border border-[#eadfd3] bg-white p-6 shadow-[0_12px_40px_rgba(55,45,35,.05)] sm:p-8"><div className="flex items-start gap-4"><div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[#fff4be]"><Icon className="h-6 w-6" /></div><div><p className="text-xs font-black uppercase tracking-[.16em] text-[#dc5c35]">{eyebrow}</p><h2 className="mt-1 font-display text-3xl font-semibold tracking-[-.06em]">{title}</h2><p className="mt-2 text-sm leading-relaxed text-[#6c786e]">{description}</p></div></div>{success ? <div className="mt-8 flex items-start gap-3 rounded-2xl bg-[#e8f1e4] p-5 text-sm leading-relaxed"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#43834d]" /><p><strong>Solicitud recibida.</strong> El equipo responsable tiene tus datos y se pondrá en contacto contigo.</p></div> : <div className="mt-8">{children}</div>}</article>; }
function Field({ label, value, onChange, type = "text", required = false, maxLength, autoComplete }: { label: string; value: string; onChange: (value: string) => void; type?: string; required?: boolean; maxLength?: number; autoComplete?: string }) { return <label className="grid gap-2 text-sm font-bold">{label}<input type={type} value={value} onChange={(event) => onChange(event.target.value)} required={required} maxLength={maxLength} autoComplete={autoComplete} className="rounded-xl border border-[#e2d8cd] bg-white px-3 py-3 font-normal outline-none focus:border-[#dc5c35]" /></label>; }
function PrivacyConsent({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) { return <label className="flex items-start gap-3 rounded-xl border border-[#eadfd3] bg-[#fffaf0] p-3 text-xs leading-relaxed"><input className="mt-0.5" type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} required /><span>He leído la <a className="underline" href="https://pikidelivery.com/legal/politica-privacidad" target="_blank" rel="noopener noreferrer">información de privacidad para solicitudes</a> y entiendo que STARTBOOKING, S.L. tratará estos datos para gestionar y responder a esta solicitud. Enviarla no garantiza su aceptación ni crea un alta.</span></label>; }
function Honeypot() { return <div aria-hidden="true" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}><label>No rellenar<input name="website" tabIndex={-1} autoComplete="off" /></label></div>; }
