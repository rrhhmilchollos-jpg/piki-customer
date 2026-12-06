import { describe, expect, it } from "vitest";
import { customerAllowedPaymentMethods, customerCheckoutMethods, selectCustomerPaymentMethod } from "./customerPaymentMethods";
import { basketQuoteInput, emptyBasket } from "./customerBasket";
import { mapPublicCatalogueRestaurant } from "../../../server/publicCatalogAdapter";
import { checkoutResponseAction } from "./checkoutSafety";
import { getQueryKey } from "@trpc/react-query";
import { trpc } from "./trpc";

const king = { id: "synthetic-king", name: "Kings Tacos Xàtiva", menu: [], paymentMethods: ["bizum", "cash"], bizumOnly: true };
describe("canonical restaurant payment capabilities (offline)", () => {
  it("never offers/selects/quotes card for a Bizum/cash restaurant", () => {
    expect(customerAllowedPaymentMethods(king)).toEqual(["bizum", "cash"]);
    expect(customerCheckoutMethods(king)).toEqual(["bizum"]);
    const selected = selectCustomerPaymentMethod(king, "stripe");
    expect(selected).toBe("bizum");
    expect(basketQuoteInput({ restaurant: king, lines: [] }, null, selected).paymentMethod).toBe("bizum");
    expect(basketQuoteInput({ restaurant: king, lines: [] }, null).paymentMethod).toBe("bizum");
  });
  it.each(["partner_managed", "rider_purchase"])("uses published capabilities, not inferred card support for %s", fulfillmentModel => {
    expect(selectCustomerPaymentMethod({ paymentMethods: ["bizum", "cash"], fulfillmentModel }, "stripe")).toBe("bizum");
    expect(customerCheckoutMethods({ paymentMethods: ["stripe"], fulfillmentModel })).toEqual(["stripe"]);
  });
  it("bizumOnly restricts card without fabricating unavailable Bizum or cash", () => {
    expect(customerCheckoutMethods({ paymentMethods: ["stripe"], allowedPaymentMethods: ["stripe"], bizumOnly: true })).toEqual([]);
    expect(customerCheckoutMethods({ paymentMethods: ["bizum", "cash"], allowedPaymentMethods: [], bizumOnly: true }, true)).toEqual([]);
    expect(customerCheckoutMethods({ bizumOnly: true }, true)).toEqual([]);
  });
  it("honors effective API methods and preserves a still-valid selection", () => {
    expect(customerCheckoutMethods({ paymentMethods: ["stripe", "bizum"], allowedPaymentMethods: ["bizum"] })).toEqual(["bizum"]);
    expect(selectCustomerPaymentMethod({ paymentMethods: ["stripe", "bizum"] }, "bizum")).toBe("bizum");
    expect(selectCustomerPaymentMethod({ paymentMethods: ["stripe"] }, "bizum")).toBe("stripe");
  });
  it.each([null, {}, { paymentMethods: [] }, { paymentMethods: ["cash"] }, { paymentMethods: ["invalid", "card"] }])("fails closed without a usable capability: %j", restaurant => {
    expect(selectCustomerPaymentMethod(restaurant, "stripe")).toBeNull();
    expect(basketQuoteInput(emptyBasket, null).paymentMethod).toBeUndefined();
  });
  it("retains sanitized API payment fields through the customer adapter", () => {
    const row = mapPublicCatalogueRestaurant({ ...king, fulfillmentModel: "rider_purchase", allowedPaymentMethods: ["bizum", "cash", "untrusted"] });
    expect(row).toMatchObject({ paymentMethods: ["bizum", "cash"], allowedPaymentMethods: ["bizum", "cash"], bizumOnly: true, fulfillmentModel: "rider_purchase" });
    expect(customerCheckoutMethods(row)).toEqual(["bizum"]);
    expect(mapPublicCatalogueRestaurant({ id: "r", name: "R" })).not.toHaveProperty("paymentMethods");
  });
  it("cash stays blocked even if the API lists cash; no guarantee bypass", () => {
    expect(customerCheckoutMethods({ allowedPaymentMethods: ["cash"] })).toEqual([]);
    expect(checkoutResponseAction("cash", null, "authorized")).toBe("blocked");
  });
  it("blocks every URL-less Bizum response because Bizum always uses Stripe Checkout", () => {
    expect(checkoutResponseAction("bizum", null, "pending_bizum_confirmation")).toBe("missing_payment_url");
    for (const state of [undefined, "pending", "paid", "success"]) expect(checkoutResponseAction("bizum", null, state)).toBe("missing_payment_url");
  });
  it("isolates quote cache keys for Stripe/Bizum and basket/restaurant changes", () => {
    const basket = { restaurant: { ...king, paymentMethods: ["stripe", "bizum"], bizumOnly: false }, lines: [] };
    const stripe = basketQuoteInput(basket, null, "stripe");
    const bizum = basketQuoteInput(basket, null, "bizum");
    expect(getQueryKey(trpc.order.quote, stripe, "query")).not.toEqual(getQueryKey(trpc.order.quote, bizum, "query"));
  });
});


describe("canonical cash selection rollout", () => {
  const restaurant = { paymentMethods: ["stripe", "cash"], cashPaymentsEnabled: true, cashCardGuaranteeRequired: false };
  it.each([
    { ...restaurant, cashPaymentsEnabled: false },
    { ...restaurant, paymentMethods: ["stripe", "bizum"] },
    { ...restaurant, allowedPaymentMethods: ["stripe"] },
  ])("revoked cash availability %j requires an explicit new choice", revoked => {
    expect(selectCustomerPaymentMethod(restaurant, "cash", false)).toBe("cash");
    const selected = selectCustomerPaymentMethod(revoked, "cash", false);
    expect(selected).toBeNull();
    expect(basketQuoteInput({ restaurant: { id: "mock", name: "Mock", menu: [], ...revoked }, lines: [] }, null, selected).paymentMethod).toBeUndefined();
    expect(selectCustomerPaymentMethod(revoked, "stripe", false)).toBe("stripe");
  });
  it("preserves cash instead of silently quoting Stripe when global cash is enabled", () => {
    expect(selectCustomerPaymentMethod({ paymentMethods: ["stripe", "cash"] }, "cash", true)).toBe("cash");
    expect(customerCheckoutMethods({ paymentMethods: ["stripe", "cash"] }, true)).toEqual(["stripe", "cash"]);
  });
  it.each([
    { methods: ["cash", "bizum"], selected: "stripe" as const, expected: "bizum" },
    { methods: ["cash", "stripe"], selected: "bizum" as const, expected: "stripe" },
    { methods: ["cash"], selected: "stripe" as const, expected: null },
  ])("never silently replaces an unavailable method with cash: %j", ({ methods, selected, expected }) => {
    const policy = { paymentMethods: methods, cashPaymentsEnabled: true, cashCardGuaranteeRequired: false };
    expect(selectCustomerPaymentMethod(policy, selected, true)).toBe(expected);
    expect(selectCustomerPaymentMethod(policy, "cash", true)).toBe("cash");
  });
  it("uses an explicit canonical restaurant cash capability even before the global request resolves", () => {
    expect(selectCustomerPaymentMethod(restaurant, "cash", false)).toBe("cash");
    expect(basketQuoteInput({ restaurant: { id: "mock", name: "Mock", menu: [], ...restaurant }, lines: [] }, null, selectCustomerPaymentMethod(restaurant, "cash", false)).paymentMethod).toBe("cash");
  });
  it.each([true, undefined, null, "false", 0])("never derives a no-card exception from malformed/required guarantee %j", cashCardGuaranteeRequired => {
    const row = mapPublicCatalogueRestaurant({ id: "mock", name: "Kazoku", ...restaurant, cashCardGuaranteeRequired });
    expect(row?.cashCardGuaranteeRequired).toBe(true);
  });
  it("retains only explicit no-card policy; names and founder status cannot grant it", () => {
    expect(mapPublicCatalogueRestaurant({ id: "mock", name: "Mock", ...restaurant })?.cashCardGuaranteeRequired).toBe(false);
    expect(mapPublicCatalogueRestaurant({ id: "mock", name: "Kazoku Xàtiva", goldenFounder: true })?.cashCardGuaranteeRequired).toBe(true);
  });
});
