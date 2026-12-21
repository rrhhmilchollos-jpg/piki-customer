import { useState } from "react";
import { toast } from "sonner";
import { raffleWhatsAppUrl, useRaffleParticipation } from "@/lib/raffle";

export default function RaffleCard() {
  const { data, isPending, refetch } = useRaffleParticipation();
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const copy = async () => {
    if (!data?.shareUrl) return;
    try {
      await navigator.clipboard.writeText(data.shareUrl);
      setCopiedUrl(data.shareUrl);
    } catch { toast.error("No se pudo copiar. Selecciona tu enlace y cópialo manualmente."); }
  };
  return <section id="raffle-participations" aria-labelledby="raffle-card-title" className="mb-6 rounded-2xl border border-[#eadfd4] bg-[#171715] p-5 text-white shadow-sm sm:p-6">
    <p className="text-xs font-bold uppercase tracking-wider text-[#ffb168]">Gran Sorteo Doble · 22 dic – 22 ene</p>
    <h2 id="raffle-card-title" className="mt-2 text-xl font-black">Tus participaciones</h2>
    <p className="mt-2 text-sm text-white/80">iPhone Pro Max + PlayStation 5 · 2 ganadores distintos</p>
    {data ? <>
      <p className="mt-4 text-5xl font-black text-[#FFD72E]">{data.total}<span className="ml-2 text-sm font-semibold text-white">participaciones</span></p>
      <p className="mt-3 text-sm text-white/80">{data.orderEntries} por pedidos entregados + {data.referralEntries} por amigos traídos</p>
      {data.shareUrl ? <div className="mt-5 space-y-3">
        <label className="block text-xs font-bold" htmlFor="raffle-referral-url">Tu enlace único de invitación</label>
        <input id="raffle-referral-url" readOnly value={data.shareUrl} onFocus={event => event.currentTarget.select()} className="w-full min-w-0 rounded-xl border border-white/20 bg-white/10 p-3 text-sm text-white" />
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={() => void copy()} className="rounded-full border border-white/30 px-4 py-2 text-sm font-bold"><span aria-live="polite">{copiedUrl === data.shareUrl ? "Copiado" : "Copiar enlace"}</span></button>
          <a href={raffleWhatsAppUrl(data.shareUrl)} target="_blank" rel="noopener noreferrer" className="rounded-full bg-[#25D366] px-4 py-2 text-sm font-extrabold text-[#082b16]">Compartir en WhatsApp</a>
        </div>
      </div> : <p className="mt-4 text-sm text-white/80">Tu enlace de invitación todavía no está disponible.</p>}
    </> : <div className="mt-4 text-sm text-white/80" role="status">
      <p>{isPending ? "Consultando tus participaciones…" : "Tus participaciones no están disponibles ahora. Puedes seguir usando tu cuenta y consultar las bases."}</p>
      {!isPending && <button type="button" onClick={() => void refetch()} className="mt-2 font-bold underline">Reintentar</button>}
    </div>}
    <a href="/bases-sorteo" className="mt-5 inline-block text-sm text-[#ffb168] underline underline-offset-4">Ver bases legales</a>
  </section>;
}
