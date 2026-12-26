import { ArrowLeft, Bike, Check, ChevronDown } from "lucide-react";
import { useState } from "react";
import { OrderReceipt, type OrderReceiptData } from "@/components/OrderReceipt";
import type { TrackingStage } from "@/lib/customerOrderTracking";

type Props = {
  reference?: string | null;
  orderNumber?: string | null;
  headline: string;
  restaurant: string;
  statusLabel: string;
  stage: TrackingStage;
  fulfillmentVerified: boolean;
  paymentTitle: string;
  paymentDescription: string;
  paymentLabel: string;
  receiptPaymentLabel: string;
  totalCents?: number | null;
  cashDue: boolean;
  receipt?: OrderReceiptData | null;
  pickupReady: boolean;
  lookupFailed: boolean;
  /** ETA grande solo si el backend la publica (nunca inventada). */
  etaLabel?: string | null;
  /** Nombre público del rider asignado (solo si el backend lo publica). */
  riderName?: string | null;
  onClose: () => void;
  children: React.ReactNode;
};

const euros = new Intl.NumberFormat("es-ES", {
  style: "currency",
  currency: "EUR",
});

/** Stepper oficial de 4 estados (DESIGN_SYSTEM.md); las fases internas se agrupan aquí. */
const DISPLAY_STEPS = [
  { label: "Pedido confirmado" },
  { label: "Preparando en cocina" },
  { label: "En camino hacia ti" },
  { label: "Entregado" },
] as const;

function displayStepIndex(stage: TrackingStage, fulfillmentVerified: boolean): number {
  if (!fulfillmentVerified || stage === "unverified" || stage === "cancelled") return -1;
  if (stage === "delivered") return 3;
  if (stage === "picked_up" || stage === "onway") return 2;
  if (stage === "ready" || stage === "assigned") return 1;
  return 0;
}

export function CustomerTrackingCard({
  reference,
  orderNumber,
  headline,
  restaurant,
  statusLabel,
  stage,
  fulfillmentVerified,
  paymentTitle,
  paymentDescription,
  paymentLabel,
  receiptPaymentLabel,
  totalCents,
  cashDue,
  receipt,
  pickupReady,
  lookupFailed,
  etaLabel,
  riderName,
  onClose,
  children,
}: Props) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const total = receipt?.totalCents ?? totalCents;
  const itemCount = receipt ? receipt.items.reduce((sum, item) => sum + item.quantity, 0) : null;
  const stepIndex = displayStepIndex(stage, fulfillmentVerified);
  const progressPercent = stage === "delivered" ? 100 : stage === "cancelled" || stage === "unverified" ? 0 : [18, 38, 72][Math.max(0, stepIndex)] ?? 18;
  const pillState = stage === "delivered" ? "Entregado" : stage === "cancelled" ? "Cancelado" : stage === "picked_up" || stage === "onway" ? "En reparto" : fulfillmentVerified ? statusLabel : "En curso";

  return (
    <div
      className="fixed inset-0 z-[80] bg-[#0F1012] text-white"
      data-piki-sensitive-activity="true"
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="customer-tracking-title"
        className="relative mx-auto flex h-full w-full max-w-md flex-col overflow-hidden bg-[#0F1012] sm:max-w-lg"
      >
        {/* Píldora flotante con la referencia (sobre el mapa) */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex justify-center px-4 pt-4">
          <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-[#2A2D35] bg-[#0F1012]/90 py-2 pl-2 pr-4 shadow-lg backdrop-blur">
            <button
              type="button"
              onClick={onClose}
              aria-label="Volver"
              className="grid h-8 w-8 place-items-center rounded-full text-white transition hover:bg-white/10"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <p className="text-sm font-semibold text-white">
              Pedido {reference || "en seguimiento"} · <span className="text-[#10B981]">{pillState}</span>
            </p>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {/* Mapa en vivo inyectado por Home (CustomerLiveTracking) */}
          <div className="relative">{children}</div>

          {/* Panel inferior de estado */}
          <div className="relative z-10 -mt-6 rounded-t-[1.75rem] border-t border-[#2A2D35] bg-[#181A1F] px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-5 shadow-[0_-12px_40px_rgba(0,0,0,.45)]">
            <p role="status" className="flex items-center gap-2 text-sm font-bold text-[#10B981]">
              <span aria-hidden="true" className="relative flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#10B981] opacity-60" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#10B981]" />
              </span>
              {headline}
            </p>
            {etaLabel && stage !== "delivered" && stage !== "cancelled" && (
              <p className="mt-1 text-[1.7rem] font-black leading-tight text-white">{etaLabel}</p>
            )}
            <div
              aria-hidden="true"
              className="mt-3 h-2 overflow-hidden rounded-full bg-[#2A2D35]"
            >
              <div className="h-full rounded-full bg-[#F5A623] transition-all duration-700" style={{ width: `${progressPercent}%` }} />
            </div>
            {/* Stepper oficial */}
            <ol aria-label="Progreso del pedido" className="mt-5 space-y-3">
              {DISPLAY_STEPS.map((step, index) => {
                const done = stepIndex >= 0 && index < stepIndex;
                const current = index === stepIndex && stage !== "delivered";
                const delivered = stage === "delivered" && index === 3;
                return (
                  <li key={step.label} className="flex items-center gap-3" aria-current={current ? "step" : undefined}>
                    <span
                      aria-hidden="true"
                      className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${done || delivered ? "bg-[#10B981] text-white" : current ? "bg-[#F5A623] text-[#171a20]" : "border border-[#2A2D35] bg-transparent text-[#8b93a3]"}`}
                    >
                      {done || delivered ? <Check className="h-4 w-4" /> : current ? <Bike className="h-4 w-4" /> : <span className="h-1.5 w-1.5 rounded-full bg-current" />}
                    </span>
                    <span className="min-w-0">
                      <span className={`block text-sm ${done || delivered ? "font-semibold text-white" : current ? "font-extrabold text-[#F5A623]" : "text-[#8b93a3]"}`}>{step.label}</span>
                      {current && index === 2 && riderName && <span className="block text-xs font-normal text-[#8b93a3]">{riderName} lleva tu pedido caliente</span>}
                    </span>
                    {(done || delivered) && <Check aria-hidden="true" className="h-4 w-4 text-[#10B981]" />}
                    {current && index === 2 && <span className="sr-only">●</span>}
                  </li>
                );
              })}
            </ol>

            {stage === "cancelled" ? (
              <p role="status" className="mt-5 rounded-xl border border-[#7a3b26] bg-[#2a1710] px-3 py-3 text-center text-sm font-extrabold text-[#ffb59d]">
                Pedido cancelado. Si necesitas ayuda, llama a Soporte PIKI.
              </p>
            ) : lookupFailed ? (
              <p role="status" className="mt-5 rounded-xl border border-[#7a3b26] bg-[#2a1710] px-3 py-3 text-center text-sm font-extrabold text-[#ffb59d]">
                Pedido no verificado. Si necesitas ayuda, llama a Soporte PIKI.
              </p>
            ) : null}

            {pickupReady && stage !== "delivered" && (
              <p className="mt-4 rounded-xl bg-[#10B981]/15 px-3 py-2 text-xs font-bold text-[#7ee2b8]">
                Listo para recoger · la asignación del rider se confirma por separado.
              </p>
            )}
            {stage === "delivered" && (
              <p role="status" className="mt-4 rounded-xl bg-[#10B981]/15 px-3 py-2 text-center text-sm font-extrabold text-[#7ee2b8]">
                Pedido entregado. ¡Que aproveche!
              </p>
            )}

            {/* Resumen + Ver detalles (ticket y pago reales) */}
            <div className="mt-5 rounded-2xl border border-[#2A2D35] bg-[#0F1012] p-4">
              <div className="flex items-center justify-between gap-3">
                <p className="min-w-0 text-sm font-semibold text-white">
                  {restaurant}
                  {itemCount != null ? ` · ${itemCount} ${itemCount === 1 ? "artículo" : "artículos"}` : ""}
                  {total != null && !lookupFailed ? ` · ${euros.format(total / 100)}` : ""}
                </p>
                <button
                  type="button"
                  onClick={() => setDetailsOpen((value) => !value)}
                  aria-expanded={detailsOpen}
                  className="inline-flex shrink-0 items-center gap-1 text-sm font-bold text-[#F5A623]"
                >
                  Ver detalles <ChevronDown aria-hidden="true" className={`h-4 w-4 transition ${detailsOpen ? "rotate-180" : ""}`} />
                </button>
              </div>
              {detailsOpen && (
                <div className="mt-4 space-y-3">
                  <section aria-label="Pago y total" className="rounded-xl border border-[#2A2D35] bg-[#181A1F] p-3">
                    <h3 id="customer-tracking-title" className="font-extrabold text-white">{paymentTitle}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-[#c8cdd6]">{paymentDescription}</p>
                    {total != null && !lookupFailed && (
                      <div className="mt-3 rounded-xl bg-[#0F1012] p-3 text-white">
                        <p className="text-[11px] font-extrabold uppercase tracking-[.14em] text-[#F5A623]">{paymentLabel}</p>
                        <p className="mt-1 text-3xl font-black leading-none">{euros.format(total / 100)}</p>
                        <p className="mt-1 text-xs text-[#8b93a3]">
                          {cashDue ? "Tenlo a mano al recibirlo; todavía no se ha cobrado." : "Importe total registrado para este pedido."}
                        </p>
                      </div>
                    )}
                  </section>
                  {!lookupFailed && (
                    <OrderReceipt
                      receipt={receipt}
                      totalCents={totalCents}
                      restaurant={restaurant}
                      reference={reference}
                      cashDue={cashDue}
                      paymentLabel={receiptPaymentLabel}
                    />
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

      </section>
    </div>
  );
}
