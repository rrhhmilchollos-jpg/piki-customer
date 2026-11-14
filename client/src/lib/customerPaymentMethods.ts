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
  return customerAllowedPaymentMethods(restaurant).filter(isCustomerCheckoutMethodEnabled);
}
export function selectCustomerPaymentMethod(restaurant: CustomerPaymentCapabilities | null | undefined, selected: CustomerCheckoutMethod): CanonicalCustomerPaymentMethod | null {
  const methods = customerCheckoutMethods(restaurant);
  return methods.includes(selected as CanonicalCustomerPaymentMethod) ? selected as CanonicalCustomerPaymentMethod : methods[0] ?? null;
}
