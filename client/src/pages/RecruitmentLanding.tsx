import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, Bike, CheckCircle2, Handshake, Loader2, MapPin, MessageCircle, ReceiptText, Store } from "lucide-react";
import { Link } from "wouter";
import { fetchRecruitmentAreas, getRecruitmentSelection, type RecruitmentAreas, type RecruitmentTarget } from "@/lib/recruitmentAreas";
import { buildRiderOperationsWhatsAppUrl, formatRiderApplicationCode, submitRecruitmentLead, type RecruitmentLeadForm } from "@/lib/recruitmentLead";
import { Field, Honeypot, PrivacyConsent, RecruitmentAreaFields, ResponsibleDeclaration } from "./JoinPiki";
import { joinTranslator } from "./join-i18n/messages";
const t = joinTranslator("es");
const initialForm: RecruitmentLeadForm & { provinceCode: string; localitySelectionKey: string } = { name: "", email: "", phone: "", address: "", vehicle: "motorcycle", employmentStatus: "indiferente", availability: "", privacyNoticeAccepted: false, responsibleDeclarationAccepted: false, provinceCode: "", localitySelectionKey: "" };
type SubmittedReceipt = { message: string; code: string; zoneName: string; applicantName: string };
export const recruitmentLandingMetadata = {
  partner: { path: "/unete-como-restaurante", title: "Únete como restaurante a PIKI | Solicitudes en España", description: "Una alternativa a Glovo y Uber Eats: solicita información para tu restaurante. Comisiones acordadas contigo y flota PIKI en zonas operativas." },
  rider: { path: "/repartidores", title: "Repartidores PIKI | Registro rápido en 30 segundos", description: "¿Quieres repartir con PIKI en Xàtiva, Canals, Algemesí o tu municipio? Envía tu solicitud rápida y confirma entrevista por WhatsApp." },
};

function useLandingMetadata(target: RecruitmentTarget) {
  useEffect(() => {
    const metadata = recruitmentLandingMetadata[target];
    const previousTitle = document.title;
    document.title = metadata.title;
    const previous: Array<{ element: Element; attribute: string; value: string | null }> = [];
    const set = (selector: string, attribute: string, value: string) => {
      const element = document.querySelector(selector);
      if (element) { previous.push({ element, attribute, value: element.getAttribute(attribute) }); element.setAttribute(attribute, value); }
    };
    set('meta[name="description"]', "content", metadata.description);
    set('link[rel="canonical"]', "href", `https://pikidelivery.com${metadata.path}`);
    set('meta[property="og:title"]', "content", metadata.title);
    set('meta[property="og:description"]', "content", metadata.description);
    set('meta[property="og:url"]', "content", `https://pikidelivery.com${metadata.path}`);
    set('meta[name="twitter:title"]', "content", metadata.title);
    set('meta[name="twitter:description"]', "content", metadata.description);
    return () => { document.title = previousTitle; for (const item of previous) { if (item.value === null) item.element.removeAttribute(item.attribute); else item.element.setAttribute(item.attribute, item.value); } };
  }, [target]);
}
export function RestaurantRecruitmentLanding() { return <RecruitmentLanding key="partner" target="partner" />; }
export function RiderRecruitmentLanding() { return <RecruitmentLanding key="rider" target="rider" />; }

export default function RecruitmentLanding({ target }: { target: RecruitmentTarget }) {
  const partner = target === "partner";
  const [areas, setAreas] = useState<RecruitmentAreas | null>(null);
  const [areasStatus, setAreasStatus] = useState<"loading" | "ready" | "error">("loading");
  const [areasError, setAreasError] = useState("");
  const [form, setForm] = useState({ ...initialForm });
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState<SubmittedReceipt | null>(null);
  const areasRequest = useRef<AbortController | null>(null);
  const leadRequest = useRef<AbortController | null>(null);
  useLandingMetadata(target);
  const loadAreas = useCallback(async () => {
    areasRequest.current?.abort();
    const controller = new AbortController(); areasRequest.current = controller;
    setAreasStatus("loading"); setAreasError("");
    try {
      const confirmedAreas = await fetchRecruitmentAreas(fetch, undefined, controller.signal);
      if (controller.signal.aborted) return;
      setAreas(confirmedAreas); setAreasStatus("ready");
    } catch (failure) {
      if (controller.signal.aborted) return;
      setAreas(null); setAreasStatus("error"); setAreasError(failure instanceof Error ? failure.message : "No hemos podido cargar los municipios. Reinténtalo.");
    } finally { if (areasRequest.current === controller) areasRequest.current = null; }
  }, []);
  useEffect(() => { void loadAreas(); return () => { areasRequest.current?.abort(); leadRequest.current?.abort(); }; }, [loadAreas]);
  const selection = getRecruitmentSelection(areas, target, form.provinceCode, form.localitySelectionKey);
  const change = (key: keyof typeof form, value: string | boolean) => setForm(current => ({ ...current, [key]: value }));
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (sending) return;
    if (!selection) { setError("Selecciona tu provincia y un municipio del catálogo oficial."); return; }
    const website = new FormData(event.currentTarget).get("website");
    if (typeof website === "string" && website.trim()) return;
    const controller = new AbortController(); leadRequest.current = controller;
    setSending(true); setError("");
    try {
      const accepted = await submitRecruitmentLead(target, selection, form, controller.signal);
      if (controller.signal.aborted) return;
      setReceipt({
        message: accepted.message || "El equipo de PIKI revisará tu solicitud y contactará contigo si procede.",
        code: formatRiderApplicationCode(accepted.lead),
        zoneName: selection.locality.name,
        applicantName: form.name.trim(),
      });
      setForm({ ...initialForm });
    } catch (failure) {
      if (controller.signal.aborted) return;
      setError(failure instanceof Error ? failure.message : "No hemos podido enviar tu solicitud. Reinténtalo.");
    } finally {
      if (!controller.signal.aborted) setSending(false);
      if (leadRequest.current === controller) leadRequest.current = null;
    }
  };
  const benefits = partner ? [
    { icon: Handshake, title: "Comisiones acordadas contigo", description: "Comisiones justas y transparentes acordadas contigo. Una alternativa a Glovo y Uber Eats, con condiciones claras antes de colaborar." },
    { icon: ReceiptText, title: "Liquidaciones claras", description: "Pagos transparentes y calendario acordado. Consulta el calendario de pagos y las condiciones de tu colaboración." },
    { icon: Bike, title: "Flota PIKI, donde operamos", description: "Reparto con flota PIKI en zonas operativas. Las aperturas se realizan por fases; solicitar información no activa el reparto." },
  ] : [
    { icon: MapPin, title: "Registro rápido en 30 segundos", description: "Deja tus datos básicos, zona (Xàtiva, Canals, Algemesí o tu municipio) y vehículo sin subir papeles en este primer paso." },
    { icon: Handshake, title: "Entrevista rápida por WhatsApp", description: "Al enviar tu solicitud te damos acceso directo al WhatsApp de Operaciones para confirmar disponibilidad y siguientes pasos." },
    { icon: ReceiptText, title: "Alta verificada paso a paso", description: "La documentación (DNI/NIE, carné y Seguridad Social) se solicita solo tras confirmar entrevista y condiciones contigo." },
  ];
  const whatsappUrl = receipt ? buildRiderOperationsWhatsAppUrl({ name: receipt.applicantName, zoneName: receipt.zoneName, code: receipt.code }) : "";

  return <div lang="es" className="min-h-screen bg-[#FFFDF5] text-[#171715]">
    <header className="border-b border-[#e9dfd5] bg-[#FFFDF5]">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-5 sm:px-8">
        <Link href="/" className="flex items-center gap-2 font-display text-2xl font-bold tracking-[-.06em]" aria-label="PIKI, inicio"><img src="/piki-official-mascot-192.png" alt="" width={38} height={38} className="rounded-xl" />PIKI</Link>
        <nav aria-label="Navegación principal" className="flex flex-wrap items-center gap-x-5 gap-y-3 text-sm font-bold"><Link href="/">Pedir con PIKI</Link><Link href="/unete-como-restaurante" aria-current={partner ? "page" : undefined}>Restaurantes</Link><Link href="/repartidores" aria-current={!partner ? "page" : undefined}>Repartidores</Link><a href="#solicitud" className="rounded-full bg-[#FFD72E] px-4 py-2">Enviar solicitud</a></nav>
      </div>
    </header>
    <main>
      <section className="mx-auto grid max-w-7xl gap-8 px-5 pb-10 pt-10 sm:px-8 lg:grid-cols-[1.12fr_.88fr] lg:items-center lg:pt-16">
        <div><p className="text-xs font-extrabold uppercase tracking-[.18em] text-[#6b5b18]">{partner ? "Tu negocio, protagonista" : "Personas que conectan barrios"}</p><h1 className="mt-4 font-display text-5xl font-semibold leading-[1.02] tracking-[-.06em] sm:text-6xl">{partner ? <>Tu cocina.<br />Más cerca de tus clientes.</> : <>Tu próxima ruta<br />puede empezar con PIKI.</>}</h1><p className="mt-5 max-w-xl text-base leading-relaxed text-[#5e6b61]">{partner ? "Únete como restaurante a una alternativa de delivery que pone el comercio local en el centro. Cuéntanos dónde estás y hablemos de las condiciones para tu negocio." : "¿Quieres repartir con PIKI? Cuéntanos en qué municipio estás, con qué vehículo y tu disponibilidad. El equipo valorará tu solicitud según las necesidades reales de cada zona."}</p><a href="#solicitud" className="mt-6 inline-flex min-h-12 items-center gap-3 rounded-xl bg-[#171715] px-6 font-extrabold text-[#FFD72E]">{partner ? "Quiero información para mi restaurante" : "Quiero enviar mi solicitud"}<ArrowRight className="h-4 w-4" /></a><p className="mt-4 text-xs leading-relaxed text-[#68746a]">Solicitudes en España · Incorporación revisada · Sin alta automática</p></div>
        <div className="overflow-hidden rounded-[2rem] border border-[#eddd8e] bg-[#FFD72E]"><img src={partner ? "/piki-join-banner.png" : "/piki-hero-rider.jpg"} alt={partner ? "PIKI: pide, recibe, disfruta, con su mascota de reparto" : "La mascota PIKI con casco en su scooter de reparto"} width={partner ? 463 : 2560} height={partner ? 174 : 1440} className="h-auto w-full object-contain" fetchPriority="high" /></div>
      </section>
      <section aria-label="Cómo colaboramos" className="mx-auto grid max-w-7xl gap-4 px-5 pb-12 sm:px-8 md:grid-cols-3">{benefits.map(({ icon: Icon, title, description }) => <article key={title} className="rounded-2xl border border-[#e9dfd5] bg-white p-6"><Icon className="h-6 w-6 text-[#6b5b18]" /><h2 className="mt-4 text-lg font-extrabold">{title}</h2><p className="mt-2 text-sm leading-relaxed text-[#5e6b61]">{description}</p></article>)}</section>
      <section id="solicitud" className="mx-auto grid max-w-7xl scroll-mt-6 gap-8 px-5 pb-16 sm:px-8 lg:grid-cols-[.8fr_1.2fr]">
        <div className="rounded-[2rem] bg-[#171715] p-7 text-[#FFFDF5] sm:p-9"><p className="text-xs font-extrabold uppercase tracking-[.16em] text-[#FFD72E]">Empecemos por conocernos</p><h2 className="mt-4 font-display text-3xl font-semibold leading-tight tracking-[-.04em]">{partner ? "Del primer contacto a una colaboración acordada." : "Una solicitud sencilla. Una revisión real."}</h2><ol className="mt-6 space-y-5 text-sm leading-relaxed">{["Envía tus datos y selecciona tu municipio.", "El equipo revisará la solicitud y la situación de la zona.", partner ? "Si procede, acordaremos condiciones, catálogo y siguientes pasos." : "Si procede, hablaremos de documentación y condiciones de incorporación."].map((step, index) => <li key={step} className="flex items-start gap-3"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#FFD72E] font-extrabold text-[#171715]">{index + 1}</span><span>{step}</span></li>)}</ol><p className="mt-8 border-t border-white/20 pt-5 text-xs leading-relaxed text-[#ddd4c7]">La expansión es por fases. Recibir una solicitud nacional no significa que el reparto esté activo en ese municipio ni garantiza aceptación o fecha de apertura.</p><p className="mt-4 text-xs leading-relaxed text-[#ddd4c7]">Municipios del catálogo oficial del <a href="https://www.ine.es/" target="_blank" rel="noopener noreferrer" className="underline">INE</a>, normalizados por el servicio de PIKI. No escribimos ni asignamos localidades inventadas.</p></div>
        <article className="rounded-[2rem] border border-[#e9dfd5] bg-white p-6 shadow-[0_12px_40px_rgba(55,45,35,.04)] sm:p-8">
          <div className="flex items-center gap-3">{partner ? <Store className="h-6 w-6" /> : <Bike className="h-6 w-6" />}<h2 className="font-display text-3xl font-semibold tracking-[-.04em]">{partner ? "Hablemos de tu restaurante" : "Solicitud rápida de repartidor"}</h2></div>
          {!partner && <p className="mt-4 rounded-xl bg-[#fff8d8] p-3 text-sm leading-relaxed text-[#5c4d10]"><strong>Zonas operativas activas: Xàtiva, Canals y Algemesí.</strong> No necesitas subir documentos ahora: completa estos 5 datos rápidos y confirma tu entrevista por WhatsApp.</p>}
          {receipt ? <div role="status" aria-live="polite" className="mt-6 rounded-2xl bg-[#e9f8f2] p-6"><CheckCircle2 className="h-7 w-7 text-[#16856f]" /><h3 className="mt-3 font-extrabold">Solicitud recibida</h3><p className="mt-2 text-sm leading-relaxed">{receipt.message}</p>{!partner && <><p className="mt-3 rounded-xl border border-[#bfe6d7] bg-white px-4 py-3 text-sm font-bold text-[#171715]">Código de solicitud: <span className="font-mono">{receipt.code}</span> · Zona: {receipt.zoneName}</p><a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#25D366] px-5 py-3 text-center text-sm font-extrabold text-[#111b21] shadow-sm transition hover:bg-[#1ebe5d]"><MessageCircle className="h-5 w-5 shrink-0" />Confirmar entrevista rápida por WhatsApp</a><p className="mt-3 text-xs leading-relaxed text-[#4f5d54]">Te pediremos DNI/NIE, carné y Número de Seguridad Social solo tras confirmar tu entrevista y antes de tramitar el alta.</p></>}<p className="mt-3 text-xs leading-relaxed text-[#5e6b61]">No se ha creado una cuenta ni activado una colaboración. El equipo revisará la solicitud.</p></div> : <form aria-label={partner ? "Solicitud de restaurante" : "Solicitud de repartidor"} onSubmit={submit} className="mt-6 space-y-4">
            <fieldset disabled={sending} className="space-y-4 disabled:opacity-70">
              <Field label={partner ? "Nombre del restaurante o comercio" : "Nombre y apellidos"} value={form.name} onChange={value => change("name", value)} autoComplete={partner ? "organization" : "name"} maxLength={160} required />
              <div className="grid gap-4 sm:grid-cols-2"><Field label="Email de contacto" type="email" value={form.email} onChange={value => change("email", value)} autoComplete="email" maxLength={254} required /><Field label={partner ? "Teléfono de contacto" : "Teléfono móvil (con WhatsApp)"} type="tel" value={form.phone} onChange={value => change("phone", value)} autoComplete="tel" maxLength={32} required /></div>
              <RecruitmentAreaFields t={t} target={target} idPrefix={`landing-${target}`} areas={areas} status={areasStatus} error={areasError} provinceCode={form.provinceCode} localitySelectionKey={form.localitySelectionKey} onRetry={loadAreas} onProvinceChange={provinceCode => setForm(current => ({ ...current, provinceCode, localitySelectionKey: "" }))} onLocalityChange={value => change("localitySelectionKey", value)} />
              {!partner && <><label className="grid gap-2 text-sm font-bold">Vehículo<select value={form.vehicle} onChange={event => change("vehicle", event.target.value)} className="rounded-xl border border-[#e2d8cd] bg-white px-3 py-3 font-normal focus:outline-2 focus:outline-[#171715]">{[["motorcycle", "Moto propia"], ["scooter", "Scooter"], ["electric_bike", "Bicicleta eléctrica"], ["bike", "Bicicleta"], ["electric_scooter", "Patinete eléctrico"], ["car", "Coche"]].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><div className="space-y-2"><label className="grid gap-2 text-sm font-bold">Situación laboral<select value={form.employmentStatus} onChange={event => change("employmentStatus", event.target.value)} className="rounded-xl border border-[#e2d8cd] bg-white px-3 py-3 font-normal focus:outline-2 focus:outline-[#171715]">{[["autonomo", "Autónomo"], ["contrato", "Busco contrato"], ["indiferente", "Indiferente"]].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><Field label="Disponibilidad (opcional, la confirmamos por WhatsApp)" value={form.availability} onChange={value => change("availability", value)} maxLength={160} /><div className="flex flex-wrap gap-2">{["Fines de semana", "Entre semana", "Comidas y cenas", "Jornada completa"].map(preset => <button key={preset} type="button" onClick={() => change("availability", preset)} className={`rounded-full border px-3 py-1 text-xs font-bold transition ${form.availability === preset ? "border-[#171715] bg-[#171715] text-[#FFD72E]" : "border-[#e2d8cd] bg-[#fffaf0] text-[#4c4637] hover:border-[#171715]"}`}>{preset}</button>)}</div></div></>}
              <PrivacyConsent t={t} checked={form.privacyNoticeAccepted} onChange={value => change("privacyNoticeAccepted", value)} /><ResponsibleDeclaration t={t} kind={partner ? "partner" : "rider"} checked={form.responsibleDeclarationAccepted} onChange={value => change("responsibleDeclarationAccepted", value)} /><Honeypot t={t} />
            </fieldset>
            {error && <p role="alert" className="rounded-xl bg-[#fff3ee] p-4 text-sm leading-relaxed text-[#8a3a1f]">{error}</p>}
            <button type="submit" disabled={sending || !selection || !form.privacyNoticeAccepted || !form.responsibleDeclarationAccepted} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#FFD72E] px-5 font-extrabold disabled:opacity-50">{sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}{sending ? "Enviando solicitud…" : "Enviar solicitud"}</button>
            <p className="text-xs leading-relaxed text-[#68746a]">Estado inicial: Pendiente de contacto. La documentación y el alta en Seguridad Social se verificarán en la fase siguiente antes de crear credenciales o permitir conexión y pedidos.</p>
          </form>}
        </article>
      </section>
    </main>
    <footer className="border-t border-[#e9dfd5] bg-[#f7f3ed]"><div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-5 px-5 py-8 text-sm sm:px-8"><strong className="font-display text-2xl tracking-[-.05em]">PIKI</strong><nav aria-label="Enlaces del pie" className="flex flex-wrap gap-x-5 gap-y-3 font-bold"><Link href="/">Pedir con PIKI</Link><Link href="/unete-como-restaurante">Únete como restaurante</Link><Link href="/repartidores">Repartidores</Link><a href="/legal/politica-privacidad">Privacidad</a></nav><p className="w-full text-xs leading-relaxed text-[#68746a]">Solicitudes nacionales, operación local. Cobertura y condiciones se confirman por separado.</p></div></footer>
  </div>;
}
