import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, CheckCircle2, Loader2, MapPin, Search, Sparkles } from "lucide-react";
import { resolveExpansion, submitExpansionDemand, validExpansionContact, type ExpansionResolution } from "@/lib/expansion";

export function ExpansionSearch({ onResolution, onBrowse, onUseLocation, embedded = false, placeholderCity, inputPlaceholder }: { onResolution: (result: ExpansionResolution | null) => void; onBrowse: () => void; onUseLocation?: () => void; embedded?: boolean; placeholderCity?: string; inputPlaceholder?: string }) {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<ExpansionResolution[]>([]);
  const [selected, setSelected] = useState<ExpansionResolution | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [contact, setContact] = useState("");
  const [consent, setConsent] = useState(false);
  const [sending, setSending] = useState(false);
  const [receipt, setReceipt] = useState("");
  const request = useRef<AbortController | null>(null);
  const demandRequest = useRef<AbortController | null>(null);
  const version = useRef(0);
  const resultsRef = useRef<HTMLDivElement>(null);
  useEffect(() => () => { version.current += 1; request.current?.abort(); demandRequest.current?.abort(); }, []);

  const reset = () => {
    version.current += 1;
    request.current?.abort(); demandRequest.current?.abort();
    setLoading(false); setSending(false); setResults([]); setSelected(null); setMessage(""); setError(""); setReceipt(""); setContact(""); setConsent(false);
    onResolution(null);
  };
  const choose = (result: ExpansionResolution) => {
    setSelected(result); setResults([]); setContact(""); setConsent(false); setReceipt(""); setError("");
    onResolution(result);
  };
  const search = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    reset();
    if (!query.trim()) { setMessage("Escribe tu calle y ciudad, o un código postal, para encontrar tu zona."); return; }
    const controller = new AbortController(); request.current = controller;
    const currentVersion = version.current;
    setLoading(true);
    try {
      const response = await resolveExpansion(query, controller.signal);
      if (controller.signal.aborted || currentVersion !== version.current) return;
      if (response.results.length === 1) choose(response.results[0]);
      else if (response.results.length > 1) {
        setResults(response.results); setMessage("Hemos encontrado varias ubicaciones. Elige la tuya para continuar.");
        requestAnimationFrame(() => resultsRef.current?.focus());
      } else setMessage(response.message || "Vamos a precisar tu zona: añade el nombre de la ciudad al CP o escribe la calle, el número y la ciudad.");
    } catch (failure) {
      if (controller.signal.aborted || currentVersion !== version.current) return;
      setError(failure instanceof Error ? failure.message : "No hemos podido consultar tu zona. Reinténtalo.");
    } finally {
      if (currentVersion === version.current) setLoading(false);
      if (request.current === controller) request.current = null;
    }
  };
  const joinWaitlist = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected || sending) return;
    const website = new FormData(event.currentTarget).get("website");
    if (typeof website === "string" && website.trim()) return;
    const controller = new AbortController(); demandRequest.current = controller;
    const currentVersion = version.current;
    setError(""); setSending(true);
    try {
      const confirmedReceipt = await submitExpansionDemand(selected, contact, consent, "", controller.signal);
      if (controller.signal.aborted || currentVersion !== version.current) return;
      setReceipt(confirmedReceipt); setContact(""); setConsent(false);
    } catch (failure) {
      if (controller.signal.aborted || currentVersion !== version.current) return;
      setError(failure instanceof Error ? failure.message : "No hemos podido confirmar tu solicitud. Reinténtalo.");
    } finally {
      if (currentVersion === version.current) setSending(false);
      if (demandRequest.current === controller) demandRequest.current = null;
    }
  };

  return <div className={embedded ? "home-address-search" : "overflow-hidden rounded-[2rem] border border-[#eddd8e] bg-[#FFD72E] shadow-[0_14px_38px_rgba(99,70,13,.08)]"}>
    <div className={embedded ? "home-address-inner" : "grid items-center gap-4 p-6 sm:p-9 lg:grid-cols-[1fr_280px]"}>
      <div>
        {!embedded && <><p className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-[.16em]"><Sparkles className="h-4 w-4" /> Tu barrio. Tus favoritos. PIKI.</p><h1 className="mt-4 max-w-3xl font-display text-3xl font-semibold leading-[1.06] tracking-[-.05em] sm:text-5xl">¿Dónde te lo llevamos?</h1></>}
        <p id="expansion-search-help" className={embedded ? "sr-only" : "mt-4 max-w-xl text-sm leading-relaxed text-[#494326]"}>{embedded ? "Escribe tu calle y número para consultar las opciones de tu zona." : "Busca tu dirección o CP en Xàtiva, Algemesí, Canals u otra localidad. El código postal permite explorar; la disponibilidad del reparto se comprueba con la dirección completa, el comercio y el horario."}</p>
        <form aria-label="Buscar mi zona" onSubmit={search} className={embedded ? "" : "mt-6"}>
          <label htmlFor="expansion-query" className="sr-only">Dirección o código postal</label>
          <div className={`flex flex-col gap-2 sm:flex-row ${embedded ? "rounded-2xl border border-[#2c2f36] bg-[#12141a] p-2 focus-within:border-[#f5a623]" : "rounded-2xl border border-[#2c2f36] bg-[#12141a] p-2 focus-within:border-[#f5a623]"}`}>
            <div className="flex min-w-0 flex-1 items-center gap-2 px-2"><MapPin className={`h-5 w-5 shrink-0 ${embedded ? "text-[#f5a623]" : "text-[#6b5b18]"}`} /><input id="expansion-query" type="search" value={query} onChange={(event) => { reset(); setQuery(event.target.value); }} maxLength={280} autoComplete="street-address" placeholder={inputPlaceholder || (embedded ? (placeholderCity ? `Introduce tu calle y número en ${placeholderCity}…` : "Introduce tu calle, número y ciudad…") : "Calle, número y ciudad, o CP")} aria-describedby="expansion-search-help" className={`min-h-12 w-full min-w-0 bg-transparent text-base outline-none ${embedded ? "text-white placeholder:text-[#7d8593]" : ""}`} /></div>
            <button className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 font-extrabold disabled:opacity-60 ${embedded ? "bg-[#f5a623] text-[#171a20] hover:bg-[#ffb840]" : "bg-[#171715] text-white"}`} disabled={loading}>{loading ? <Loader2 className="h-4 w-4 animate-spin" /> : embedded ? <span>Buscar cena</span> : <Search className="h-4 w-4" />}{loading ? "Consultando…" : embedded ? "→" : "Consultar delivery"}</button>
          </div>
          {loading && <div className="mt-3 flex items-center gap-4 text-sm" role="status"><span>Buscando tu ubicación…</span><button type="button" onClick={reset} className="font-bold underline">Cancelar búsqueda</button></div>}
        </form>
        {embedded && <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          {onUseLocation && <button type="button" onClick={() => { reset(); onUseLocation(); }} className="inline-flex items-center gap-1 text-xs font-bold text-[#f5a623]"><MapPin className="h-3.5 w-3.5" /> Usar mi ubicación actual</button>}
          <button type="button" onClick={() => { reset(); onBrowse(); }} className="inline-flex items-center gap-1 text-xs font-bold text-[#a7adb8] underline underline-offset-4">Prefiero explorar sin dirección <ArrowRight className="h-3.5 w-3.5" /></button>
        </div>}
        {!embedded && <div className="mt-4 flex flex-wrap items-center gap-4">
          {onUseLocation && <button type="button" onClick={() => { reset(); onUseLocation(); }} className="inline-flex items-center gap-2 rounded-full border border-[#2c2f36] bg-[#171a20] px-4 py-2.5 text-sm font-extrabold text-white"><MapPin className="h-4 w-4 text-[#f5a623]" />📍 Usar mi ubicación actual</button>}
          <button type="button" onClick={() => { reset(); onBrowse(); }} className="text-sm font-bold text-[#a7adb8] underline underline-offset-4">Prefiero explorar sin dirección <ArrowRight className="ml-1 inline h-4 w-4" /></button>
        </div>}
      </div>
      {!embedded && <img src="/piki-official-mascot.png" alt="La abeja PIKI en su scooter amarilla" width={280} height={280} className="hidden w-full object-contain lg:block" />}
    </div>
    {(message || results.length > 0) && <div ref={resultsRef} tabIndex={-1} className="mx-6 mb-6 rounded-2xl border border-[#23262e] bg-[#12141a] p-5 text-white outline-none focus:ring-2 focus:ring-[#f5a623] sm:mx-9" role="status" aria-live="polite">
      <p className="text-sm leading-relaxed">{message}</p>
      {results.length > 0 && <ul className="mt-4 grid gap-2" aria-label="Elige tu ubicación">{results.map((result, index) => <li key={`${result.resolutionToken}-${index}`}><button type="button" onClick={() => choose(result)} className="flex w-full items-center justify-between gap-3 rounded-xl border border-[#2c2f36] bg-[#171a20] p-4 text-left text-white transition hover:border-[#f5a623] focus-visible:outline-2 focus-visible:outline-[#f5a623]"><span><strong className="block text-sm">{result.label}</strong><span className="text-xs text-[#a7adb8]">{result.postalCode} · {result.city} · {result.province}</span></span><ArrowRight className="h-4 w-4 shrink-0" /></button></li>)}</ul>}
    </div>}
    {selected && selected.coverage !== "not_covered" && <div className="mx-6 mb-6 rounded-2xl border border-[#23262e] bg-[#12141a] p-5 text-white sm:mx-9" role="status">
      <p className="font-extrabold">Consulta las opciones de delivery disponibles en {selected.city}</p>
      <p className="mt-1 text-sm leading-relaxed text-[#a7adb8]">{selected.postalCode} · {selected.province}. {selected.precision === "address" ? "Revisa tu dirección y el punto del mapa antes de pedir." : "El código postal permite explorar, pero no confirma el reparto a tu puerta. Necesitarás una dirección real antes de pedir."}</p>
    </div>}
    {selected?.coverage === "not_covered" && <div className="grid gap-6 bg-[#171715] p-6 text-[#fffdf5] sm:p-9 lg:grid-cols-[1fr_1fr]" data-expansion-waitlist>
      <div><p className="text-xs font-extrabold uppercase tracking-[.16em] text-[#FFD72E]">Tu ciudad también cuenta</p><h2 className="mt-3 font-display text-3xl font-semibold leading-tight tracking-[-.04em]">¡Estamos expandiéndonos por toda España y queremos llegar a {selected.city}!</h2><p className="mt-4 text-sm leading-relaxed text-[#eee4da]">Déjanos tu teléfono o email para avisarte en cuanto abramos.</p><p className="mt-2 text-xs text-[#d7cdbd]">{selected.postalCode} · {selected.city} · {selected.province}. Todavía no tenemos reparto confirmado en esta ubicación.</p><div className="mt-5 rounded-2xl border border-[#756429] bg-[#2b281b] p-4 text-sm leading-relaxed"><strong className="text-[#FFD72E]">Condiciones de lanzamiento por confirmar</strong><p className="mt-1">Te informaremos de las promociones que estén vigentes cuando se active tu zona. La campaña actual no garantiza una oferta futura.</p></div></div>
      {receipt ? <div role="status" aria-live="polite" className="self-start rounded-2xl border border-[#2c2f36] bg-[#12141a] p-6 text-white"><CheckCircle2 className="h-8 w-8 text-[#16856f]" /><h3 className="mt-3 text-xl font-extrabold">Solicitud recibida</h3><p className="mt-2 text-sm leading-relaxed">{receipt}</p><p className="mt-3 text-xs text-[#a7adb8]">No hay una fecha de apertura confirmada. La oferta se concretará cuando se active tu zona.</p></div> : <form aria-label="Avisarme cuando PIKI llegue" onSubmit={joinWaitlist} className="self-start rounded-2xl border border-[#2c2f36] bg-[#12141a] p-6 text-white">
        <label className="grid gap-2 text-sm font-extrabold" htmlFor="expansion-contact">Teléfono o email<input id="expansion-contact" type="text" inputMode="email" autoComplete="off" maxLength={254} required value={contact} onChange={(event) => { setContact(event.target.value); setError(""); }} disabled={sending} placeholder="Tu teléfono español o email" aria-describedby="expansion-contact-help" className="min-h-12 rounded-xl border border-[#2c2f36] bg-[#0b0d12] px-3 font-normal text-white placeholder:text-[#7d8593] focus:outline-2 focus:outline-[#f5a623]" /></label>
        <p id="expansion-contact-help" className="mt-2 text-xs leading-relaxed text-[#a7adb8]">Solo necesitamos un contacto: teléfono español o correo electrónico.</p>
        <label className="mt-4 flex items-start gap-3 text-xs leading-relaxed"><input type="checkbox" required checked={consent} onChange={(event) => setConsent(event.target.checked)} disabled={sending} className="mt-1 h-4 w-4 shrink-0" /><span>He leído la <a href="/legal/politica-privacidad" target="_blank" rel="noopener noreferrer" className="font-bold underline">política de privacidad</a> y acepto que PIKI me avise de la apertura en mi zona y de las condiciones promocionales que se confirmen al abrir.</span></label>
        <div aria-hidden="true" className="absolute -left-[10000px] h-px w-px overflow-hidden"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
        <button disabled={sending || !consent || !validExpansionContact(contact)} className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#FFD72E] px-4 font-extrabold disabled:opacity-50">{sending && <Loader2 className="h-4 w-4 animate-spin" />}{sending ? "Enviando…" : "Avisadme cuando lleguéis"}</button>
      </form>}
    </div>}
    {error && <p role="alert" className="m-6 rounded-xl border border-[#7a3b26] bg-[#2a1710] p-4 text-sm text-[#ffb59d] sm:mx-9">{error}</p>}
    <p className={embedded ? "sr-only" : "px-6 pb-5 pt-3 text-[11px] leading-relaxed text-[#494326] sm:px-9"}>Datos postales: <a href="https://www.geonames.org/" target="_blank" rel="noopener noreferrer" className="underline">GeoNames</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer" className="underline">CC BY 4.0</a>. Municipios del catálogo oficial INE. La búsqueda puede necesitar una dirección más precisa.</p>
  </div>;
}
