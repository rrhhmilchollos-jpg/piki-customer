import { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";

/**
 * Checkout summary.
 *
 * The Customer sees one final price with PIKI's commission, taxes and fees
 * already inside it. There is no internal margin, no commission line and no
 * fee stack on screen: the only things shown are the total and, when it
 * applies, how much of it is the delivery and how much has been discounted,
 * because Spanish consumer law requires the delivery cost to be stated.
 */

const euros = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });

function sessionHeaders() {
  const headers = new Headers();
  try {
    const token = localStorage.getItem("piki-customer-session");
    if (token) headers.set("X-PIKI-Session", token);
  } catch {
    // Storage blocked: cookies still authenticate.
  }
  return headers;
}

export function CheckoutBreakdown({ subtotalCents, deliveryFeeCents, serviceFeeCents = 0, estimated = false }: { subtotalCents: number; deliveryFeeCents: number; serviceFeeCents?: number; estimated?: boolean }) {
  const [creditsCents, setCreditsCents] = useState(0);

  useEffect(() => {
    // Do not claim credit application without a canonical, customer-scoped quote.
    if (estimated) return;
    let active = true;
    fetch("/api/v1/customer/credits", { credentials: "include", headers: sessionHeaders() })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload) => { if (active && payload) setCreditsCents(Number((payload as any).creditsCents || 0)); })
      .catch(() => undefined);
    return () => { active = false; };
  }, [subtotalCents, estimated]);

  const gross = Math.max(0, subtotalCents + deliveryFeeCents + serviceFeeCents);
  const discount = estimated ? 0 : Math.min(creditsCents, gross);
  const total = Math.max(0, gross - discount);

  return (
    <div className="rounded-2xl border border-[#e6ddd2] bg-[#fffdf5] p-4">
      <div className="flex items-end justify-between gap-3">
        <span className="text-sm font-extrabold text-[#171715]">{estimated ? "Total estimado" : "Total a pagar"}</span>
        <span className="text-2xl font-black leading-none text-[#171715]">{euros.format(total / 100)}</span>
      </div>
      <p className="mt-2 text-[11px] font-bold leading-relaxed text-[#69766c]">
        {estimated ? "Estimación local: " : ""}{deliveryFeeCents === 0 ? "Envío gratis incluido" : `Incluye ${euros.format(deliveryFeeCents / 100)} de envío`}{serviceFeeCents > 0 ? ` y ${euros.format(serviceFeeCents / 100)} de gestión` : ""}
        {discount > 0 ? ` · ${euros.format(discount / 100)} de crédito PIKI aplicado` : ""}
      </p>
      <p className="mt-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-[#16856f]">
        <ShieldCheck className="h-3.5 w-3.5" /> {estimated ? "Revisa el total del servidor en Stripe antes de pagar" : "Precio final · IVA y gestión incluidos"}
      </p>
    </div>
  );
}
