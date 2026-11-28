export type CustomerCheckoutMethod = "cash" | "stripe" | "bizum" | "bizum_manual";

/** Legacy COD remains closed until a real card authorization flow is integrated. */
export const COD_UNAVAILABLE_MESSAGE =
  "El pago en efectivo está temporalmente deshabilitado para este comercio: requiere una garantía con tarjeta y verificación bancaria que aún no están integradas de forma segura. Elige otro método de pago para continuar.";

export function isCustomerCheckoutMethodEnabled(method: CustomerCheckoutMethod, cashPaymentsEnabled = false): boolean {
  return method !== "cash" || cashPaymentsEnabled;
}

export function runCustomerCheckoutAction(
  quoteReady: boolean,
  refreshQuote: () => void,
  submitOrder: () => void,
): "refresh_quote" | "submit_order" {
  if (!quoteReady) {
    refreshQuote();
    return "refresh_quote";
  }
  submitOrder();
  return "submit_order";
}

export type CanonicalCustomerOrderPayment = {
  id?: unknown;
  orderId?: unknown;
  paymentMethod?: unknown;
  paymentState?: unknown;
  cashWithoutCardApproved?: unknown;
};

export function hasPersistedCustomerOrderId(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && value === value.trim();
}

/** Server-owned persisted approval, never a restaurant name, local amount or URL flag. */
export function hasApprovedCashWithoutCard(order: CanonicalCustomerOrderPayment | null | undefined): boolean {
  return Boolean(order && hasPersistedCustomerOrderId(order.orderId ?? order.id)
    && order.paymentMethod === "cash"
    && order.paymentState === "pending_cash_collection"
    && order.cashWithoutCardApproved === true);
}

/** A missing online URL must never be interpreted as a paid or cash order. */
export function checkoutResponseAction(
  method: CustomerCheckoutMethod,
  checkoutUrl: string | null | undefined,
  paymentState?: string,
  cashPaymentsEnabled = false,
  canonicalOrder?: CanonicalCustomerOrderPayment,
): "blocked" | "cash_request" | "manual_request" | "open_payment" | "missing_payment_url" {
  if (!isCustomerCheckoutMethodEnabled(method, cashPaymentsEnabled)) return "blocked";
  if (method === "cash") {
    return !checkoutUrl && hasApprovedCashWithoutCard(canonicalOrder) ? "cash_request" : "blocked";
  }
  if (method === "bizum_manual") return "manual_request";
  if (method === "bizum" && paymentState === "pending_bizum_confirmation" && !checkoutUrl) return "manual_request";
  return checkoutUrl ? "open_payment" : "missing_payment_url";
}

export function hasVerifiedPayment(paymentState: unknown): boolean {
  return paymentState === "paid" || paymentState === "authorized";
}

/** Only pass an owner-scoped server response here, never URL parameters. */
export function checkoutPaymentMessage(paymentState: unknown): { title: string; description: string } {
  if (paymentState === "paid") {
    return { title: "Pago confirmado", description: "Tu pedido figura como pagado. Consulta el seguimiento para conocer el estado del reparto." };
  }
  if (paymentState === "authorized") {
    return { title: "Autorización confirmada", description: "Hemos registrado una autorización de tarjeta; no equivale necesariamente a un cargo definitivo ni a una oferta Rider." };
  }
  if (paymentState === "failed" || paymentState === "cancelled") {
    return { title: "Pago no confirmado", description: "El pago falló o se canceló. No repitas el pedido sin revisar antes el anterior." };
  }
  if (paymentState === "refunded") {
    return { title: "Pago reembolsado", description: "Hemos registrado un reembolso. Consulta el estado de tu pedido antes de volver a comprar." };
  }
  return {
    title: "Pago pendiente de verificación",
    description: "Volver de Stripe no confirma el pago. Este pedido todavía no tiene un pago corroborado en esta pantalla; si todavía no nos llega el estado del pago, no podemos verificarlo aquí. Consulta Mis pedidos o soporte antes de repetir la compra.",
  };
}
