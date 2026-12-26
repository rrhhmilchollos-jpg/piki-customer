import { ArrowRight, Bike, Check, HandCoins, MapPin, Settings, Store, Zap } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export type RiderOfferAlertData = {
  id: string;
  restaurant: string;
  address: string;
  payout: number;
  distanceKm: number;
  etaMinutes: number;
  total?: number;
};

const euros = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });

function formatKm(km: number): string {
  if (!Number.isFinite(km) || km <= 0) return "—";
  return km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1).replace(".", ",")} km`;
}

/** Cuenta atrás m:ss de la ventana de respuesta (nunca negativa). */
export function offerCountdownLabel(secondsLeft: number): string {
  const safe = Math.max(0, Math.floor(secondsLeft));
  return `0:${String(safe).padStart(2, "0")}`;
}

/** Distancia estimada de entrega cuando el backend no la publica: null (no inventar). */
export function offerDeliveryKm(offer: RiderOfferAlertData): number | null {
  void offer;
  return null;
}

/**
 * Alerta sonora + vibración al entrar una oferta.
 * El sonido usa WebAudio (sin archivos) y solo suena si el navegador lo permite;
 * la vibración es inmediata en móvil. Se repite suavemente hasta aceptar o agotar.
 */
export function useRiderOfferAlertSound(active: boolean) {
  const audioRef = useRef<AudioContext | null>(null);
  useEffect(() => {
    if (!active) return;
    let stopped = false;
    const beep = (when: number, freq: number, dur: number) => {
      const ctx = audioRef.current;
      if (!ctx || stopped) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, when);
      gain.gain.exponentialRampToValueAtTime(0.18, when + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start(when);
      osc.stop(when + dur + 0.02);
    };
    const ring = () => {
      if (stopped) return;
      if (navigator.vibrate) navigator.vibrate([180, 80, 180]);
      try {
        const Ctor = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (Ctor) {
          if (!audioRef.current) audioRef.current = new Ctor();
          const ctx = audioRef.current;
          void ctx.resume().catch(() => undefined);
          const t = ctx.currentTime + 0.03;
          beep(t, 880, 0.16);
          beep(t + 0.2, 1174, 0.16);
          beep(t + 0.4, 880, 0.2);
        }
      } catch {
        /* El navegador puede bloquear el audio sin gesto previo; la vibración sigue. */
      }
    };
    ring();
    const timer = window.setInterval(ring, 4000);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [active]);
}

export function RiderOfferAlert({
  offer,
  secondsLeft,
  windowSeconds,
  accepting,
  zoneLabel,
  connected,
  shiftOrders,
  shiftEarningsEuros,
  gpsActive,
  onAccept,
}: {
  offer: RiderOfferAlertData;
  secondsLeft: number;
  windowSeconds: number;
  accepting: boolean;
  zoneLabel?: string | null;
  connected: boolean;
  shiftOrders: number;
  shiftEarningsEuros: number;
  gpsActive: boolean;
  onAccept: () => void;
}) {
  useRiderOfferAlertSound(true);
  const [nowLeft, setNowLeft] = useState(secondsLeft);
  useEffect(() => {
    setNowLeft(secondsLeft);
    if (secondsLeft <= 0) return;
    const deadline = Date.now() + secondsLeft * 1000;
    const timer = window.setInterval(() => {
      setNowLeft(Math.max(0, Math.round((deadline - Date.now()) / 1000)));
    }, 250);
    return () => window.clearInterval(timer);
  }, [offer.id, secondsLeft]);

  const total = typeof offer.total === "number" && Number.isFinite(offer.total) ? offer.total : null;
  const deliveryKm = offerDeliveryKm(offer);
  const progress = windowSeconds > 0 ? Math.max(0, Math.min(1, nowLeft / windowSeconds)) : 0;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="rider-offer-title"
      aria-describedby="rider-offer-desc"
      className="fixed inset-0 z-[90] flex flex-col bg-[#0F1012] text-white"
      data-piki-sensitive-activity="true"
    >
      {/* Cabecera Modo Rider */}
      <header className="flex items-center justify-between border-b border-[#2A2D35] px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#F5A623] text-[#171a20]">
            <Bike aria-hidden="true" className="h-5 w-5" />
          </span>
          <p className="truncate text-base font-extrabold">Modo Rider{zoneLabel ? ` · ${zoneLabel}` : ""}</p>
        </div>
        <span
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-extrabold ${connected ? "border-[#10B981] text-[#10B981]" : "border-[#2A2D35] text-[#8b93a3]"}`}
        >
          <span aria-hidden="true" className={`h-2 w-2 rounded-full ${connected ? "bg-[#10B981]" : "bg-[#8b93a3]"}`} />
          {connected ? "Conectado" : "Desconectado"}
        </span>
      </header>

      <main className="min-h-0 flex-1 overflow-y-auto px-4 py-5">
        <div className="mx-auto w-full max-w-md rounded-[1.75rem] border-2 border-[#F5A623] bg-[#181A1F] shadow-[0_0_40px_rgba(245,166,35,.25)]">
          <div className="border-b border-[#2A2D35] bg-[#F5A623]/10 px-5 pb-5 pt-5 text-center">
            <p className="flex items-center justify-center gap-2 text-sm font-black uppercase tracking-wide text-[#F5A623]">
              <Zap aria-hidden="true" className="h-5 w-5" />
              <span id="rider-offer-title">Nuevo pedido entrante · {offerCountdownLabel(nowLeft)}</span>
              <span aria-hidden="true" className="relative h-6 w-6">
                <span className="absolute inset-0 rounded-full border-2 border-[#F5A623]/30" />
                <span
                  className="absolute inset-0 rounded-full border-2 border-transparent border-t-[#F5A623]"
                  style={{ transform: `rotate(${(1 - progress) * 360}deg)` }}
                />
              </span>
            </p>
            <div aria-hidden="true" className="mx-auto mt-4 h-1.5 w-full overflow-hidden rounded-full bg-[#2A2D35]">
              <div className="h-full rounded-full bg-[#F5A623] transition-all duration-300" style={{ width: `${progress * 100}%` }} />
            </div>
            <p className="mt-5 text-6xl font-black leading-none text-[#F5A623]">{euros.format(offer.payout)}</p>
            <p className="mt-2 text-sm text-[#c8cdd6]">Ganancia estimada (Envío local)</p>
          </div>

          <div className="space-y-5 px-5 py-5">
            <div className="flex gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#F5A623]/15 text-[#F5A623]">
                <Store aria-hidden="true" className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#8b93a3]">Recogida ({formatKm(offer.distanceKm)})</p>
                <p className="mt-0.5 truncate text-lg font-extrabold text-white">{offer.restaurant}</p>
                <p className="text-xs text-[#8b93a3]">Llegas en {offer.etaMinutes} min</p>
              </div>
            </div>
            <div aria-hidden="true" className="ml-[1.1rem] h-5 border-l-2 border-dashed border-[#2A2D35]" />
            <div className="flex gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#ff6b5e]/15 text-[#ff8a7a]">
                <MapPin aria-hidden="true" className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#8b93a3]">Entrega{deliveryKm != null ? ` (${formatKm(deliveryKm)})` : ""}</p>
                <p className="mt-0.5 break-words text-lg font-extrabold leading-snug text-white">{offer.address}</p>
              </div>
            </div>
            {total != null && (
              <div className="rounded-2xl border border-[#2A2D35] bg-[#0F1012] px-4 py-3">
                <p className="text-sm font-bold text-white">
                  Total cliente: {euros.format(total)}
                </p>
              </div>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onAccept}
          disabled={accepting || nowLeft <= 0}
          className="mx-auto mt-6 flex w-full max-w-md items-center justify-center gap-3 rounded-2xl bg-[#F5A623] px-6 py-4 text-lg font-black text-[#171a20] shadow-[0_10px_30px_rgba(245,166,35,.35)] transition hover:bg-[#ffb840] disabled:opacity-60"
        >
          <Check aria-hidden="true" className="h-6 w-6" />
          {accepting ? "Aceptando pedido…" : "Aceptar pedido ahora"}
          <ArrowRight aria-hidden="true" className="h-6 w-6" />
        </button>
        <p id="rider-offer-desc" className="mx-auto mt-4 max-w-md text-center text-sm leading-relaxed text-[#8b93a3]">
          Si no respondes en {windowSeconds}s, el sistema reasignará automáticamente el pedido a otro rider disponible
        </p>
      </main>

      {/* Barra inferior de turno */}
      <footer className="flex items-center gap-4 border-t border-[#2A2D35] bg-[#0F1012] px-4 py-3 pb-[calc(.75rem+env(safe-area-inset-bottom))] text-sm font-bold">
        <span className="inline-flex min-w-0 items-center gap-1.5 text-white">
          <Bike aria-hidden="true" className="h-5 w-5 shrink-0 text-[#F5A623]" />
          <span className="truncate">Turno hoy: {shiftOrders} {shiftOrders === 1 ? "pedido" : "pedidos"}</span>
        </span>
        <span className="inline-flex shrink-0 items-center gap-1.5 text-white">
          <HandCoins aria-hidden="true" className="h-5 w-5 text-[#F5A623]" />
          {euros.format(shiftEarningsEuros)}
        </span>
        <span className={`ml-auto inline-flex shrink-0 items-center gap-1.5 ${gpsActive ? "text-[#10B981]" : "text-[#8b93a3]"}`} role="status">
          <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${gpsActive ? "animate-pulse bg-[#10B981]" : "bg-[#8b93a3]"}`} />
          {gpsActive ? "GPS Activo" : "GPS sin señal"}
        </span>
        <span aria-hidden="true" className="hidden h-6 w-px bg-[#2A2D35] sm:block" />
        <Settings aria-hidden="true" className="hidden h-5 w-5 shrink-0 text-[#8b93a3] sm:block" />
      </footer>
    </div>
  );
}
