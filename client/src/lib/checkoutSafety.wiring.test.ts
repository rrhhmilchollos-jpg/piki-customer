import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// No React mount, server imports, .env, HTTP requests or database are needed.
const home = readFileSync(new URL("../pages/Home.tsx", import.meta.url), "utf8");
const cod = readFileSync(new URL("../components/CodCardGuarantee.tsx", import.meta.url), "utf8");
const breakdown = readFileSync(new URL("../components/CheckoutBreakdown.tsx", import.meta.url), "utf8");

describe("customer checkout safety wiring (static regression)", () => {
  it("checks the cash gate before invoking the checkout mutation", () => {
    const submit = home.slice(home.indexOf("const submitOrder = () =>"), home.indexOf("  return (", home.indexOf("const submitOrder = () =>")));
    expect(submit.indexOf("if (!isCustomerCheckoutMethodEnabled(paymentMethod, cashWithoutCardAvailable))")).toBeGreaterThan(-1);
    expect(submit.indexOf("if (!isCustomerCheckoutMethodEnabled(paymentMethod, cashWithoutCardAvailable))")).toBeLessThan(submit.indexOf("checkoutMutation.mutate("));
    expect(home).toContain('Banknote, canSelectPaymentForQuote(paymentPolicy, "cash")');
    expect(submit.indexOf("if (!paymentMethodReady)")).toBeLessThan(submit.indexOf("checkoutMutation.mutate("));
    expect(home).toContain("runCustomerCheckoutAction(quoteReady, () => { void refreshQuoteBeforeCheckout(); }, submitOrder)");
  });
  it("does not celebrate or claim receipt of payment on a success URL", () => {
    const start = home.indexOf('if (params.get("checkout") === "success"');
    const end = home.indexOf('if (params.get("checkout") === "cancelled"', start);
    const effect = home.slice(start, end);
    expect(effect).toContain("checkoutPaymentMessage(undefined)");
    expect(effect).not.toContain("toast.success");
    expect(home).not.toContain('"Pago recibido"');
    expect(home).not.toContain("PikiCheckoutCelebration");
    expect(home).toContain("liveTracking?.id === checkoutReturnOrderId ? liveTracking.paymentState : undefined");
  });
  it("does not clear the basket or confirm a missing online payment URL", () => {
    const branch = home.slice(home.indexOf('if (action === "blocked"'), home.indexOf("setCheckoutOpen(false);", home.indexOf('if (action === "blocked"')));
    expect(branch).toContain('action === "missing_payment_url"');
    expect(branch).toContain("return;");
    expect(branch).not.toContain("setCart([])");
    expect(home).toContain('paymentMethod: submittedPaymentMethod, paymentPreference: submittedPaymentMethod === "stripe" ? "card"');
    expect(home).not.toContain('paymentMethod: paymentMethod === "bizum" ? "stripe"');
    expect(home).toContain('window.open(checkoutUrl, "_blank", "noopener,noreferrer")');
    expect(home).toContain("window.location.assign(checkoutUrl)");
  });
  it("legacy COD notice never creates an intent or claims authorization", () => {
    expect(cod).toContain("cashUnavailableMessage(props.maxOrderCents)");
    expect(cod).not.toContain("fetch(");
    expect(cod).not.toContain("loadStripe");
    expect(cod).not.toContain("confirmCardPayment");
    expect(cod).not.toContain("onAuthorized?.(");
  });
  it("requires a central quote and never applies uncorroborated credits", () => {
    expect(home).toContain("useCustomerOrderQuote(quoteInput, basketValid)");
    expect(home).toContain("expectation: submittedQuote.expectation");
    expect(home).toContain("ready={quoteReady}");
    expect(home).toContain("disabled={!basketValid || quoteQuery.isFetching}");
    expect(home).not.toContain("* 1.23");
    expect(breakdown).not.toContain("fetch(");
    expect(breakdown).not.toContain("creditsCents");
  });
  it("requires a verified address before quoting and keeps the final payment step available", () => {
    expect(home).toContain(">Actualizar importe</button>");
    expect(home).toContain('toast("Actualizando el importe"');
    expect(home).toContain("await quoteQuery.refetch()");
    expect(home).toContain("Pedir ahora");
    expect(home).toContain("setCheckoutOpen(true)");
    expect(home).toContain("Añadir dirección para continuar");
    expect(home).toContain("const checkoutNeedsAddress = !deliveryLocation || !address || coverage !== \"covered\"");
    expect(home).toContain("setCheckoutOpen(false);\n      openAddressDialog();");
    expect(home).not.toContain("Importe en preparación");
  });
  it("continues to checkout only after the refreshed quote is current and ready", () => {
    const refresh = home.slice(home.indexOf("const refreshQuoteBeforeCheckout = async"), home.indexOf("const submitOrder = () =>"));
    expect(refresh).toContain("const refreshed = await quoteQuery.refetch()");
    expect(refresh).toContain("current.quoteInput === requestedInput && quoteQuery.isCurrent()");
    expect(refresh).toContain("quoteReadyForCheckout({");
    expect(refresh.indexOf("if (!ready)")).toBeLessThan(refresh.indexOf("setCheckoutOpen(true)"));
    expect(refresh).toContain("No se ha iniciado ningún pago.");
    expect(home).toContain("runCustomerCheckoutAction(quoteReady, () => { void refreshQuoteBeforeCheckout(); }, submitOrder)");
  });
  it("refreshes once on a strict QUOTE_CHANGED response without opening an old payment", () => {
    expect(home).toContain("QUOTE_CHANGED|cotización ha cambiado|cotización.*tarifa");
    expect(home).toContain("El importe vigente se ha vuelto a cargar");
    expect(home).toContain("if (basketValid && !quoteQuery.isFetching) void quoteQuery.refetch()");
  });
});
