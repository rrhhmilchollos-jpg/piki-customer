export type CustomerPaymentPolicy = {
  methods: { method: "stripe" | "bizum" | "cash"; available: boolean; reason: string | null; provider: "stripe" | "cash"; requiresPrepayment: boolean }[];
  availablePaymentMethods: string[];
  allowedPaymentMethods: string[];
  paymentMethods: string[];
  cash: { enabled: boolean; minOrderCents: number; maxOrderCents: number; cardGuaranteeRequired: boolean };
  bizum: { available: boolean; reason: string | null; minOrderCents: number; maxOrderCents: number; requiresMerchantActivation: boolean };
  totalCents: number | null;
};
export const CUSTOMER_CASH_ORDER_MAX_CENTS = 4_990;
export function isCustomerCashTotalWithinCap(totalCents: number): boolean {
  return Number.isSafeInteger(totalCents) && totalCents >= 0 && totalCents <= CUSTOMER_CASH_ORDER_MAX_CENTS;
}
const euros = (cents: number) => new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(cents / 100);
export function paymentAvailabilityMessage(reason: string | null | undefined, policy?: CustomerPaymentPolicy | null): string {
  switch (reason) {
    case "CASH_ORDER_TOTAL_EXCEEDS_LIMIT": return `El total supera el límite de efectivo de este comercio${policy ? ` (${euros(policy.cash.maxOrderCents)})` : ""}. Elige otro método disponible.`;
    case "CASH_ORDER_TOTAL_BELOW_MINIMUM": return `El efectivo requiere el mínimo de este comercio${policy ? ` (${euros(policy.cash.minOrderCents)})` : ""}.`;
    case "CASH_PAYMENT_NOT_ENABLED_FOR_PARTNER": return "El contrareembolso no está habilitado en este comercio.";
    case "BIZUM_NOT_ACTIVATED": case "BIZUM_ACTIVATION_PENDING": case "BIZUM_NOT_ENABLED": return "Bizum todavía no está habilitado en la cuenta de cobro de PIKI. Elige otro método disponible.";
    case "BIZUM_CAPABILITY_UNVERIFIED": return "No se ha podido verificar la disponibilidad de Bizum. Actualiza los métodos o elige otro disponible.";
    case "BIZUM_AMOUNT_OUT_OF_RANGE": return "Bizum admite importes entre 0,50 € y 5.000 €. Elige otro método disponible.";
    case "BIZUM_REQUIRES_EUR": case "BIZUM_REQUIRES_ES_CUSTOMER": return "Este pago Bizum requiere euros y un cliente de España con Bizum activado en su banco.";
    case "STRIPE_UNAVAILABLE": return "El pago online no está disponible temporalmente. No se ha iniciado ningún cobro.";
    case "PAYMENT_METHOD_NOT_ALLOWED": return "Este comercio no admite este método de pago.";
    case "QUOTE_REQUIRED": return "Confirma tu dirección y actualiza el importe para comprobar este método.";
    default: return "No se ha podido confirmar este método de pago. Actualiza los métodos antes de continuar.";
  }
}
export function effectivePaymentAvailability(policy: CustomerPaymentPolicy | null | undefined, method: string): boolean {
  return policy?.methods?.some(item => item.method === method && item.available === true) === true;
}
/** Selection may trigger a quote, but is never permission to submit/pay. */
export function canSelectPaymentForQuote(policy: CustomerPaymentPolicy | null | undefined, method: string): boolean {
  return policy?.methods?.some(item => item.method === method && (item.available === true || item.reason === "QUOTE_REQUIRED")) === true;
}
