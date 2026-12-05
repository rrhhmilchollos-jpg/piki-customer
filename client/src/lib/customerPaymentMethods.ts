import { isCustomerCheckoutMethodEnabled, type CustomerCheckoutMethod } from "./checkoutSafety";

export type CanonicalCustomerPaymentMethod = "stripe" | "bizum" | "cash";
export type CustomerPaymentCapabilities = {
  paymentMethods?: readonly string[] | null;
  allowedPaymentMethods?: readonly string[] | null;
  bizumOnly?: boolean | null;
  fulfillmentModel?: string | null;
  fulfillmentMode?: string | null;
  cashCardGuaranteeRequired?: boolean | null;
  cashPaymentsEnabled?: boolean | null;
};
const canonicalMethods: readonly string[] = ["stripe", "bizum", "cash"];

/** Never infer card/Bizum support from a restaurant name or delivery mode. */
export function customerAllowedPaymentMethods(restaurant: CustomerPaymentCapabilities | null | undefined): CanonicalCustomerPaymentMethod[] {
  if (!restaurant) return [];
  if (restaurant.bizumOnly === true) return ["bizum", "cash"];
  const published = restaurant.allowedPaymentMethods ?? restaurant.paymentMethods;
  if (!Array.isArray(published)) return [];
  return Array.from(new Set(published.filter((method): method is CanonicalCustomerPaymentMethod => canonicalMethods.includes(method))));
}
export function customerCheckoutMethods(restaurant: CustomerPaymentCapabilities | null | undefined, cashPaymentsEnabled = false): CanonicalCustomerPaymentMethod[] {
  // Array#filter passes (value, index, array); never let an index opt into cash.
  const cashEnabled = cashPaymentsEnabled === true || restaurant?.cashPaymentsEnabled === true;
  return customerAllowedPaymentMethods(restaurant).filter(method => isCustomerCheckoutMethodEnabled(method, cashEnabled));
}
export function selectCustomerPaymentMethod(restaurant: CustomerPaymentCapabilities | null | undefined, selected: CustomerCheckoutMethod, cashPaymentsEnabled = false): CanonicalCustomerPaymentMethod | null {
  const methods = customerCheckoutMethods(restaurant, cashPaymentsEnabled);
  // Revoked cash requires a new explicit choice, never an automatic card/Bizum fallback.
  if (selected === "cash" && !methods.includes("cash")) return null;
  // Cash is an explicit customer choice, never a replacement for unavailable card/Bizum.
  return methods.includes(selected as CanonicalCustomerPaymentMethod)
    ? selected as CanonicalCustomerPaymentMethod
    : methods.find(method => method !== "cash") ?? null;
}

/** Missing or malformed policy still requires a card; the global flag cannot waive it. */
export function customerCashWithoutCardAvailable(restaurant: CustomerPaymentCapabilities | null | undefined, cashPaymentsEnabled = false, guest = false): boolean {
  return (cashPaymentsEnabled === true || restaurant?.cashPaymentsEnabled === true)
    && (restaurant?.cashCardGuaranteeRequired === false || (guest && cashPaymentsEnabled === true))
    && customerAllowedPaymentMethods(restaurant).includes("cash");
}
