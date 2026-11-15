import { Check } from "lucide-react";

const STEPS = ["Abonado", "Partner", "Listo", "Rider", "En camino", "Recibido"] as const;
export type CustomerOrderTimelineStatus = {
  status?: string | null;
  paymentState?: string | null;
  paymentMethod?: string | null;
};

function completedSteps({ status, paymentState }: CustomerOrderTimelineStatus) {
  const orderStatus = status || "placed";
  const rank = orderStatus === "delivered" ? 5
    : ["delivering", "on_the_way", "picked_up"].includes(orderStatus) ? 4
    : ["assigned"].includes(orderStatus) ? 3
    : ["ready", "ready_for_pickup"].includes(orderStatus) ? 2
    : ["accepted", "preparing"].includes(orderStatus) ? 1
    : 0;
  return [paymentState === "paid", rank >= 1, rank >= 2, rank >= 3, rank >= 4, rank >= 5];
}

export function CustomerOrderTimeline({ order }: { order: CustomerOrderTimelineStatus }) {
  const completed = completedSteps(order);
  const paymentPending = !completed[0];
  return <section aria-label="Seguimiento del pedido" className="mt-5 rounded-2xl border border-[#e2eadf] bg-white p-4">
    <h3 className="text-sm font-extrabold">Seguimiento del pedido</h3>
    {order.status === "cancelled" && <p role="status" className="mt-2 rounded-xl bg-[#fff0e9] p-3 text-xs font-bold text-[#9c422d]">Pedido cancelado</p>}
    <ol className="mt-4 grid grid-cols-3 gap-x-2 gap-y-4 sm:grid-cols-6">
      {STEPS.map((label, index) => {
        const done = completed[index];
        const pendingPayment = index === 0 && paymentPending;
        const labelText = pendingPayment ? order.paymentMethod === "cash" ? "Efectivo pendiente" : "Pago pendiente" : label;
        return <li key={label} aria-current={done ? "step" : undefined} className="flex min-w-0 flex-col items-center gap-1.5 text-center">
          <span className={`grid h-8 w-8 place-items-center rounded-full text-xs font-black ${done ? "bg-[#16856f] text-white" : pendingPayment ? "bg-[#fff4be] text-[#755800]" : "bg-[#edf1ec] text-[#7a877c]"}`}>{done ? <Check className="h-4 w-4" aria-hidden="true" /> : index + 1}</span>
          <span className={`text-[11px] font-bold leading-tight ${done ? "text-[#16856f]" : pendingPayment ? "text-[#755800]" : "text-[#7a877c]"}`}>{labelText}</span>
        </li>;
      })}
    </ol>
  </section>;
}
