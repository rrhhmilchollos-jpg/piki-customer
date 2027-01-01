import { ShieldCheck } from "lucide-react";
import type { CanonicalOrderQuote } from "../../../shared/customerQuote";
import { validCanonicalQuote } from "../../../shared/customerQuote";

const euros = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });

export function CheckoutBreakdown({
  quote,
  subtotalCents,
  ready,
  message,
}: {
  quote?: CanonicalOrderQuote;
  subtotalCents: number;
  ready: boolean;
  message: string;
}) {
  const hasQuote = Boolean(quote && validCanonicalQuote(quote, subtotalCents));
  const showTotal = ready && hasQuote;
  const minimumOrderCents = quote && typeof quote.minimumOrderCents === "number" && Number.isSafeInteger(quote.minimumOrderCents) ? quote.minimumOrderCents : 0;
  const minimumMet = quote?.minimumOrderMet === true;
  const missingMinimumCents = Math.max(0, minimumOrderCents - subtotalCents);
  const freeOverEight = hasQuote && subtotalCents > 800 && quote!.deliveryFeeCents === 0 && quote!.serviceFeeCents === 0;

  return (
    <div role="status" aria-live="polite">
      <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-[#a7adb8]">Resumen</p>
      <div className="rounded-2xl border border-[#23262e] bg-[#12141a] p-4">
      <div className="flex items-end justify-between gap-3 border-b border-dashed border-[#23262e] pb-3">
        <span className="text-sm font-extrabold text-white">{showTotal ? "Total del pedido" : "Productos de la cesta"}</span>
        <span className="text-2xl font-black leading-none text-white">{euros.format((showTotal ? quote!.totalCents! : subtotalCents) / 100)}</span>
      </div>
      {hasQuote && <div className="mt-3 space-y-1.5 text-sm text-[#a7adb8]">
        <p className="flex justify-between gap-3"><span>Productos</span><span>{euros.format(subtotalCents / 100)}</span></p>
        <p className={`flex justify-between gap-3 ${freeOverEight ? "font-bold text-[#7ee2b8]" : ""}`}>
          <span>Envío a tu dirección</span>
          <span>{freeOverEight ? "Gratis (0,00 €)" : euros.format(quote!.deliveryFeeCents! / 100)}</span>
        </p>
        {Number.isSafeInteger(quote!.serviceFeeCents) && <p className="flex justify-between gap-3"><span>Tasa de servicio</span><span>{euros.format(quote!.serviceFeeCents! / 100)}</span></p>}
        <p className={`flex justify-between gap-3 ${minimumMet ? "text-[#7ee2b8]" : "font-extrabold text-[#ffb59d]"}`}>
          <span>Pedido mínimo de productos</span><span>{euros.format(minimumOrderCents / 100)}</span>
        </p>
      </div>}
      {freeOverEight && <p className="mt-2 text-xs font-bold text-[#7ee2b8]">Pedido superior a 8 €: envío gratis y sin gastos de gestión.</p>}
      {hasQuote && !minimumMet && missingMinimumCents > 0 && <p className="mt-2 text-xs font-bold text-[#ffb59d]">Añade {euros.format(missingMinimumCents / 100)} en productos para alcanzar el mínimo. El envío y las tasas no cuentan.</p>}
      {!hasQuote && <p className="mt-2 text-xs text-[#a7adb8]">Envío, tasas y mínimo pendientes de comprobar con tu dirección. Este importe es solo de productos.</p>}
      {showTotal && quote!.creditAppliedCents > 0 && <p className="mt-2 text-[11px] font-bold text-[#7ee2b8]">Crédito aplicado por PIKI: −{euros.format(quote!.creditAppliedCents / 100)}</p>}
      {showTotal && (quote!.promoDiscountCents ?? 0) > 0 && <p className="mt-2 text-[11px] font-bold text-[#7ee2b8]">Descuento promocional: −{euros.format(quote!.promoDiscountCents! / 100)}</p>}
      {showTotal ? <p className="mt-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-[#7ee2b8]"><ShieldCheck className="h-3.5 w-3.5" /> Importe verificado antes de pagar</p> : <p className={`mt-2 text-xs ${quote && !minimumMet ? "font-bold text-[#ffb59d]" : "text-[#a7adb8]"}`}>{quote && !minimumMet ? quote.minimumOrderMessage || message || "El mínimo aún no se ha confirmado. Actualiza el importe antes de pagar." : message || "Te confirmamos el importe y la disponibilidad antes de pagar."}</p>}
      </div>
    </div>
  );
}
