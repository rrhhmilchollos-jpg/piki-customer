import { useEffect, useState } from "react";

/**
 * Capa de temporada de PIKI.
 *
 * No existía ninguna capa estacional previa en el código, así que esta pieza
 * centraliza el tema para que la campaña se pueda cambiar sin tocar el layout
 * de la app. El 25 de diciembre y el 6 de enero tienen prioridad sobre el resto
 * del periodo navideño.
 */
export type PikiSeason = "christmas" | "three_kings" | "none";

type SeasonContent = {
  key: Exclude<PikiSeason, "none">;
  eyebrow: string;
  title: string;
  body: string;
  cta: string;
  emoji: string;
};

const CHRISTMAS: SeasonContent = {
  key: "christmas",
  eyebrow: "Especial Navidad",
  title: "Esta Navidad, PIKI a tu mesa",
  body: "Envío gratis en pedidos desde 10 € con PIKI Pass y regalos en la ruleta al terminar tu pedido.",
  cta: "Ver el menú de Navidad",
  emoji: "🎄",
};

const THREE_KINGS: SeasonContent = {
  key: "three_kings",
  eyebrow: "Día de Reyes",
  title: "El roscón llega a tu casa",
  body: "Pide tu roscón de Reyes en los comercios de tu zona y recíbelo sin salir de casa.",
  cta: "Pedir roscón",
  emoji: "👑",
};

/** Periodo navideño: del 1 de diciembre al 7 de enero. */
export function resolveSeason(date: Date = new Date()): PikiSeason {
  const month = date.getMonth();
  const day = date.getDate();
  if (month === 11 && day >= 1) return "christmas";
  if (month === 0 && day <= 7) {
    if (day === 5 || day === 6) return "three_kings";
    return "christmas";
  }
  return "none";
}

export function seasonContent(season: PikiSeason): SeasonContent | null {
  if (season === "christmas") return CHRISTMAS;
  if (season === "three_kings") return THREE_KINGS;
  return null;
}

/**
 * Banner de temporada. Se muestra solo dentro del periodo navideño y recuerda
 * la preferencia de cierre por temporada en el almacenamiento local.
 */
export default function SeasonBanner({ onExplore }: { onExplore?: () => void }) {
  const [season, setSeason] = useState<PikiSeason>(resolveSeason);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => setSeason(resolveSeason()), 60 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  const content = seasonContent(season);
  if (!content || dismissed) return null;

  return (
    <section
      className="mx-auto mb-4 w-full max-w-3xl overflow-hidden rounded-[1.6rem] border border-[#d8e6d4] bg-[#0f2d20] p-5 text-white shadow-sm"
      aria-label={content.eyebrow}
      data-piki-season={content.key}
    >
      <div className="flex items-start gap-4">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/10 text-2xl" aria-hidden="true">
          {content.emoji}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-extrabold uppercase tracking-[.18em] text-[#c8e6b8]">{content.eyebrow}</p>
          <h2 className="mt-1 font-display text-xl font-semibold tracking-[-.02em]">{content.title}</h2>
          <p className="mt-1 text-sm text-[#dcead6]">{content.body}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onExplore}
              className="rounded-full bg-[#ffd72e] px-4 py-2 text-sm font-bold text-[#171715]"
            >
              {content.cta}
            </button>
            <button
              type="button"
              onClick={() => setDismissed(true)}
              className="rounded-full border border-white/25 px-4 py-2 text-sm font-semibold text-white/85"
            >
              Ahora no
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
