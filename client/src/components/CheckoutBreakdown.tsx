import { ShieldCheck } from "lucide-react";
import type { CanonicalOrderQuote } from "../../../shared/customerQuote";
const euros = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });
export function CheckoutBreakdown({ quote, subtotalCents, ready, message }: { quote?: CanonicalOrderQuote; subtotalCents: number; ready: boolean; message: string }) {
  return <div className="rounded-2xl border border-[#e6ddd2] bg-[#fffdf5] p-4" role="status">
    <div className="flex items-end justify-between gap-3"><span className="text-sm font-extrabold text-[#171715]">{ready ? "Total del pedido" : "Productos de la cesta"}</span><span className="text-2xl font-black leading-none text-[#171715]">{euros.format((ready ? quote!.totalCents! : subtotalCents) / 100)}</span></div>
    {ready && quote!.creditAppliedCents > 0 && <p className="mt-2 text-[11px] font-bold text-[#16856f]">Crédito aplicado por PIKI: −{euros.format(quote!.creditAppliedCents / 100)}</p>}
    {ready && (quote!.promoDiscountCents ?? 0) > 0 && <p className="mt-2 text-[11px] font-bold text-[#16856f]">Promoción de bienvenida (envío gratis): −{euros.format(quote!.promoDiscountCents! / 100)}</p>}
    {ready ? <><p className="mt-2 text-[11px] font-bold leading-relaxed text-[#69766c]">Envío: {euros.format(quote!.deliveryFeeCents! / 100)} · Tasa de servicio: {euros.format(quote!.serviceFeeCents! / 100)}.</p><p className="mt-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-[#16856f]"><ShieldCheck className="h-3.5 w-3.5" /> {quote!.serviceFeeCents === 0 ? "Importe verificado por PIKI · tasa de servicio 0 €" : "Importe verificado por PIKI"}</p></> : <p className="mt-2 text-xs text-[#69766c]">{message || "Estamos preparando el importe final del pedido."}</p>}
  </div>;
}
