import { useCallback, useRef, useState } from "react";
import { Gift, Loader2, Sparkles, Ticket } from "lucide-react";
import { formatEuros, launchConfetti, spinWheel, type SpinResult, type WheelPrizeKind } from "@/lib/pikiClub";

/**
 * Post-order prize wheel.
 *
 * The server owns the outcome: the wheel only animates towards the prize the
 * API returned. That keeps the published probabilities (1 % / 60 % / 39 %)
 * out of the client bundle and prevents a manipulated client from choosing.
 */

type Segment = { kind: WheelPrizeKind; label: string; start: number; end: number; fill: string; text: string };

// Decorative geometry: the 1 % prize gets a visible slice so the wheel can be
// read, while the server still applies the real 1/60/39 distribution.
const SEGMENTS: Segment[] = [
  { kind: "free_order", label: "Pedido gratis", start: 0, end: 18, fill: "#FF8A3D", text: "#171715" },
  { kind: "free_delivery", label: "Envío gratis", start: 18, end: 162, fill: "#16856f", text: "#ffffff" },
  { kind: "credit", label: "1,50 €", start: 162, end: 360, fill: "#FFD72E", text: "#171715" },
];

const CONIC = `conic-gradient(${SEGMENTS.map((segment) => `${segment.fill} ${segment.start}deg ${segment.end}deg`).join(", ")})`;

function targetRotation(kind: WheelPrizeKind, current: number) {
  const segment = SEGMENTS.find((entry) => entry.kind === kind) || SEGMENTS[2];
  const span = segment.end - segment.start;
  const center = segment.start + span / 2;
  // Five full turns plus the offset that lands the pointer (top) on the slice.
  const landing = (360 - center + 360) % 360;
  const base = current - (current % 360);
  return base + 5 * 360 + landing;
}

export function PikiWheel({ orderId, onFinished, compact = false }: { orderId: string; onFinished?: (result: SpinResult) => void; compact?: boolean }) {
  const wheelRef = useRef<HTMLDivElement | null>(null);
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState<SpinResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const spin = useCallback(async () => {
    if (spinning || result) return;
    setSpinning(true);
    setError(null);
    try {
      const outcome = await spinWheel(orderId);
      setRotation((current) => targetRotation(outcome.rewardType, current));
      window.setTimeout(() => {
        setSpinning(false);
        setResult(outcome);
        launchConfetti(wheelRef.current);
        onFinished?.(outcome);
      }, 4_300);
    } catch (caught: any) {
      setSpinning(false);
      setError(caught?.message === "ORDER_ALREADY_SPUN" ? "Ya has girado la ruleta de este pedido." : "No hemos podido girar la ruleta. Inténtalo de nuevo.");
    }
  }, [onFinished, orderId, result, spinning]);

  return (
    <div className={compact ? "w-full" : "mx-auto w-full max-w-md"} data-testid="piki-wheel">
      <div className="rounded-3xl border border-[#ffe28c] bg-[#fffdf5] p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-[#16856f]" />
          <p className="text-sm font-black uppercase tracking-wide text-[#16856f]">Ruleta PIKI</p>
        </div>
        <p className="mt-1 text-xs text-[#69766c]">Un giro por pedido entregado. Los créditos caducan en 48 horas.</p>

        <div className="relative mx-auto mt-5 h-64 w-64" ref={wheelRef}>
          <div className="absolute left-1/2 top-0 z-20 -translate-x-1/2 -translate-y-1">
            <div className="h-5 w-5 rotate-180" style={{ clipPath: "polygon(50% 100%, 0 0, 100% 0)", background: "#171715" }} />
          </div>
          <div
            className="absolute inset-0 rounded-full border-[10px] border-[#171715] shadow-[0_18px_40px_rgba(23,23,21,0.18)]"
            style={{
              background: CONIC,
              transform: `rotate(${rotation}deg)`,
              transition: spinning || result ? "transform 4.2s cubic-bezier(0.14, 0.72, 0.12, 1)" : "none",
            }}
            aria-hidden
          />
          <div className="absolute inset-0 grid place-items-center">
            <button
              type="button"
              onClick={spin}
              disabled={spinning || Boolean(result)}
              className="z-10 grid h-24 w-24 place-items-center rounded-full border-4 border-[#171715] bg-white text-center text-[11px] font-black uppercase leading-tight text-[#171715] shadow-lg disabled:opacity-90"
            >
              {spinning ? <Loader2 className="h-5 w-5 animate-spin" /> : result ? <Gift className="h-6 w-6" /> : "Girar"}
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2 text-center text-[10px] font-bold text-[#69766c]">
          <span className="rounded-xl bg-[#fff2e6] px-2 py-1.5">Pedido gratis</span>
          <span className="rounded-xl bg-[#eef7f4] px-2 py-1.5">Envío gratis</span>
          <span className="rounded-xl bg-[#fff8d9] px-2 py-1.5">1,50 € crédito</span>
        </div>

        {error && <p className="mt-3 rounded-xl bg-[#fdecec] px-3 py-2 text-xs font-bold text-[#a12b2b]">{error}</p>}

        {result && (
          <div className="mt-4 rounded-2xl border border-[#cfe8dd] bg-white p-4 text-center">
            <p className="text-xs font-black uppercase text-[#16856f]">{result.rewardLabel}</p>
            <p className="mt-1 text-2xl font-black">{formatEuros(result.amount * 100)}</p>
            <p className="mt-1 text-xs text-[#69766c]">{result.message}</p>
            <p className="mt-2 flex items-center justify-center gap-1 text-[11px] font-bold text-[#16856f]">
              <Ticket className="h-3.5 w-3.5" /> Saldo: {formatEuros(result.newBalance * 100)}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
