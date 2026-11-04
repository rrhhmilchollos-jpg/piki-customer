import { useEffect, useState } from "react";
import { ArrowRight, Crown } from "lucide-react";
import { fetchPass, formatEuros, type PassPayload } from "@/lib/pikiClub";

type PikiPassBannerProps = {
  isAuthenticated: boolean;
};

export function PikiPassBanner({ isAuthenticated }: PikiPassBannerProps) {
  const [pass, setPass] = useState<PassPayload | null>(null);

  useEffect(() => {
    if (!isAuthenticated) {
      setPass(null);
      return;
    }
    let active = true;
    fetchPass()
      .then((payload) => { if (active) setPass(payload); })
      .catch(() => { if (active) setPass(null); });
    return () => { active = false; };
  }, [isAuthenticated]);

  const hasPass = Boolean(pass?.active);
  const copy = hasPass
    ? `Has ahorrado ${formatEuros(pass?.savings.netSavedCents ?? 0)} netos con PIKI Pass.`
    : "Consulta las ventajas, el precio y las condiciones del PIKI Pass antes de decidir.";

  return (
    <section className="mt-4 flex flex-col gap-4 rounded-2xl border border-[#e7d46d] bg-[#fff8cf] p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:px-5" aria-labelledby="piki-pass-banner-title">
      <div className="flex min-w-0 items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#FFD72E] text-[#171715]">
          <Crown className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-[11px] font-black uppercase tracking-[.15em] text-[#8b7110]">PIKI Pass</p>
          <h2 id="piki-pass-banner-title" className="mt-0.5 text-sm font-extrabold text-[#171715]">
            {hasPass ? "Tu PIKI Pass está activo" : "Descubre PIKI Pass"}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[#4c4938]">{copy}</p>
        </div>
      </div>
      <a href="/piki-club" className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 self-start rounded-full bg-[#171715] px-4 py-2 text-xs font-extrabold text-white transition hover:bg-[#38372f] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#16856f] sm:self-auto">
        {hasPass ? "Gestionar Pass" : "Ver ventajas y condiciones"}
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </a>
    </section>
  );
}
