import { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";

/**
 * Transparent checkout breakdown.
 *
 * The numbers come from the API (`/customer/checkout/price-breakdown`) once the
 * session is available, so what the Customer reads is exactly what the server
 * will charge. Until then it renders the same arithmetic locally, never a
 * hardcoded total. The wallet credit is shown as its own negative line: PIKI
 * does not "absorb" discounts into an opaque total.
 */

type Breakdown = { subtotalCents: number; deliveryFeeCents: number; serviceFeeCents: number; discountCents: number; tipCents: number; totalCents: number };

const euros = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });

function sessionHeaders() {
  const headers = new Headers();
  try {
    const token = localStorage.getItem("piki-customer-session");
    if (token) headers.set("X-PIKI-Session", token);
  } catch {
    // Ignore storage restrictions; cookies still authenticate the request.
  }
  return headers;
}

function localBreakdown(subtotalCents: number, deliveryFeeCents: number, serviceFeeCents: number, discountCents: number): Breakdown {
  const discount = Math.min(Math.max(0, discountCents), subtotalCents + deliveryFeeCents + serviceFeeCents);
  return {
    subtotalCents,
    deliveryFeeCents,
    serviceFeeCents,
    discountCents: discount,
    tipCents: 0,
    totalCents: Math.max(0, subtotalCents + deliveryFeeCents + serviceFeeCents - discount),
  };
}

export function CheckoutBreakdown({ subtotalCents, deliveryFeeCents, serviceFeeCents = 0, freeDeliveryReason }: { subtotalCents: number; deliveryFeeCents: number; serviceFeeCents?: number; freeDeliveryReason?: string | null }) {
  const [creditsCents, setCreditsCents] = useState(0);
  const [verified, setVerified] = useState<Breakdown | null>(null);

  useEffect(() => {
    let active = true;
    const headers = sessionHeaders();
    Promise.allSettled([
      fetch("/api/v1/customer/credits", { credentials: "include", headers }).then((response) => (response.ok ? response.json() : null)),
    ]).then(([credits]) => {
      if (!active) return;
      const available = credits.status === "fulfilled" && credits.value ? Number((credits.value as any).creditsCents || 0) : 0;
      setCreditsCents(available);
      const params = new URLSearchParams({ subtotalCents: String(subtotalCents), deliveryFeeCents: String(deliveryFeeCents), serviceFeeCents: String(serviceFeeCents), discountCents: String(available) });
      return fetch(`/api/v1/customer/checkout/price-breakdown?${params.toString()}`, { credentials: "include", headers })
        .then((response) => (response.ok ? response.json() : null))
        .then((payload) => { if (active && payload?.priceBreakdown) setVerified(payload.priceBreakdown as Breakdown); });
    }).catch(() => undefined);
    return () => { active = false; };
  }, [subtotalCents, deliveryFeeCents, serviceFeeCents]);

  const breakdown = verified || localBreakdown(subtotalCents, deliveryFeeCents, serviceFeeCents, creditsCents);

  return (
    <div className="rounded-2xl border border-[#e6ddd2] bg-white p-4">
      <p className="text-[11px] font-black uppercase tracking-[.14em] text-[#16856f]">Lo que vas a pagar</p>
      <div className="mt-3 space-y-2 text-sm">
        <Row label="Productos" value={euros.format(breakdown.subtotalCents / 100)} />
        <Row
          label="Entrega"
          value={breakdown.deliveryFeeCents === 0 ? "Gratis" : euros.format(breakdown.deliveryFeeCents / 100)}
          hint={breakdown.deliveryFeeCents === 0 ? freeDeliveryReason || "Sin coste de envío" : undefined}
          highlight={breakdown.deliveryFeeCents === 0}
        />
        {breakdown.serviceFeeCents > 0 && <Row label="Tasa de servicio" value={euros.format(breakdown.serviceFeeCents / 100)} />}
        {breakdown.tipCents > 0 && <Row label="Propina para tu Rider" value={euros.format(breakdown.tipCents / 100)} />}
        {breakdown.discountCents > 0 && <Row label="Créditos PIKI" value={`−${euros.format(breakdown.discountCents / 100)}`} highlight />}
        <div className="mt-3 flex items-center justify-between border-t border-[#e6ddd2] pt-3">
          <span className="text-base font-extrabold">Total</span>
          <span className="text-lg font-black">{euros.format(breakdown.totalCents / 100)}</span>
        </div>
      </div>
      <p className="mt-3 flex items-start gap-2 rounded-xl bg-[#eef7f4] px-3 py-2 text-[11px] font-bold leading-relaxed text-[#16856f]">
        <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        Este es el importe final. Sin cargos de gestión, sin subidas al confirmar y sin sorpresas en el recibo.
      </p>
    </div>
  );
}

function Row({ label, value, hint, highlight }: { label: string; value: string; hint?: string; highlight?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="text-[#5c574f]">
        {label}
        {hint && <span className="mt-0.5 block text-[10px] font-bold uppercase tracking-wide text-[#16856f]">{hint}</span>}
      </span>
      <span className={highlight ? "font-extrabold text-[#16856f]" : "font-semibold text-[#171715]"}>{value}</span>
    </div>
  );
}
