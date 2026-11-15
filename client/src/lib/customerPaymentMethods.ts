import { isCustomerCheckoutMethodEnabled, type CustomerCheckoutMethod } from "./checkoutSafety";

export type CanonicalCustomerPaymentMethod = "stripe" | "bizum" | "cash";
export type CustomerPaymentCapabilities = {
  paymentMethods?: readonly string[] | null;
  allowedPaymentMethods?: readonly string[] | null;
  bizumOnly?: boolean | null;
  fulfillmentModel?: string | null;
  fulfillmentMode?: string | null;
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
export function customerCheckoutMethods(restaurant: CustomerPaymentCapabilities | null | undefined): CanonicalCustomerPaymentMethod[] {
  // Array#filter passes (value, index, array); do not let index 1 opt into cash.
  return customerAllowedPaymentMethods(restaurant).filter(method => isCustomerCheckoutMethodEnabled(method));
}
export function selectCustomerPaymentMethod(restaurant: CustomerPaymentCapabilities | null | undefined, selected: CustomerCheckoutMethod): CanonicalCustomerPaymentMethod | null {
  const methods = customerCheckoutMethods(restaurant);
  return methods.includes(selected as CanonicalCustomerPaymentMethod) ? selected as CanonicalCustomerPaymentMethod : methods[0] ?? null;
}
