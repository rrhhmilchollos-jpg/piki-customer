import { Clock3, MapPin, Sparkles } from "lucide-react";
import { Link } from "wouter";

const kazokuLocations = ["Xàtiva", "Algemesí"] as const;

export function KazokuComingSoon() {
  return (
    <section aria-labelledby="kazoku-coming-soon-title" className="mb-12">
      <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-1 text-xs font-bold uppercase tracking-[0.18em] text-[#dc5c35]">Nuevos partners PIKI</p>
          <h2 id="kazoku-coming-soon-title" className="font-display text-3xl font-semibold tracking-[-0.04em] text-[#171715] sm:text-4xl">
            Kazoku llega a nuevas localidades
          </h2>
        </div>
        <p className="max-w-xl text-sm leading-relaxed text-[#667267]">
          Estamos preparando estas fichas. La carta y los pedidos estarán disponibles cuando termine la puesta en marcha de cada sede.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {kazokuLocations.map((locality) => (
          <article key={locality} className="relative overflow-hidden rounded-[1.6rem] border border-[#e8dfd2] bg-[#fffdf5] shadow-[0_12px_28px_rgba(35,31,22,.07)]">
            <div className="absolute -right-10 -top-12 h-40 w-40 rounded-full bg-[#FFD72E]/55 blur-2xl" aria-hidden="true" />
            <div className="relative flex min-h-40 items-start justify-between gap-4 bg-[#171715] p-5 text-white sm:p-6">
              <div>
                <p className="inline-flex items-center gap-1.5 rounded-full bg-[#FFD72E] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.13em] text-[#171715]">
                  <Sparkles className="h-3 w-3" aria-hidden="true" /> Nuevo partner
                </p>
                <h3 className="mt-4 font-display text-3xl font-semibold tracking-[-0.04em]">Kazoku</h3>
                <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-white/85">
                  <MapPin className="h-4 w-4 text-[#FFD72E]" aria-hidden="true" /> {locality}
                </p>
              </div>
              <span className="shrink-0 rounded-full border border-[#FFD72E]/55 bg-[#FFD72E]/10 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-[#FFE88A]">
                Próximamente
              </span>
            </div>
            <div className="flex items-start gap-3 p-5 sm:p-6">
              <Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-[#b95231]" aria-hidden="true" />
              <div>
                <p className="text-sm leading-relaxed text-[#536055]">Ficha informativa. Aún no se muestran productos ni se admiten pedidos o pagos.</p>
                {locality === "Algemesí" && <Link href="/comida-a-domicilio-algemesi" className="mt-3 inline-flex text-sm font-extrabold text-[#171715] underline decoration-[#FFD72E] decoration-2 underline-offset-4">Conocer la llegada a Algemesí</Link>}
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
