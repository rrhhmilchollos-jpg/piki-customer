import {
  additionalPikiLanguages,
  getPikiLanguage,
  PIKI_LANGUAGE_CHANGE_EVENT,
  primaryPikiLanguages,
  savePikiLanguage,
  type PikiLanguage,
} from "@/lib/localization";
import { Check, ChevronDown, Languages } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type LanguageSelectorProps = {
  compact?: boolean;
  panel?: boolean;
  placement?: "top" | "bottom";
};

const allLanguages = [...primaryPikiLanguages, ...additionalPikiLanguages];

export function LanguageSelector({
  compact = false,
  panel = false,
  placement = "bottom",
}: LanguageSelectorProps) {
  const [language, setLanguage] = useState(getPikiLanguage);
  const [showMore, setShowMore] = useState(false);
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const active =
    allLanguages.find(candidate => candidate.code === language) ??
    primaryPikiLanguages[0];

  useEffect(() => {
    const syncLanguage = (event: Event) => {
      const next = (event as CustomEvent<{ language?: string }>).detail
        ?.language;
      setLanguage(typeof next === "string" ? next : getPikiLanguage());
    };
    window.addEventListener(PIKI_LANGUAGE_CHANGE_EVENT, syncLanguage);
    return () =>
      window.removeEventListener(PIKI_LANGUAGE_CHANGE_EVENT, syncLanguage);
  }, []);

  const chooseLanguage = (candidate: PikiLanguage) => {
    setLanguage(savePikiLanguage(candidate.code));
    detailsRef.current?.removeAttribute("open");
  };

  return (
    <details
      ref={detailsRef}
      className={`relative ${panel ? "block w-full" : "shrink-0"}`}
    >
      <summary
        aria-label={`Idioma: ${active.label}`}
        className={`flex cursor-pointer list-none items-center justify-center gap-1.5 rounded-full border border-[#e5dbd0] bg-white font-extrabold text-[#304037] shadow-sm transition hover:border-[#FFD72E] hover:bg-[#fff9dd] [&::-webkit-details-marker]:hidden ${
          panel
            ? "w-full px-3.5 py-3 text-sm"
            : compact
              ? "h-10 w-10"
              : "h-10 px-3 text-sm"
        }`}
      >
        {panel ? <Languages className="h-4 w-4" /> : null}
        <span aria-hidden="true" className="text-base leading-none">
          {active.flag}
        </span>
        {!compact && <span>{panel ? active.label : active.shortLabel}</span>}
        {!compact && <ChevronDown className="h-3.5 w-3.5" />}
      </summary>
      <div
        className={`absolute z-[100] max-w-[calc(100vw-6rem)] max-h-[min(28rem,70dvh)] overflow-y-auto rounded-2xl border border-[#e8ded4] bg-[#FFFDF5] p-2 shadow-xl ${placement === "top" ? "bottom-full mb-2" : "top-full mt-2"} ${
          panel ? "left-0 right-0" : placement === "top" ? "left-0 w-[248px]" : "right-0 w-[248px]"
        }`}
      >
        <p className="px-2 pb-2 pt-1 text-[10px] font-extrabold uppercase tracking-[.14em] text-[#718076]">
          Idioma de preferencia
        </p>
        <div
          role="radiogroup"
          aria-label="Seleccionar idioma"
          className="space-y-1"
        >
          {primaryPikiLanguages.map(candidate => (
            <LanguageOption
              key={candidate.code}
              candidate={candidate}
              active={candidate.code === language}
              onChoose={chooseLanguage}
            />
          ))}
          <button
            type="button"
            onClick={() => setShowMore(current => !current)}
            className="mt-1 flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs font-extrabold text-[#526056] transition hover:bg-[#f7f1e8]"
            aria-expanded={showMore}
          >
            Más idiomas
            <ChevronDown
              className={`h-3.5 w-3.5 transition ${showMore ? "rotate-180" : ""}`}
            />
          </button>
          {showMore &&
            additionalPikiLanguages.map(candidate => (
              <LanguageOption
                key={candidate.code}
                candidate={candidate}
                active={candidate.code === language}
                onChoose={chooseLanguage}
              />
            ))}
        </div>
        <p className="px-2 pb-1 pt-3 text-[11px] leading-relaxed text-[#778178]">
          La preferencia se guarda en este dispositivo. Las secciones sin
          traducción publicada siguen mostrándose en español.
        </p>
      </div>
    </details>
  );
}

function LanguageOption({
  candidate,
  active,
  onChoose,
}: {
  candidate: PikiLanguage;
  active: boolean;
  onChoose: (candidate: PikiLanguage) => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={() => onChoose(candidate)}
      className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm font-bold transition ${
        active
          ? "bg-[#FFF4BE] text-[#171715]"
          : "text-[#465348] hover:bg-[#f7f1e8]"
      }`}
    >
      <span aria-hidden="true" className="text-base leading-none">
        {candidate.flag}
      </span>
      <span className="flex-1">{candidate.label}</span>
      {active && <Check className="h-4 w-4" aria-hidden="true" />}
    </button>
  );
}
