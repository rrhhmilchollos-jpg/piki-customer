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

  return (
    <div className="rounded-2xl border border-[#e6ddd2] bg-[#fffdf5] p-4" role="status" aria-live="polite">
      <div className="flex items-end justify-between gap-3">
        <span className="text-sm font-extrabold text-[#171715]">{showTotal ? "Total del pedido" : "Productos de la cesta"}</span>
        <span className="text-2xl font-black leading-none text-[#171715]">{euros.format((showTotal ? quote!.totalCents! : subtotalCents) / 100)}</span>
      </div>
      {hasQuote && <div className="mt-3 space-y-1 border-t border-[#eee6dc] pt-3 text-xs text-[#46544a]">
        <p className="flex justify-between gap-3"><span>Productos</span><span>{euros.format(subtotalCents / 100)}</span></p>
        <p className="flex justify-between gap-3"><span>Envío a tu dirección</span><span>{euros.format(quote!.deliveryFeeCents! / 100)}</span></p>
        {Number.isSafeInteger(quote!.serviceFeeCents) && <p className="flex justify-between gap-3"><span>Tasa de servicio</span><span>{euros.format(quote!.serviceFeeCents! / 100)}</span></p>}
        <p className={`flex justify-between gap-3 ${minimumMet ? "text-[#16856f]" : "font-extrabold text-[#a04b35]"}`}>
          <span>Pedido mínimo de productos</span><span>{euros.format(minimumOrderCents / 100)}</span>
        </p>
      </div>}
      {hasQuote && !minimumMet && missingMinimumCents > 0 && <p className="mt-2 text-xs font-bold text-[#a04b35]">Añade {euros.format(missingMinimumCents / 100)} en productos para alcanzar el mínimo. El envío y las tasas no cuentan.</p>}
      {!hasQuote && <p className="mt-2 text-xs text-[#69766c]">Envío, tasas y mínimo pendientes de comprobar con tu dirección. Este importe es solo de productos.</p>}
      {showTotal && quote!.creditAppliedCents > 0 && <p className="mt-2 text-[11px] font-bold text-[#16856f]">Crédito aplicado por PIKI: −{euros.format(quote!.creditAppliedCents / 100)}</p>}
      {showTotal && (quote!.promoDiscountCents ?? 0) > 0 && <p className="mt-2 text-[11px] font-bold text-[#16856f]">Descuento promocional: −{euros.format(quote!.promoDiscountCents! / 100)}</p>}
      {showTotal ? <p className="mt-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-[#16856f]"><ShieldCheck className="h-3.5 w-3.5" /> Importe verificado antes de pagar</p> : <p className={`mt-2 text-xs ${quote && !minimumMet ? "font-bold text-[#a04b35]" : "text-[#69766c]"}`}>{quote && !minimumMet ? quote.minimumOrderMessage || message || "El mínimo aún no se ha confirmado. Actualiza el importe antes de pagar." : message || "Te confirmamos el importe y la disponibilidad antes de pagar."}</p>}
    </div>
  );
}
