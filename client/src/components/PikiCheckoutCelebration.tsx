import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Check, Sparkles } from "lucide-react";
import { usePikiSeason } from "./SeasonBanner";

const money = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });

type PikiCheckoutCelebrationProps = {
  open: boolean;
  shortOrderNumber?: string | null;
  orderNumber?: string | null;
  pickupShortCode?: string | null;
  totalCents?: number;
  paymentLabel: string;
  onContinue: () => void;
  onViewOrder: () => void;
};

const confetti = [
  ["left-[12%] top-[20%]", "bg-[#FFD72E]", "-rotate-12"],
  ["left-[22%] top-[12%]", "bg-[#dc5c35]", "rotate-45"],
  ["right-[17%] top-[18%]", "bg-[#bde1bc]", "rotate-12"],
  ["right-[10%] top-[39%]", "bg-[#FFD72E]", "rotate-[70deg]"],
  ["left-[9%] top-[45%]", "bg-[#f2b197]", "rotate-[25deg]"],
  ["right-[25%] bottom-[20%]", "bg-[#dc5c35]", "-rotate-45"],
];

export function PikiCheckoutCelebration({
  open,
  shortOrderNumber,
  orderNumber,
  pickupShortCode,
  totalCents,
  paymentLabel,
  onContinue,
  onViewOrder,
}: PikiCheckoutCelebrationProps) {
  const reduceMotion = useReducedMotion();
  const season = usePikiSeason();
  const total = typeof totalCents === "number" ? money.format(totalCents / 100) : null;
  const canonicalOrderNumber = typeof orderNumber === "string" && /^\d{12}$/.test(orderNumber)
    ? orderNumber
    : typeof shortOrderNumber === "string" && /^\d{12}$/.test(shortOrderNumber) ? shortOrderNumber : null;
  const pickupCode = canonicalOrderNumber?.slice(-3)
    ?? (typeof pickupShortCode === "string" && /^\d{3}$/.test(pickupShortCode) ? pickupShortCode : null)
    ?? (typeof shortOrderNumber === "string" && /^\d{3}$/.test(shortOrderNumber) ? shortOrderNumber : null);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[95] grid place-items-end bg-[#171715]/50 p-4 backdrop-blur-sm sm:place-items-center sm:p-6"
          data-piki-sensitive-activity="true"
          role="dialog"
          aria-modal="true"
          aria-labelledby="piki-checkout-confirmation-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0.12 : 0.22 }}
        >
          <motion.div
            className={`relative w-full max-w-md overflow-hidden rounded-[2rem] bg-[#FFFDF5] p-6 shadow-2xl sm:p-8 ${season !== "none" ? "piki-checkout-celebration--season" : ""}`}
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 26, scale: 0.97 }}
            animate={reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 18, scale: 0.98 }}
            transition={{ duration: reduceMotion ? 0.14 : 0.42, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
              {confetti.map(([position, color, rotation], index) => (
                <motion.span
                  key={position}
                  className={`absolute h-3 w-1.5 rounded-full ${position} ${color} ${rotation}`}
                  initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.4 }}
                  animate={reduceMotion ? { opacity: 0.72 } : { opacity: [0, 1, 1], y: [0, 10, 0], scale: [0.4, 1, 0.8], rotate: [0, index % 2 ? 35 : -35, 0] }}
                  transition={{ delay: reduceMotion ? 0 : index * 0.045, duration: reduceMotion ? 0.12 : 0.75, ease: "easeOut" }}
                />
              ))}
            </div>

            <div className="relative text-center">
              {season !== "none" && <img className="piki-checkout-mascot" src="/season/christmas-bee-badge.png" alt="" aria-hidden="true" width={92} height={92} loading="lazy" decoding="async" />}
              <motion.div
                className="mx-auto grid h-16 w-16 place-items-center rounded-[1.35rem] bg-[#FFD72E] text-[#171715] shadow-[0_12px_24px_rgba(255,215,46,.26)]"
                initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.55, rotate: -8 }}
                animate={reduceMotion ? { opacity: 1 } : { opacity: 1, scale: [0.55, 1.08, 1], rotate: [0, 4, 0] }}
                transition={{ duration: reduceMotion ? 0.12 : 0.55, ease: [0.22, 1, 0.36, 1] }}
              >
                <Check className="h-8 w-8" strokeWidth={3} />
              </motion.div>
              <p className="mt-6 text-xs font-black uppercase tracking-[.16em] text-[#dc5c35]">{season === "none" ? "Lanzamiento confirmado" : season === "three_kings" ? "Ruta de Reyes confirmada" : "Ruta navideña confirmada"}</p>
              <h2 id="piki-checkout-confirmation-title" className="mt-2 font-display text-4xl font-semibold leading-[.95] tracking-[-.06em]">¡Ya va volando!</h2>
              <p className="mx-auto mt-4 max-w-sm text-sm leading-relaxed text-[#68746a]">{season === "none" ? "Tu pedido está guardado y PIKI te avisará cuando esté a punto de aterrizar." : "Tu pedido está guardado. Te avisaremos cuando el reparto avance y podrás ver su seguimiento."}</p>
            </div>

            <div className="relative mt-6 grid gap-2 rounded-2xl border border-[#e7dfd5] bg-white p-4 text-sm">
              {pickupCode && <div className="flex items-center justify-between gap-4"><span className="text-[#718076]">Pedido</span><strong className="font-mono text-lg font-black">PIKI #{pickupCode}</strong></div>}
              {canonicalOrderNumber && <div className="flex items-center justify-between gap-4"><span className="text-[#718076]">Número completo</span><strong className="font-mono text-xs">{canonicalOrderNumber}</strong></div>}
              <div className="flex items-center justify-between gap-4"><span className="text-[#718076]">Pago</span><strong>{paymentLabel}</strong></div>
              {total && <div className="flex items-center justify-between gap-4"><span className="text-[#718076]">Total</span><strong>{total}</strong></div>}
            </div>

            <div className="relative mt-5 grid gap-2 sm:grid-cols-[1fr_auto]">
              <button type="button" onClick={onViewOrder} className="flex items-center justify-center gap-2 rounded-xl bg-[#171715] px-4 py-3.5 text-sm font-extrabold text-white transition hover:bg-black active:scale-[.98]">
                Ver seguimiento <ArrowRight className="h-4 w-4" />
              </button>
              <button type="button" onClick={onContinue} className="rounded-xl border border-[#ded5ca] bg-white px-4 py-3.5 text-sm font-extrabold text-[#171715] transition hover:bg-[#faf6f0] active:scale-[.98]">Seguir mirando</button>
            </div>
            <p className="relative mt-4 flex items-center justify-center gap-1.5 text-center text-xs text-[#7b857d]"><Sparkles className="h-3.5 w-3.5 text-[#dc5c35]" /> Gracias por volar con PIKI.</p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
