import { checkoutPaymentMessage, hasApprovedCashWithoutCard, hasPersistedCustomerOrderId, hasVerifiedPayment, type CanonicalCustomerOrderPayment, type CustomerCheckoutMethod } from "./checkoutSafety";

export type TrackingStage = "unverified" | "confirmed" | "preparing" | "ready" | "assigned" | "picked_up" | "onway" | "delivered" | "cancelled";
export type CustomerOrderPayment = {
  paymentMethod?: CustomerCheckoutMethod;
  paymentState?: string;
  cashWithoutCardApproved?: boolean;
};

/** Read only explicit canonical fields; absent payment data stays unknown. */
export function customerOrderPayment(value: unknown): CustomerOrderPayment {
  if (!value || typeof value !== "object") return {};
  const order = value as CanonicalCustomerOrderPayment;
  const paymentMethod = typeof order.paymentMethod === "string" && ["stripe", "bizum", "bizum_manual", "cash"].includes(order.paymentMethod)
    ? order.paymentMethod as CustomerCheckoutMethod : undefined;
  return {
    ...(paymentMethod ? { paymentMethod } : {}),
    ...(typeof order.paymentState === "string" ? { paymentState: order.paymentState } : {}),
    ...(typeof order.cashWithoutCardApproved === "boolean" ? { cashWithoutCardApproved: order.cashWithoutCardApproved } : {}),
  };
}

export function customerOrderCanTrackFulfillment(order: CanonicalCustomerOrderPayment | null | undefined): boolean {
  return Boolean(order && hasPersistedCustomerOrderId(order.id ?? order.orderId)
    && (hasVerifiedPayment(order.paymentState) || hasApprovedCashWithoutCard(order)));
}

export function customerOrderTrackingStage(status: unknown, order: CanonicalCustomerOrderPayment | null | undefined, assignmentState?: unknown): TrackingStage {
  if (!customerOrderCanTrackFulfillment(order)) return "unverified";
  const currentStatus = String(status);
  if (currentStatus === "delivered") return "delivered";
  if (currentStatus === "cancelled") return "cancelled";
  if (currentStatus === "picked_up") return "picked_up";
  if (["delivering", "on_the_way"].includes(currentStatus)) return "onway";
  if (currentStatus === "assigned" || assignmentState === "assigned") return "assigned";
  if (["ready", "ready_for_pickup"].includes(currentStatus)) return "ready";
  if (currentStatus === "preparing") return "preparing";
  return "confirmed";
}

export function customerOrderTrackingMessage(order: CanonicalCustomerOrderPayment | null | undefined): { title: string; description: string } {
  if (hasApprovedCashWithoutCard(order)) {
    return { title: "Pedido registrado · efectivo al recibir", description: "Hemos aceptado este pedido en efectivo sin garantía con tarjeta. El cobro está pendiente de la entrega; no se ha pagado todavía. La asignación de Rider se confirma por separado." };
  }
  if (order?.paymentMethod === "cash" && !hasVerifiedPayment(order.paymentState)) {
    return { title: "Garantía pendiente de verificación", description: "No hemos podido comprobar una garantía con tarjeta para este pedido. El cobro tampoco está confirmado. Consulta soporte antes de repetirlo." };
  }
  if ((order?.paymentMethod === "bizum" || order?.paymentMethod === "bizum_manual") && order.paymentState === "pending_bizum_confirmation") {
    return { title: "Solicitud pendiente de pago", description: "Hemos registrado tu Bizum pendiente de confirmación. Esta pantalla no confirma el pago ni el envío." };
  }
  return checkoutPaymentMessage(order?.paymentState);
}
