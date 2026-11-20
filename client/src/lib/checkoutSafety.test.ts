import { describe, expect, it } from "vitest";
import {
  COD_UNAVAILABLE_MESSAGE,
  checkoutPaymentMessage,
  checkoutResponseAction,
  hasVerifiedPayment,
  isCustomerCheckoutMethodEnabled,
} from "./checkoutSafety";

describe("customer COD safety gate", () => {
  it("blocks cash without any restaurant flag or local total bypass", () => {
    expect(isCustomerCheckoutMethodEnabled("cash")).toBe(false);
    expect(isCustomerCheckoutMethodEnabled("cash", true)).toBe(true);
    expect(COD_UNAVAILABLE_MESSAGE).toContain("temporalmente");
    expect(COD_UNAVAILABLE_MESSAGE).not.toContain("15");
  });
  it.each([null, undefined, "", "https://checkout.stripe.invalid/test"])("does not confirm cash even with response URL %s", (url) => {
    expect(checkoutResponseAction("cash", url)).toBe("blocked");
  });
  it("opens only the server-provided hosted Checkout URL for enabled cash", () => {
    expect(checkoutResponseAction("cash", null, "pending", true)).toBe("missing_payment_url");
    expect(checkoutResponseAction("cash", "https://checkout.stripe.invalid/test", "pending", true)).toBe("open_payment");
  });
  it.each(["stripe", "bizum"] as const)("preserves the online %s route only with a payment URL", (method) => {
    expect(isCustomerCheckoutMethodEnabled(method)).toBe(true);
    expect(checkoutResponseAction(method, "https://checkout.stripe.invalid/test")).toBe("open_payment");
    for (const url of [null, undefined, ""]) {
      expect(checkoutResponseAction(method, url)).toBe("missing_payment_url");
    }
  });
  it("keeps manual Bizum a pending request, not a cash or paid confirmation", () => {
    expect(checkoutResponseAction("bizum_manual", null)).toBe("manual_request");
  });
});

describe("checkout return is not payment evidence", () => {
  it.each([undefined, null, "", "success", "completed", "pending", "pending_payment", "pending_cash_collection", "requires_action", "processing", "requires_capture", { status: "paid" }])("does not confirm unverified state %s", (state) => {
    expect(hasVerifiedPayment(state)).toBe(false);
    expect(checkoutPaymentMessage(state).title).toBe("Pago pendiente de verificación");
  });
  it("uses the actual paid response rather than a query parameter", () => {
    expect(hasVerifiedPayment("paid")).toBe(true);
    expect(checkoutPaymentMessage("paid").title).toBe("Pago confirmado por el servidor");
  });
  it("distinguishes authorization from money received or Rider dispatch", () => {
    expect(hasVerifiedPayment("authorized")).toBe(true);
    const message = checkoutPaymentMessage("authorized");
    expect(message.title).toBe("Autorización confirmada por el servidor");
    expect(message.description).toContain("no equivale necesariamente a un cargo definitivo");
    expect(message.description).toContain("oferta Rider");
  });
  it.each(["failed", "cancelled", "refunded"])("does not mark %s as a valid payment", (state) => {
    expect(hasVerifiedPayment(state)).toBe(false);
    expect(checkoutPaymentMessage(state).title).not.toBe("Pago confirmado por el servidor");
  });
  it("explains an expired Checkout without claiming payment", () => {
    expect(checkoutPaymentMessage("expired").title).toBe("Pago caducado");
    expect(hasVerifiedPayment("expired")).toBe(false);
  });
});
