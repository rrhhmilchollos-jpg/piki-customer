import { useEffect, useState } from "react";

/**
 * Capa de temporada de PIKI.
 *
 * Centraliza el calendario, las variables visuales y el contenido para que la
 * campaña no cambie el layout ni las condiciones comerciales de la aplicación.
 */
export type PikiSeason = "christmas" | "three_kings" | "none";

type SeasonContent = {
  key: Exclude<PikiSeason, "none">;
  eyebrow: string;
  title: string;
  body: string;
  cta: string;
};

const CHRISTMAS: SeasonContent = {
  key: "christmas",
  eyebrow: "Especial Navidad",
  title: "PIKI también celebra contigo",
  body: "Descubre los comercios disponibles en tu zona y prepara tus planes navideños a tu ritmo.",
  cta: "Explorar comercios",
};

const THREE_KINGS: SeasonContent = {
  key: "three_kings",
  eyebrow: "Días de Reyes",
  title: "Una vuelta mágica por tu barrio",
  body: "Consulta qué comercios están disponibles para tu dirección antes de completar tu pedido.",
  cta: "Ver comercios disponibles",
};

/** Periodo navideño: del 1 de diciembre al 7 de enero; Reyes prevalece el 5 y 6. */
export function forcedSeason(): PikiSeason | null {
  try {
    const fromEnv = (import.meta.env.VITE_PIKI_SEASON || "").trim().toLowerCase();
    if (fromEnv === "christmas" || fromEnv === "three_kings" || fromEnv === "none") return fromEnv as PikiSeason;
    const fromQuery = new URLSearchParams(window.location.search).get("season");
    if (fromQuery === "christmas" || fromQuery === "three_kings" || fromQuery === "none") return fromQuery as PikiSeason;
    const stored = (localStorage.getItem("piki-season-force") || "").trim().toLowerCase();
    if (stored === "christmas" || stored === "three_kings" || stored === "none") return stored as PikiSeason;
  } catch {
    // Si el navegador bloquea el almacenamiento, el calendario sigue mandando.
  }
  return null;
}

export function resolveSeason(date: Date = new Date()): PikiSeason {
  const forced = forcedSeason();
  if (forced) return forced;
  const month = date.getMonth();
  const day = date.getDate();

  // Campaña adelantada al 1 de noviembre para que la Navidad esté visible
  // durante todo el periodo comercial, no solo en diciembre.
  if (month === 10 && day >= 1) return "christmas";
  if (month === 11 && day >= 1) return "christmas";
  if (month === 0 && day <= 7) return day === 5 || day === 6 ? "three_kings" : "christmas";
  return "none";
}

export function seasonContent(season: PikiSeason): SeasonContent | null {
  if (season === "christmas") return CHRISTMAS;
  if (season === "three_kings") return THREE_KINGS;
  return null;
}

/** Reactively resolves the campaign, including midnight transitions in long-lived tabs. */
export function usePikiSeason(): PikiSeason {
  const [season, setSeason] = useState<PikiSeason>(() => resolveSeason());

  useEffect(() => {
    const refresh = () => setSeason(resolveSeason());
    const timer = window.setInterval(refresh, 60 * 60 * 1000);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  return season;
}

/**
 * Applies the global seasonal tokens and renders a non-interactive decorative
 * layer. The image is hidden from assistive technology and CSS disables motion
 * for people who prefer reduced motion.
 */
export function SeasonTheme() {
  const season = usePikiSeason();

  useEffect(() => {
    const root = document.documentElement;
    const previous = root.dataset.pikiSeason;
    root.dataset.pikiSeason = season;

    return () => {
      if (previous) root.dataset.pikiSeason = previous;
      else delete root.dataset.pikiSeason;
    };
  }, [season]);

  if (season === "none") return null;

  return (
    <div className="piki-season-overlay" aria-hidden="true">
      <img src="/season/christmas-snow.png" alt="" width={800} height={800} decoding="async" />
      <span className="piki-season-snowflake piki-season-snowflake--one">❄</span>
      <span className="piki-season-snowflake piki-season-snowflake--two">✦</span>
      <span className="piki-season-snowflake piki-season-snowflake--three">❄</span>
      <span className="piki-season-snowflake piki-season-snowflake--four">✦</span>
    </div>
  );
}

/** Banner de temporada, visible solo dentro del periodo navideño. */
export default function SeasonBanner({ onExplore }: { onExplore?: () => void }) {
  const season = usePikiSeason();
  const content = seasonContent(season);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!content) {
      setDismissed(false);
      return;
    }
    try {
      setDismissed(window.localStorage.getItem(`piki-season-banner-${content.key}`) === "dismissed");
    } catch {
      setDismissed(false);
    }
  }, [content?.key]);

  if (!content || dismissed) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(`piki-season-banner-${content.key}`, "dismissed");
    } catch {
      // Private browsing can make storage unavailable; the in-memory close still works.
    }
  };

  return (
    <section className="piki-season-banner mx-auto mb-4 w-full max-w-3xl overflow-hidden rounded-[1.6rem] p-5 text-white shadow-sm" aria-label={content.eyebrow} data-piki-season={content.key}>
      <img className="piki-season-banner-mascot" src="/season/christmas-bee-badge.png" alt="" aria-hidden="true" width={112} height={112} loading="lazy" decoding="async" />
      <div className="relative flex items-start gap-4">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/10 text-2xl" aria-hidden="true">{season === "three_kings" ? "👑" : "🎄"}</span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-extrabold uppercase tracking-[.18em] text-[#ffe9a7]">{content.eyebrow}</p>
          <h2 className="mt-1 font-display text-xl font-semibold tracking-[-.02em]">{content.title}</h2>
          <p className="mt-1 max-w-xl text-sm text-white/85">{content.body}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" onClick={onExplore} className="rounded-full bg-[#ffd72e] px-4 py-2 text-sm font-bold text-[#171715] transition hover:bg-[#ffe46a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
              {content.cta}
            </button>
            <button type="button" onClick={dismiss} className="rounded-full border border-white/35 px-4 py-2 text-sm font-semibold text-white transition hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
              Ahora no
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
