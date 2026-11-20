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
  it("bizumOnly overrides stale contradictory capabilities", () => {
    expect(customerCheckoutMethods({ paymentMethods: ["stripe"], allowedPaymentMethods: ["stripe"], bizumOnly: true })).toEqual(["bizum"]);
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
    expect(checkoutResponseAction("cash", "https://checkout.stripe.invalid/test", "pending", true)).toBe("open_payment");
  });
  it("requires server pending_bizum_confirmation before a URL-less Bizum request", () => {
    expect(checkoutResponseAction("bizum", null, "pending_bizum_confirmation")).toBe("manual_request");
    for (const state of [undefined, "pending", "paid", "success"]) expect(checkoutResponseAction("bizum", null, state)).toBe("missing_payment_url");
  });
  it("isolates quote cache keys for Stripe/Bizum and basket/restaurant changes", () => {
    const basket = { restaurant: { ...king, paymentMethods: ["stripe", "bizum"], bizumOnly: false }, lines: [] };
    const stripe = basketQuoteInput(basket, null, "stripe");
    const bizum = basketQuoteInput(basket, null, "bizum");
    expect(getQueryKey(trpc.order.quote, stripe, "query")).not.toEqual(getQueryKey(trpc.order.quote, bizum, "query"));
  });
});
