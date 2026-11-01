import { useEffect, useState } from "react";

const MIN_VISIBLE_MS = 1200;

/**
 * Pantalla de carga navideña de PIKI.
 *
 * La abeja lleva dos rótulos reales en HTML, no incrustados en la imagen, para
 * que se lean nítidos en cualquier pantalla: uno sobre el gorro de Papá Noel y
 * otro en el lateral de la mochila de reparto. Si mañana cambia la ilustración,
 * los rótulos siguen sirviendo.
 */
export default function SplashNavidad({ onDone }: { onDone?: () => void }) {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const reduce =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const timer = window.setTimeout(
      () => {
        setHidden(true);
        onDone?.();
      },
      reduce ? 400 : MIN_VISIBLE_MS,
    );

    return () => window.clearTimeout(timer);
  }, [onDone]);

  if (hidden) return null;

  return (
    <div
      className="fixed inset-0 z-[120] grid place-items-center bg-[#ffd72e]"
      role="status"
      aria-live="polite"
      aria-label="Cargando PIKI"
    >
      <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-70 motion-reduce:hidden">
        {Array.from({ length: 18 }).map((_, index) => (
          <span
            key={index}
            className="absolute block h-1.5 w-1.5 rounded-full bg-white/80"
            style={{
              left: `${(index * 37) % 100}%`,
              animation: `piki-snow ${6 + (index % 5)}s linear ${index * 0.35}s infinite`,
            }}
          />
        ))}
      </div>

      <div className="relative flex flex-col items-center px-6 text-center">
        <div className="relative">
          <img
            src="/season/christmas-bee-hero.png"
            alt="Abeja PIKI con gorro de Papá Noel y mochila de reparto"
            className="h-44 w-auto drop-shadow-[0_16px_28px_rgba(0,0,0,.18)] motion-safe:animate-[piki-bob_3s_ease-in-out_infinite]"
            width={256}
            height={256}
          />

          <span className="absolute left-1/2 top-0 -translate-x-1/2 -rotate-6 rounded-md bg-white px-2 py-0.5 text-[10px] font-extrabold tracking-[.18em] text-[#171715] shadow">
            PIKI
          </span>

          <span className="absolute right-0 top-1/2 -translate-y-1/2 rotate-3 rounded-md bg-[#171715] px-2 py-0.5 text-[10px] font-extrabold tracking-[.18em] text-[#ffd72e] shadow">
            PIKI
          </span>
        </div>

        <p className="mt-6 font-display text-2xl font-semibold text-[#171715]">Navidad con PIKI</p>
        <p className="mt-1 text-sm font-semibold text-[#171715]/70">Preparando tu pedido…</p>

        <div className="mt-5 h-1.5 w-40 overflow-hidden rounded-full bg-[#171715]/15">
          <div className="h-full w-1/2 rounded-full bg-[#171715] motion-safe:animate-[piki-progress_1.2s_ease-in-out_infinite]" />
        </div>
      </div>
    </div>
  );
}
