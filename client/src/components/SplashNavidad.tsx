import { useEffect, useRef, useState } from "react";

const MIN_VISIBLE_MS = 1200;

/**
 * Pantalla de carga navideña de PIKI.
 *
 * La abeja lleva dos rótulos reales en HTML, no incrustados en la imagen, para
 * que se lean nítidos en cualquier pantalla: uno sobre el gorro de Papá Noel y
 * otro en el lateral de la mochila de reparto. Si mañana cambia la ilustración,
 * los rótulos siguen sirviendo.
 *
 * El temporizador se monta UNA sola vez. Antes dependía de `onDone`, que el
 * padre pasa como función nueva en cada render: como la app se re-renderiza de
 * forma continua (catálogo en vivo, sesión, carrito), el efecto se rehacía y el
 * contador volvía a empezar, dejando la pantalla de carga eterna.
 */
export default function SplashNavidad({ onDone }: { onDone?: () => void }) {
  const [hidden, setHidden] = useState(false);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    const reduce =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const timer = window.setTimeout(
      () => {
        setHidden(true);
        onDoneRef.current?.();
      },
      reduce ? 400 : MIN_VISIBLE_MS,
    );

    // Red de seguridad: si por cualquier motivo el temporizador no dispara
    // (pestaña en segundo plano, Suspense interrumpido), el splash se retira.
    const failsafe = window.setTimeout(() => {
      setHidden(true);
      onDoneRef.current?.();
    }, MIN_VISIBLE_MS + 2500);

    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(failsafe);
    };
  }, []);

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
            className="piki-snow absolute block rounded-full bg-white/70"
            style={{
              left: `${(index * 37) % 100}%`,
              animationDelay: `${(index % 6) * 0.6}s`,
              width: `${6 + (index % 4) * 2}px`,
              height: `${6 + (index % 4) * 2}px`,
            }}
          />
        ))}
      </div>
      <div className="relative flex flex-col items-center gap-6 px-6 text-center">
        <div className="relative w-[260px] max-w-[70vw] sm:w-[320px]">
          <img
            src="/season/christmas-bee-hero.png"
            alt="La abeja PIKI en su moto con gorro de Papá Noel y mochila de reparto"
            className="w-full drop-shadow-[0_18px_30px_rgba(0,0,0,0.18)]"
            width={640}
            height={640}
            decoding="async"
          />
        </div>
        <p className="text-[13px] font-black uppercase tracking-[0.32em] text-[#1a1a1a]">Navidad con PIKI</p>
      </div>
    </div>
  );
}
