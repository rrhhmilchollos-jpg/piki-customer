import { Bike, Check, Phone, Utensils, X } from "lucide-react";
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
  onClose: () => void;
  children: React.ReactNode;
};

const steps = [
  { label: "Registrado", state: "confirmed", icon: Check },
  { label: "En cocina", state: "preparing", icon: Utensils },
  { label: "Listo", state: "ready", icon: Check },
  { label: "Rider asignado", state: "assigned", icon: Bike },
  { label: "Recogido", state: "picked_up", icon: Check },
  { label: "En ruta", state: "onway", icon: Bike },
  { label: "Entregado", state: "delivered", icon: Check },
] as const;

const euros = new Intl.NumberFormat("es-ES", {
  style: "currency",
  currency: "EUR",
});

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
  onClose,
  children,
}: Props) {
  const stageRank: Record<TrackingStage, number> = {
    unverified: -1,
    confirmed: 0,
    preparing: 1,
    ready: 2,
    assigned: 3,
    picked_up: 4,
    onway: 5,
    delivered: 6,
    cancelled: -1,
  };
  const total = receipt?.totalCents ?? totalCents;

  return (
    <div
      className="fixed inset-0 z-[80] grid place-items-center bg-[#171715]/45 p-0 backdrop-blur-sm sm:p-4"
      data-piki-sensitive-activity="true"
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="customer-tracking-title"
        className="flex h-full max-h-[min(100dvh,52rem)] w-full max-w-md flex-col overflow-hidden rounded-none bg-[#f8f7f1] shadow-2xl sm:h-auto sm:rounded-[2rem]"
      >
        <header className="relative shrink-0 overflow-hidden bg-[#173f2d] p-5 pr-16 text-white">
          <div
            aria-hidden="true"
            className="absolute -right-12 -top-10 h-44 w-44 rounded-full border-[24px] border-white/10"
          />
          <button
            type="button"
            onClick={onClose}
            className="absolute right-5 top-5 grid h-9 w-9 place-items-center rounded-full bg-white/15 transition hover:bg-white/25"
            aria-label="Cerrar seguimiento"
          >
            <X className="h-4 w-4" />
          </button>
          <p className="relative text-xs font-bold uppercase tracking-[.16em] text-[#d7e9cf]">
            {reference ? `Pedido ${reference}` : "Pedido en seguimiento"}
          </p>
          {orderNumber && /^\d{12}$/.test(orderNumber) && <p className="relative mt-1 font-mono text-xs font-bold tracking-[.12em] text-[#e3efe0]">N.º {orderNumber}</p>}
          <h2
            id="customer-tracking-title"
            className="relative mt-1 font-display text-2xl font-semibold leading-tight tracking-[-.05em]"
          >
            {headline}
          </h2>
          <p className="relative mt-1 text-sm text-[#e3efe0]">
            {restaurant} · {statusLabel}
          </p>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto bg-[radial-gradient(ellipse_at_top,#fffdf5_0%,#f6f4ec_75%)] p-4">
          <div className="-mx-1 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <div
              aria-label="Progreso del pedido"
              className="relative grid min-w-[36rem] grid-cols-7 rounded-2xl border border-[#e7e9dd] bg-white/80 px-2 py-3 before:absolute before:left-[7.14%] before:right-[7.14%] before:top-7 before:h-0.5 before:bg-[#dfe6dc] sm:min-w-0"
            >
              {stage === "cancelled" ? (
                <p role="status" className="col-span-7 rounded-xl border border-[#e7c9c2] bg-[#fff1ed] px-3 py-3 text-center text-sm font-extrabold text-[#8a3d2c]">
                  Pedido cancelado. Si necesitas ayuda, llama a Soporte PIKI.
                </p>
              ) : steps.map(({ label, state, icon: Icon }, index) => {
                const active = fulfillmentVerified && stageRank[stage] >= index;
                return (
                  <div
                    key={state}
                    className="relative z-10 flex min-w-0 flex-col items-center gap-1 text-center"
                  >
                    <div
                      className={`grid h-8 w-8 shrink-0 place-items-center rounded-full border-4 border-[#FFFDF5] ${active ? "bg-[#FFD72E] text-white" : "bg-[#dfe6dc] text-[#758275]"}`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <span
                      className={`whitespace-nowrap text-xs font-bold ${active ? "text-[#263229]" : "text-[#879187]"}`}
                    >
                      {label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <section
            role="status"
            aria-live="polite"
            className={`mt-4 rounded-2xl border p-3 ${lookupFailed ? "border-[#e7c9c2] bg-[#fff1ed]" : "border-[#eadfce] bg-[#fff8d9]"}`}
          >
            <h3 className="font-extrabold text-[#29251e]">{paymentTitle}</h3>
            <p className="mt-1 text-sm leading-relaxed text-[#514c42]">
              {paymentDescription}
            </p>
            {total != null && !lookupFailed && (
              <div className="mt-3 rounded-xl bg-[#171715] p-3 text-white">
                <p className="text-[11px] font-extrabold uppercase tracking-[.14em] text-[#FFD72E]">
                  {paymentLabel}
                </p>
                <p className="mt-1 text-3xl font-black leading-none">
                  {euros.format(total / 100)}
                </p>
                <p className="mt-1 text-xs text-[#e3efe0]">
                  {cashDue
                    ? "Tenlo a mano al recibirlo; todavía no se ha cobrado."
                    : "Importe total registrado para este pedido."}
                </p>
              </div>
            )}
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
          </section>

          {pickupReady && (
            <p className="mt-3 rounded-xl bg-[#eef9ec] px-3 py-2 text-xs font-bold text-[#35683b]">
              Listo para recoger · la asignación del rider se confirma por
              separado.
            </p>
          )}
          {stage === "delivered" && (
            <p role="status" className="mt-3 rounded-xl bg-[#eef9ec] px-3 py-2 text-center text-sm font-extrabold text-[#35683b]">
              Pedido entregado. ¡Que aproveche!
            </p>
          )}
          {children}
        </div>
        <a href="tel:+34634038662" aria-label="Llamar a Soporte PIKI, 634 038 662" className="flex shrink-0 items-center justify-center gap-2 border-t border-[#e6ddd2] bg-white px-4 py-3 pb-[calc(.75rem+env(safe-area-inset-bottom))] text-sm font-extrabold text-[#314037]">
          <Phone aria-hidden="true" className="h-4 w-4" /> Ayuda PIKI · 634 038 662
        </a>
      </section>
    </div>
  );
}
