export type CustomerCheckoutMethod = "cash" | "stripe" | "bizum";

/** Never navigate to an arbitrary backend string, even after an order was created. */
export function isTrustedStripeCheckoutUrl(value: unknown): value is string {
  if (typeof value !== "string" || !value || value !== value.trim() || /[\u0000-\u0020\u007f\\]/.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "checkout.stripe.com" && !url.port
      && !url.username && !url.password && !url.hash;
  } catch { return false; }
}

/** The server still validates enablement, amount, state and cash collection. */
export function cashUnavailableMessage(maxOrderCents?: number | null): string {
  if (typeof maxOrderCents !== "number" || !Number.isSafeInteger(maxOrderCents) || maxOrderCents < 0) {
    return "El contrareembolso no está disponible en este momento. Consulta de nuevo los límites o elige tarjeta o Bizum si aparecen disponibles.";
  }
  const limit = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(maxOrderCents / 100);
  return `El contrareembolso no está disponible para este pedido. El límite vigente de efectivo es ${limit} por pedido. Elige tarjeta o Bizum si aparecen disponibles.`;
}

/** Neutral fallback for legacy consumers without a loaded server policy. */
export const COD_UNAVAILABLE_MESSAGE = cashUnavailableMessage();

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
  status?: unknown;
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
): "blocked" | "cash_request" | "open_payment" | "missing_payment_url" {
  if (!isCustomerCheckoutMethodEnabled(method, cashPaymentsEnabled)) return "blocked";
  if (method === "cash") {
    return !checkoutUrl && hasApprovedCashWithoutCard(canonicalOrder) ? "cash_request" : "blocked";
  }
  return isTrustedStripeCheckoutUrl(checkoutUrl) ? "open_payment" : "missing_payment_url";
}

export function hasVerifiedPayment(paymentState: unknown): boolean {
  return paymentState === "paid" || paymentState === "authorized";
}

/** Fallo/cancelación de pago o pedido; nunca borrar una autorización o pago desconocido. */
export function isTerminalCustomerCheckout(order: CanonicalCustomerOrderPayment | null | undefined): boolean {
  if (!order || !hasPersistedCustomerOrderId(order.orderId ?? order.id)) return false;
  if (order.paymentState === "paid" || order.paymentState === "failed" || order.paymentState === "cancelled") return true;
  return ["failed", "cancelled", "canceled"].includes(String(order.status))
    && order.paymentState !== "authorized" && order.paymentState !== "refunded";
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
  if (paymentState === "requires_action" || paymentState === "requires_confirmation" || paymentState === "pending_bizum_confirmation") {
    return {
      title: "Tu banco espera tu confirmación",
      description: "El pago todavía no está confirmado: tu banco espera que completes la verificación (por ejemplo, confirmar en la app de tu banco o con el código que te haya enviado). Completa esa confirmación para terminar el pago. Si la pantalla de tu banco se cerró o no te llega el código, no repitas el pedido sin revisarlo antes: consulta Mis pedidos o contacta con soporte y te ayudamos.",
    };
  }
  return {
    title: "Pago pendiente de verificación",
    description: "El pago todavía no está confirmado. Si tu banco te pide verificar la operación (app del banco o código por SMS), complétala para terminar el pago: volver a esta pantalla no lo confirma por sí solo. Si no ves la pantalla de tu banco, puede que la verificación haya quedado a medias. No repitas el pedido sin revisar antes Mis pedidos o contactar con soporte; te ayudamos a comprobarlo.",
  };
}
