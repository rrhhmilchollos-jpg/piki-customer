const euros = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });
export type OrderReceiptData = {
  items: Array<{ name: string; quantity: number; unitPriceCents: number; options: string[] }>;
  scheduledFor?: string | null;
  scheduledTimeZone?: string | null;
  subtotalCents: number;
  deliveryFeeCents: number;
  serviceFeeCents: number;
  creditAppliedCents: number;
  promoDiscountCents: number;
  totalCents: number;
};

/** Ticket de compra al estilo de un supermercado; el aviso de efectivo vive en la tarjeta de seguimiento. */
export function OrderReceipt({ receipt, totalCents, restaurant, reference, cashDue, paymentLabel }: { receipt?: OrderReceiptData | null; totalCents?: number | null; restaurant: string; reference?: string | null; cashDue: boolean; paymentLabel?: string }) {
  const total = receipt?.totalCents ?? totalCents ?? null;
  let scheduledLabel: string | null = null;
  if (receipt?.scheduledFor) {
    const scheduled = new Date(receipt.scheduledFor);
    if (Number.isFinite(scheduled.getTime())) {
      try { scheduledLabel = new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: receipt.scheduledTimeZone || "Europe/Madrid" }).format(scheduled); }
      catch { scheduledLabel = null; }
    }
  }
  const row = (label: string, cents: number, tone?: "green") => <div className={`flex justify-between gap-3 ${tone === "green" ? "text-[#16856f]" : ""}`}><span>{label}</span><span className="shrink-0">{tone === "green" ? "−" : ""}{euros.format(cents / 100)}</span></div>;
  return <div className="mt-3 space-y-3">
    <section aria-label="Ticket de compra" className="rounded-lg border border-dashed border-[#bdb3a4] bg-white p-3 font-mono text-[11px] leading-snug text-[#26231f]">
      <p className="text-center text-xs font-bold tracking-widest">TICKET DE COMPRA</p>
      <p className="mt-0.5 text-center text-[10px] text-[#6c786e]">{restaurant}{reference ? ` · Pedido ${reference}` : ""}</p>
      {scheduledLabel && <p className="mt-2 rounded bg-[#fff8d9] px-2 py-1 text-center text-[10px] font-bold">PEDIDO PROGRAMADO · HORA LOCAL DEL COMERCIO<br />{scheduledLabel}</p>}
      <div className="my-2 border-t border-dashed border-[#bdb3a4]" />
      {receipt && receipt.items.length > 0 ? <ul className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
        {receipt.items.map((item, index) => <li key={`${item.name}-${index}`} className="grid grid-cols-[2rem_1fr_auto] gap-x-2">
          <span>{item.quantity}×</span>
          <span className="min-w-0 break-words">{item.name}{item.options.length > 0 && <span className="block text-[10px] text-[#6c786e]">{item.options.join(", ")}</span>}{item.quantity > 1 && <span className="block text-[10px] text-[#6c786e]">{euros.format(item.unitPriceCents / 100)} / ud.</span>}</span>
          <span className="shrink-0">{euros.format((item.unitPriceCents * item.quantity) / 100)}</span>
        </li>)}
      </ul> : <p className="text-[#6c786e]">El detalle de productos no está disponible ahora mismo.</p>}
      {receipt && <>
        <div className="my-2 border-t border-dashed border-[#bdb3a4]" />
        <div className="space-y-0.5">
          {row("Subtotal", receipt.subtotalCents)}
          {row("Envío", receipt.deliveryFeeCents)}
          {receipt.serviceFeeCents > 0 && row("Gastos de gestión", receipt.serviceFeeCents)}
          {receipt.promoDiscountCents > 0 && row("Promoción de bienvenida", receipt.promoDiscountCents, "green")}
          {receipt.creditAppliedCents > 0 && row("Crédito PIKI", receipt.creditAppliedCents, "green")}
        </div>
      </>}
      <div className="my-2 border-t border-dashed border-[#bdb3a4]" />
      {total != null && <div className="flex items-baseline justify-between text-sm font-black"><span>TOTAL</span><span>{euros.format(total / 100)}</span></div>}
      <p className="mt-1 text-center text-[10px] text-[#6c786e]">IVA incluido · {paymentLabel || (cashDue ? "Pago en efectivo al recibir" : "Gracias por tu pedido")}</p>
    </section>
  </div>;
}
