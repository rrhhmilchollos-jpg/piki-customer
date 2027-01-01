import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowRight, Bike, CheckCircle2, Handshake, Loader2, MapPin, Store, Zap } from "lucide-react";
import { Link } from "wouter";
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
import { joinDictionaries, joinLanguages, localiseJoinError, localiseJoinReceipt, type JoinTranslator } from "./join-i18n/messages";
import { useJoinI18n } from "./join-i18n/useJoinI18n";
import { useJoinNotifications } from "./join-i18n/useJoinNotifications";

const API_URL = (import.meta.env.VITE_API_URL ?? "https://api.pikidelivery.com").replace(/\/$/, "");
const REQUEST_TIMEOUT_MS = 15_000;
type Vehicle = "bicycle" | "bike" | "electric_bike" | "electric_scooter" | "motorbike" | "motorcycle" | "scooter" | "car";
type LeadStatus = "idle" | "loading" | "success";
type AreasStatus = "loading" | "ready" | "error";
type LeadResponse = { message?: string; error?: string };

const vehicles: readonly Vehicle[] = ["bicycle", "bike", "electric_bike", "electric_scooter", "motorbike", "motorcycle", "scooter", "car"];
const employmentStatuses = ["autonomo", "contrato", "indiferente"] as const;

async function submitLead(path: string, body: Record<string, unknown>): Promise<LeadResponse> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`${API_URL}${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: controller.signal });
    const payload: unknown = await response.json().catch(() => null);
    return parsePublicLeadReceipt(payload, response.ok);
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw new Error(joinDictionaries.es["join.errors.submitTimeout"]);
    throw error;
  } finally { window.clearTimeout(timeout); }
}

export default function JoinPiki() {
  const { language, t, changeLanguage, currentTranslator } = useJoinI18n();
  const notify = useJoinNotifications(language, currentTranslator);
  const [areas, setAreas] = useState<RecruitmentAreas | null>(null);
  const [areasStatus, setAreasStatus] = useState<AreasStatus>("loading");
  const [areasError, setAreasError] = useState("");
  // Translate only the initial/default value. Never rewrite an editable value
  // (or any other form data/consent/selection) when the language changes.
  const [rider, setRider] = useState(() => ({ name: "", email: "", phone: "", provinceCode: "", localitySelectionKey: "", vehicle: "electric_bike" as Vehicle, employmentStatus: "indiferente" as "autonomo" | "contrato" | "indiferente", availability: t("join.rider.availability.default"), privacyNoticeAccepted: false, responsibleDeclarationAccepted: false }));
  const [partner, setPartner] = useState({ name: "", email: "", phone: "", provinceCode: "", localitySelectionKey: "", privacyNoticeAccepted: false, responsibleDeclarationAccepted: false });
  const [riderState, setRiderState] = useState<LeadStatus>("idle");
  const [partnerState, setPartnerState] = useState<LeadStatus>("idle");
  const [riderError, setRiderError] = useState("");
  const [partnerError, setPartnerError] = useState("");
  const [selectedTarget, setSelectedTarget] = useState<RecruitmentTarget | null>(null);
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
      setAreasError(error instanceof Error ? error.message : joinDictionaries.es["join.errors.areasFallback"]);
    } finally {
      if (areasRequest.current === controller) areasRequest.current = null;
    }
  }, []);

  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id === "riders" || id === "partners") {
      setSelectedTarget(id === "riders" ? "rider" : "partner");
      const frame = requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: "start" }));
      return () => cancelAnimationFrame(frame);
    }
  }, []);
  useEffect(() => { void loadRecruitmentAreas(); return () => areasRequest.current?.abort(); }, [loadRecruitmentAreas]);

  const riderSelection = getRecruitmentSelection(areas, "rider", rider.provinceCode, rider.localitySelectionKey);
  const partnerSelection = getRecruitmentSelection(areas, "partner", partner.provinceCode, partner.localitySelectionKey);

  const submitRider = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!rider.privacyNoticeAccepted) return notify("error", (noticeT) => ({ title: noticeT("join.validation.privacyRequired") }));
    if (!rider.responsibleDeclarationAccepted) return notify("error", (noticeT) => ({ title: noticeT("join.validation.declarationRequired") }));
    if (!riderSelection) return notify("error", (noticeT) => ({ title: noticeT("join.validation.areaRequired", { target: noticeT("join.areas.target.rider") }) }));
    const website = new FormData(event.currentTarget).get("website");
    if (typeof website === "string" && website.trim()) return;
    setRiderError(""); setRiderState("loading");
    try {
      const payload = await submitLead("/api/v1/public/rider-leads", {
        name: rider.name, email: rider.email, phone: rider.phone, vehicle: rider.vehicle, employmentStatus: rider.employmentStatus, availability: rider.availability, privacyNoticeAccepted: rider.privacyNoticeAccepted, responsibleDeclarationAccepted: rider.responsibleDeclarationAccepted,
        city: riderSelection.locality.name, provinceCode: riderSelection.province.code, localityCode: riderSelection.locality.code, requestedZoneSlug: riderSelection.locality.zoneSlug || undefined, website: "",
      });
      const latestT = currentTranslator();
      setRiderState("success");
      setRider({ name: "", email: "", phone: "", provinceCode: "", localitySelectionKey: "", vehicle: "electric_bike", employmentStatus: "indiferente", availability: latestT("join.rider.availability.default"), privacyNoticeAccepted: false, responsibleDeclarationAccepted: false });
      notify("success", (noticeT) => ({ title: noticeT("join.status.receivedToast"), description: localiseJoinReceipt(payload.message, noticeT, "join.rider.receiptFallback") }));
    } catch (error) {
      const rawMessage = error instanceof Error ? error.message : "";
      setRiderState("idle"); setRiderError(rawMessage || joinDictionaries.es["join.errors.submitFallback"]);
      notify("error", (noticeT) => ({ title: noticeT("join.errors.submitToast"), description: localiseJoinError(rawMessage, noticeT, "join.errors.submitFallback") }));
    }
  };

  const submitPartner = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!partner.privacyNoticeAccepted) return notify("error", (noticeT) => ({ title: noticeT("join.validation.privacyRequired") }));
    if (!partner.responsibleDeclarationAccepted) return notify("error", (noticeT) => ({ title: noticeT("join.validation.declarationRequired") }));
    if (!partnerSelection) return notify("error", (noticeT) => ({ title: noticeT("join.validation.areaRequired", { target: noticeT("join.areas.target.partner") }) }));
    const website = new FormData(event.currentTarget).get("website");
    if (typeof website === "string" && website.trim()) return;
    setPartnerError(""); setPartnerState("loading");
    try {
      const payload = await submitLead("/api/v1/public/partner-leads", {
        name: partner.name, email: partner.email, phone: partner.phone, privacyNoticeAccepted: partner.privacyNoticeAccepted, responsibleDeclarationAccepted: partner.responsibleDeclarationAccepted,
        city: partnerSelection.locality.name, provinceCode: partnerSelection.province.code, localityCode: partnerSelection.locality.code, requestedZoneSlug: partnerSelection.locality.zoneSlug || undefined, website: "",
      });
      setPartnerState("success");
      setPartner({ name: "", email: "", phone: "", provinceCode: "", localitySelectionKey: "", privacyNoticeAccepted: false, responsibleDeclarationAccepted: false });
      notify("success", (noticeT) => ({ title: noticeT("join.status.receivedToast"), description: localiseJoinReceipt(payload.message, noticeT, "join.partner.receiptFallback") }));
    } catch (error) {
      const rawMessage = error instanceof Error ? error.message : "";
      setPartnerState("idle"); setPartnerError(rawMessage || joinDictionaries.es["join.errors.submitFallback"]);
      notify("error", (noticeT) => ({ title: noticeT("join.errors.submitToast"), description: localiseJoinError(rawMessage, noticeT, "join.errors.submitFallback") }));
    }
  };

  return <main lang={language} className="min-h-screen bg-[#f7f3ed] text-[#171715]">
    <header className="border-b border-[#eadfd3] bg-[#fffdf8]">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-5 sm:px-8">
        <Link href="/" className="font-display text-2xl font-black tracking-[-.06em]">PIKI<span className="text-[#dc5c35]">.</span></Link>
        <nav className="flex flex-wrap items-center gap-4 text-sm font-bold text-[#5e6b61]" aria-label={t("join.nav.ariaLabel")}>
          <Link href="/noticias" className="hover:text-[#171715]">{t("join.nav.news")}</Link>
          <Link href="/" className="hover:text-[#171715]">{t("join.nav.backToOrder")} <ArrowRight className="ml-1 inline h-4 w-4" /></Link>
        </nav>
        <div className="grid gap-1 text-xs text-[#5e6b61]">
          <label htmlFor="join-language" className="flex items-center gap-2 font-bold">{t("join.language.label")}
            <select id="join-language" value={language} onChange={(event) => changeLanguage(event.target.value)} aria-label={t("join.language.selectAriaLabel")} aria-describedby="join-language-notice" className="rounded-xl border border-[#e2d8cd] bg-white px-3 py-2 font-normal outline-none focus:border-[#dc5c35]">
              {joinLanguages.map(option => <option key={option.code} value={option.code} lang={option.code}>{option.label}</option>)}
            </select>
          </label>
          <p id="join-language-notice" className="max-w-sm leading-relaxed">{t("join.language.storageNotice")}</p>
        </div>
      </div>
    </header>
    <section className="mx-auto max-w-7xl px-5 pb-12 pt-14 sm:px-8 sm:pt-20">
      <div className="mb-10 overflow-hidden rounded-[1.75rem] border border-[#e7d92c] bg-[#ffd72e]"><img src="/piki-join-banner.png" alt={t("join.hero.bannerAlt")} className="h-auto w-full object-cover" /></div>
      <div className="max-w-3xl"><p className="text-xs font-black uppercase tracking-[.2em] text-[#171715]">{t("join.hero.eyebrow")}</p><h1 className="mt-4 font-display text-5xl font-semibold leading-[.98] tracking-[-.07em] sm:text-7xl">{t("join.hero.title")}</h1><p className="mt-6 max-w-2xl text-lg leading-relaxed text-[#66736a]">{t("join.hero.description")}</p></div>
      <div role="group" aria-label={t("join.hero.eyebrow")} className="mt-8 grid gap-4 sm:grid-cols-2">
        <button type="button" data-join-target="partners" aria-pressed={selectedTarget === "partner"} onClick={() => setSelectedTarget("partner")} className={`rounded-2xl border px-6 py-5 text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#dc5c35] ${selectedTarget === "partner" ? "border-[#171715] bg-[#ffd72e]" : "border-[#eadfd3] bg-white hover:border-[#dc5c35]"}`}>
          <span className="flex items-center gap-2 font-black"><Store className="h-5 w-5" />{t("join.partner.title")}</span>
          <span className="mt-2 block text-sm leading-relaxed">{t("join.partner.description")}</span>
          <span className="mt-4 inline-flex items-center font-extrabold">{t("join.hero.partnerAction")} <ArrowRight className="ml-2 h-4 w-4" /></span>
        </button>
        <button type="button" data-join-target="riders" aria-pressed={selectedTarget === "rider"} onClick={() => setSelectedTarget("rider")} className={`rounded-2xl border px-6 py-5 text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#dc5c35] ${selectedTarget === "rider" ? "border-[#171715] bg-[#171715] text-white" : "border-[#eadfd3] bg-white hover:border-[#dc5c35]"}`}>
          <span className="flex items-center gap-2 font-black"><Bike className="h-5 w-5" />{t("join.rider.title")}</span>
          <span className={`mt-2 block text-sm leading-relaxed ${selectedTarget === "rider" ? "text-white/80" : "text-[#6c786e]"}`}>{t("join.rider.description")}</span>
          <span className="mt-4 inline-flex items-center font-extrabold">{t("join.hero.riderAction")} <ArrowRight className="ml-2 h-4 w-4" /></span>
        </button>
      </div>
      <div className="mt-10 grid gap-4 sm:grid-cols-3"><Benefit icon={MapPin} title={t("join.benefits.openApplications.title")} text={t("join.benefits.openApplications.description")} /><Benefit icon={Zap} title={t("join.benefits.coverage.title")} text={t("join.benefits.coverage.description")} /><Benefit icon={Handshake} title={t("join.benefits.stages.title")} text={t("join.benefits.stages.description")} /></div>
    </section>
    <section className="mx-auto grid max-w-4xl gap-8 px-5 pb-20 sm:px-8" aria-live="polite">
      {selectedTarget === "rider" && <FormShell t={t} id="riders" icon={Bike} eyebrow={t("join.rider.eyebrow")} title={t("join.rider.title")} description={t("join.rider.description")} success={riderState === "success"}>
        <form onSubmit={submitRider} className="space-y-4">
          <Field label={t("join.rider.fields.name")} value={rider.name} onChange={(value) => setRider({ ...rider, name: value })} autoComplete="name" maxLength={160} required />
          <div className="grid gap-4 sm:grid-cols-2"><Field label={t("join.rider.fields.email")} type="email" value={rider.email} onChange={(value) => setRider({ ...rider, email: value })} autoComplete="email" maxLength={254} required /><Field label={t("join.fields.phone")} type="tel" value={rider.phone} onChange={(value) => setRider({ ...rider, phone: value })} autoComplete="tel" maxLength={32} required /></div>
          <RecruitmentAreaFields t={t} target="rider" idPrefix="rider" areas={areas} status={areasStatus} error={areasError} provinceCode={rider.provinceCode} localitySelectionKey={rider.localitySelectionKey} onRetry={loadRecruitmentAreas} onProvinceChange={(provinceCode) => setRider((current) => ({ ...current, provinceCode, localitySelectionKey: "" }))} onLocalityChange={(localitySelectionKey) => setRider((current) => ({ ...current, localitySelectionKey }))} />
          <label className="grid gap-2 text-sm font-bold">{t("join.rider.fields.vehicle")}<select value={rider.vehicle} onChange={(event) => setRider({ ...rider, vehicle: event.target.value as Vehicle })} className="rounded-xl border border-[#e2d8cd] bg-white px-3 py-3 font-normal outline-none focus:border-[#dc5c35]">{vehicles.map(value => <option key={value} value={value}>{t(`join.vehicles.${value}`)}</option>)}</select></label>
          <label className="grid gap-2 text-sm font-bold">{t("join.rider.fields.employmentStatus")}<select value={rider.employmentStatus} onChange={(event) => setRider({ ...rider, employmentStatus: event.target.value as "autonomo" | "contrato" | "indiferente" })} className="rounded-xl border border-[#e2d8cd] bg-white px-3 py-3 font-normal outline-none focus:border-[#dc5c35]">{employmentStatuses.map(value => <option key={value} value={value}>{t(`join.rider.employment.${value}`)}</option>)}</select></label>
          <Field label={t("join.rider.fields.availability")} value={rider.availability} onChange={(value) => setRider({ ...rider, availability: value })} maxLength={160} />
          <PrivacyConsent t={t} checked={rider.privacyNoticeAccepted} onChange={(checked) => setRider({ ...rider, privacyNoticeAccepted: checked })} /><ResponsibleDeclaration t={t} kind="rider" checked={rider.responsibleDeclarationAccepted} onChange={(checked) => setRider({ ...rider, responsibleDeclarationAccepted: checked })} /><Honeypot t={t} />
          {riderError && <p role="alert" className="rounded-xl bg-[#fff0e9] px-3 py-2 text-sm font-semibold text-[#a85135]">{localiseJoinError(riderError, t, "join.errors.submitFallback")}</p>}
          <button disabled={riderState === "loading" || !rider.privacyNoticeAccepted || !rider.responsibleDeclarationAccepted || !riderSelection} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#171715] px-5 py-3.5 text-sm font-black text-white disabled:opacity-60">{riderState === "loading" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Bike className="h-4 w-4" />} {t(riderState === "loading" ? "join.status.sending" : "join.rider.submit")}</button>
        </form>
      </FormShell>}
      {selectedTarget === "partner" && <FormShell t={t} id="partners" icon={Store} eyebrow={t("join.partner.eyebrow")} title={t("join.partner.title")} description={t("join.partner.description")} success={partnerState === "success"}>
        <form onSubmit={submitPartner} className="space-y-4">
          <Field label={t("join.partner.fields.name")} value={partner.name} onChange={(value) => setPartner({ ...partner, name: value })} autoComplete="organization" maxLength={160} required />
          <div className="grid gap-4 sm:grid-cols-2"><Field label={t("join.partner.fields.email")} type="email" value={partner.email} onChange={(value) => setPartner({ ...partner, email: value })} autoComplete="email" maxLength={254} required /><Field label={t("join.fields.phone")} type="tel" value={partner.phone} onChange={(value) => setPartner({ ...partner, phone: value })} autoComplete="tel" maxLength={32} required /></div>
          <RecruitmentAreaFields t={t} target="partner" idPrefix="partner" areas={areas} status={areasStatus} error={areasError} provinceCode={partner.provinceCode} localitySelectionKey={partner.localitySelectionKey} onRetry={loadRecruitmentAreas} onProvinceChange={(provinceCode) => setPartner((current) => ({ ...current, provinceCode, localitySelectionKey: "" }))} onLocalityChange={(localitySelectionKey) => setPartner((current) => ({ ...current, localitySelectionKey }))} />
          <div className="rounded-xl bg-[#fff4be] p-4 text-sm leading-relaxed text-[#5d531f]"><strong>{t("join.partner.terms.heading")}</strong>{t("join.partner.terms.body")}</div>
          <PrivacyConsent t={t} checked={partner.privacyNoticeAccepted} onChange={(checked) => setPartner({ ...partner, privacyNoticeAccepted: checked })} /><ResponsibleDeclaration t={t} kind="partner" checked={partner.responsibleDeclarationAccepted} onChange={(checked) => setPartner({ ...partner, responsibleDeclarationAccepted: checked })} /><Honeypot t={t} />
          {partnerError && <p role="alert" className="rounded-xl bg-[#fff0e9] px-3 py-2 text-sm font-semibold text-[#a85135]">{localiseJoinError(partnerError, t, "join.errors.submitFallback")}</p>}
          <button disabled={partnerState === "loading" || !partner.privacyNoticeAccepted || !partner.responsibleDeclarationAccepted || !partnerSelection} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#ffd72e] px-5 py-3.5 text-sm font-black text-[#171715] disabled:opacity-60">{partnerState === "loading" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Store className="h-4 w-4" />} {t(partnerState === "loading" ? "join.status.sending" : "join.partner.submit")}</button>
        </form>
      </FormShell>}
    </section>
  </main>;
}

export function RecruitmentAreaFields({ t, target, idPrefix, areas, status, error, provinceCode, localitySelectionKey, onRetry, onProvinceChange, onLocalityChange }: { t: JoinTranslator; target: RecruitmentTarget; idPrefix: string; areas: RecruitmentAreas | null; status: AreasStatus; error: string; provinceCode: string; localitySelectionKey: string; onRetry: () => void; onProvinceChange: (provinceCode: string) => void; onLocalityChange: (localitySelectionKey: string) => void }) {
  const [localityQuery, setLocalityQuery] = useState("");
  useEffect(() => { setLocalityQuery(""); }, [provinceCode]);
  const provinces = areas ? availableRecruitmentProvinces(areas, target) : [];
  const localities = areas ? availableRecruitmentLocalities(areas, target, provinceCode) : [];
  const selection = getRecruitmentSelection(areas, target, provinceCode, localitySelectionKey);
  const filtered = filterRecruitmentLocalities(localities, localityQuery);
  const visibleLocalities = selection && !filtered.includes(selection.locality) ? [...filtered, selection.locality] : filtered;
  const unavailable = status !== "ready";
  // Reuse the existing helper's decision: full coverage still has no message.
  const coverageMessage = selection ? recruitmentCoverageMessage(selection.locality) : null;
  const targetLabel = t(target === "rider" ? "join.areas.target.rider" : "join.areas.target.partner");
  return <fieldset className="grid gap-4" aria-describedby={`${idPrefix}-areas-status`}>
    <legend className="text-sm font-bold">{t("join.areas.legend")}</legend>
    <label className="grid gap-2 text-sm font-bold">{t("join.areas.searchLabel")}<input id={`${idPrefix}-locality-search`} type="search" value={localityQuery} onChange={(event) => setLocalityQuery(event.target.value)} placeholder={t("join.areas.searchPlaceholder")} maxLength={120} disabled={unavailable || !provinceCode} className="rounded-xl border border-[#e2d8cd] bg-white px-3 py-3 font-normal outline-none focus:border-[#dc5c35] disabled:bg-[#f4efe8]" /></label>
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="grid gap-2 text-sm font-bold">{t("join.areas.provinceLabel")}<select id={`${idPrefix}-province`} value={provinceCode} onChange={(event) => onProvinceChange(event.target.value)} required disabled={unavailable} className="rounded-xl border border-[#e2d8cd] bg-white px-3 py-3 font-normal outline-none focus:border-[#dc5c35] disabled:bg-[#f4efe8]"><option value="">{t(status === "loading" ? "join.areas.provinceLoading" : provinces.length ? "join.areas.provincePrompt" : "join.areas.provinceEmpty")}</option>{provinces.map((province) => <option key={province.code} value={province.code}>{province.name}</option>)}</select></label>
      <label className="grid gap-2 text-sm font-bold">{t("join.areas.localityLabel")}<select id={`${idPrefix}-locality`} value={localitySelectionKey} onChange={(event) => onLocalityChange(event.target.value)} required disabled={unavailable || !provinceCode || !visibleLocalities.length} className="rounded-xl border border-[#e2d8cd] bg-white px-3 py-3 font-normal outline-none focus:border-[#dc5c35] disabled:bg-[#f4efe8]"><option value="">{t(!provinceCode ? "join.areas.provinceFirst" : !visibleLocalities.length ? "join.areas.localityNoMatches" : "join.areas.localityPrompt")}</option>{visibleLocalities.map((locality) => { const key = recruitmentLocalitySelectionKey(locality); return <option key={key} value={key}>{locality.intakeMode === "national_interest" ? t("join.areas.localityNationalInterestOption", { locality: locality.name }) : locality.name}</option>; })}</select></label>
    </div>
    <div id={`${idPrefix}-areas-status`}>
      {status === "loading" && <p role="status" className="text-xs leading-relaxed text-[#68746a]">{t("join.areas.loading")}</p>}
      {status === "error" && <div role="alert" className="rounded-xl bg-[#fff0e9] p-3 text-sm leading-relaxed text-[#8a4734]"><p>{localiseJoinError(error, t, "join.errors.areasFallback")}</p><button type="button" onClick={onRetry} className="mt-2 rounded-lg border border-[#d7a18d] bg-white px-3 py-2 text-xs font-extrabold text-[#8a4734]">{t("join.areas.retry")}</button></div>}
      {status === "ready" && !provinces.length && <p role="status" className="rounded-xl bg-[#fffaf0] p-3 text-sm leading-relaxed text-[#6b5c3f]">{t("join.areas.noAvailability", { target: targetLabel })}</p>}
      {status === "ready" && <p className="text-xs leading-relaxed text-[#68746a]">{t("join.areas.coverageNotice")}</p>}
      {selection?.locality.priorityRecruitment && <p className="flex items-center gap-1.5 text-xs font-extrabold text-[#a64a2d]"><span aria-hidden="true">🔥</span><span>{t("join.areas.priorityRecruitment")}</span></p>}
      {coverageMessage && <p className="text-xs leading-relaxed text-[#68746a]">{t(selection?.locality.intakeMode === "national_interest" ? "join.areas.coverage.nationalInterest" : "join.areas.coverage.partial")}</p>}
    </div>
  </fieldset>;
}

function Benefit({ icon: Icon, title, text }: { icon: typeof MapPin; title: string; text: string }) { return <div className="flex gap-3 rounded-2xl border border-[#eadfd3] bg-white p-5"><div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#fff4be]"><Icon className="h-5 w-5" /></div><div><p className="font-black">{title}</p><p className="mt-1 text-sm leading-relaxed text-[#6c786e]">{text}</p></div></div>; }
function FormShell({ t, id, icon: Icon, eyebrow, title, description, success, children }: { t: JoinTranslator; id: string; icon: typeof MapPin; eyebrow: string; title: string; description: string; success: boolean; children: ReactNode }) { return <article id={id} className="scroll-mt-8 rounded-[2rem] border border-[#eadfd3] bg-white p-6 shadow-[0_12px_40px_rgba(55,45,35,.05)] sm:p-8"><div className="flex items-start gap-4"><div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[#fff4be]"><Icon className="h-6 w-6" /></div><div><p className="text-xs font-black uppercase tracking-[.16em] text-[#dc5c35]">{eyebrow}</p><h2 className="mt-1 font-display text-3xl font-semibold tracking-[-.06em]">{title}</h2><p className="mt-2 text-sm leading-relaxed text-[#6c786e]">{description}</p></div></div>{success ? <div className="mt-8 flex items-start gap-3 rounded-2xl bg-[#e8f1e4] p-5 text-sm leading-relaxed"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#43834d]" /><p><strong>{t("join.status.receivedHeading")}</strong>{t("join.status.receivedBody")}</p></div> : <div className="mt-8">{children}</div>}</article>; }
export function Field({ label, value, onChange, type = "text", required = false, maxLength, autoComplete }: { label: string; value: string; onChange: (value: string) => void; type?: string; required?: boolean; maxLength?: number; autoComplete?: string }) { return <label className="grid gap-2 text-sm font-bold">{label}<input type={type} value={value} onChange={(event) => onChange(event.target.value)} required={required} maxLength={maxLength} autoComplete={autoComplete} className="rounded-xl border border-[#e2d8cd] bg-white px-3 py-3 font-normal outline-none focus:border-[#dc5c35]" /></label>; }
export function PrivacyConsent({ t, checked, onChange }: { t: JoinTranslator; checked: boolean; onChange: (checked: boolean) => void }) { return <label className="flex items-start gap-3 rounded-xl border border-[#eadfd3] bg-[#fffaf0] p-3 text-xs leading-relaxed"><input className="mt-0.5" type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} required /><span>{t("join.privacy.beforeLink")}<a className="underline" href="https://pikidelivery.com/legal/politica-privacidad" target="_blank" rel="noopener noreferrer">{t("join.privacy.link")}</a>{t("join.privacy.afterLink")}</span></label>; }
export function ResponsibleDeclaration({ t, kind, checked, onChange }: { t: JoinTranslator; kind: "partner" | "rider"; checked: boolean; onChange: (checked: boolean) => void }) {
  return <label className="flex items-start gap-3 rounded-xl border border-[#eadfd3] bg-[#fffaf0] p-3 text-xs leading-relaxed"><input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} required /><span>{t(kind === "partner" ? "join.partner.declaration" : "join.rider.declaration")}</span></label>;
}
export function Honeypot({ t }: { t: JoinTranslator }) { return <div aria-hidden="true" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}><label>{t("join.honeypot.label")}<input name="website" tabIndex={-1} autoComplete="off" /></label></div>; }
