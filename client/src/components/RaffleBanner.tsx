import { useState } from "react";
import { useRaffleParticipation } from "@/lib/raffle";

export default function RaffleBanner() {
  const [dismissed, setDismissed] = useState(false);
  const { data, isAuthenticated } = useRaffleParticipation();
  if (dismissed) return null;
  return <aside aria-label="Gran Sorteo Doble PIKI" className="border-b border-[#ffe0d3] bg-[#fff1e6] text-[#4e3022]">
    <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2 text-xs sm:px-6 lg:px-8">
      <a href="/bases-sorteo" className="min-w-0 flex-1 font-semibold">Gran Sorteo Doble: iPhone Pro Max + PlayStation 5 (22 dic – 22 ene) · +1 por pedido · +2 por amigo</a>
      <a href="/bases-sorteo" className="rounded-full bg-white px-3 py-1 font-bold">{isAuthenticated && data ? `Tienes ${data.total} participaciones` : "Ver bases"}</a>
      <a href="/?account=raffle#raffle-participations" className="font-bold underline underline-offset-2">Mis participaciones</a>
      <button type="button" onClick={() => setDismissed(true)} aria-label="Cerrar banner del sorteo" className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-lg hover:bg-white">×</button>
    </div>
  </aside>;
}
