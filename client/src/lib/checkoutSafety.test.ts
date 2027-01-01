import { describe, expect, it } from "vitest";
import {
  COD_UNAVAILABLE_MESSAGE,
  cashUnavailableMessage,
  checkoutPaymentMessage,
  checkoutResponseAction,
  hasVerifiedPayment,
  isCustomerCheckoutMethodEnabled,
  isTrustedStripeCheckoutUrl,
} from "./checkoutSafety";

describe("customer COD safety gate", () => {
  it("blocks cash without any restaurant flag or local total bypass", () => {
    expect(isCustomerCheckoutMethodEnabled("cash")).toBe(false);
    expect(isCustomerCheckoutMethodEnabled("cash", true)).toBe(true);
    expect(COD_UNAVAILABLE_MESSAGE).toContain("tarjeta o Bizum");
    expect(cashUnavailableMessage(6_000)).toContain("60,00");
    expect(cashUnavailableMessage(4_750)).toContain("47,50");
    expect(cashUnavailableMessage(null)).toContain("Consulta de nuevo los límites");
  });
  it.each([null, undefined, "", "https://checkout.stripe.invalid/test"])("does not confirm cash even with response URL %s", (url) => {
    expect(checkoutResponseAction("cash", url)).toBe("blocked");
  });
  it.each(["stripe", "bizum"] as const)("preserves the online %s route only with a payment URL", (method) => {
    expect(isCustomerCheckoutMethodEnabled(method)).toBe(true);
    expect(checkoutResponseAction(method, "https://checkout.stripe.com/c/pay/cs_test_example")).toBe("open_payment");
    for (const url of [null, undefined, ""]) {
      expect(checkoutResponseAction(method, url)).toBe("missing_payment_url");
    }
  });
  it("blocks a URL-less Bizum instead of creating a manual request", () => {
    expect(checkoutResponseAction("bizum", null)).toBe("missing_payment_url");
  });
});

describe("trusted Stripe checkout destination", () => {
  it.each(["https://checkout.stripe.com/c/pay/cs_test_example", "https://checkout.stripe.com/c/pay/cs_live_example?locale=es"])('accepts only a real HTTPS Stripe Checkout host: %s', url => {
    expect(isTrustedStripeCheckoutUrl(url)).toBe(true);
    expect(checkoutResponseAction("stripe", url)).toBe("open_payment");
    expect(checkoutResponseAction("bizum", url)).toBe("open_payment");
  });
  it.each([null, undefined, "", "javascript:alert(1)", "http://checkout.stripe.com/c/pay/x", "//checkout.stripe.com/c/pay/x", "/c/pay/x", "https://checkout.stripe.invalid/test", "https://checkout.stripe.com.evil.example/pay", "https://evil.example/?next=https://checkout.stripe.com", "https://user:secret@checkout.stripe.com/pay", "https://checkout.stripe.com:8443/pay", " https://checkout.stripe.com/pay", "https://checkout.stripe.com/pay\n", "https://checkout.stripe.com/pay#fragment", "https://checkout.stripe.com\\@evil.example/pay", "https://check\nout.stripe.com/pay"])("blocks unsafe or ambiguous destination %s", url => {
    expect(isTrustedStripeCheckoutUrl(url)).toBe(false);
    expect(checkoutResponseAction("stripe", url)).toBe("missing_payment_url");
    expect(checkoutResponseAction("bizum", url)).toBe("missing_payment_url");
  });
});

describe("checkout return is not payment evidence", () => {
  it.each([undefined, null, "", "success", "completed", "pending", "pending_payment", "pending_cash_collection", "processing", "requires_capture", { status: "paid" }])("does not confirm unverified state %s", (state) => {
    expect(hasVerifiedPayment(state)).toBe(false);
    expect(checkoutPaymentMessage(state).title).toBe("Pago pendiente de verificación");
  });
  it.each(["requires_action", "requires_confirmation", "pending_bizum_confirmation"])("avisa de la confirmación bancaria pendiente en %s sin darlo por pagado", (state) => {
    expect(hasVerifiedPayment(state)).toBe(false);
    const message = checkoutPaymentMessage(state);
    expect(message.title).toBe("Tu banco espera tu confirmación");
    expect(message.description).toContain("tu banco espera");
    expect(message.description).toContain("app de tu banco");
    expect(message.description).toContain("no repitas el pedido");
    expect(message.title).not.toBe("Pago confirmado");
  });
  it("el aviso pendiente genérico menciona la verificación bancaria sin confirmar el pago", () => {
    const message = checkoutPaymentMessage("pending");
    expect(message.description).toContain("todavía no está confirmado");
    expect(message.description).toContain("Si tu banco te pide verificar");
    expect(message.description).toContain("No repitas el pedido");
  });
  it("uses the actual paid response rather than a query parameter", () => {
    expect(hasVerifiedPayment("paid")).toBe(true);
    expect(checkoutPaymentMessage("paid").title).toBe("Pago confirmado");
  });
  it("distinguishes authorization from money received or Rider dispatch", () => {
    expect(hasVerifiedPayment("authorized")).toBe(true);
    const message = checkoutPaymentMessage("authorized");
    expect(message.title).toBe("Autorización confirmada");
    expect(message.description).toContain("no equivale necesariamente a un cargo definitivo");
    expect(message.description).toContain("oferta Rider");
  });
  it.each(["failed", "cancelled", "refunded"])("does not mark %s as a valid payment", (state) => {
    expect(hasVerifiedPayment(state)).toBe(false);
    expect(checkoutPaymentMessage(state).title).not.toBe("Pago confirmado");
  });
});
