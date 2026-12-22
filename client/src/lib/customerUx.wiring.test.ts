import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const home = readFileSync(new URL("../pages/Home.tsx", import.meta.url), "utf8");
const account = readFileSync(new URL("../components/AccountHub.tsx", import.meta.url), "utf8");

describe("barreras UX del cliente web (wiring, no E2E)", () => {
  it("no convierte un fallo de restauración de sesión en una compra invitada", () => {
    expect(home).toContain("const checkoutScope = authLoading || authError ? null");
    expect(home).toContain("Reintentar sesión");
    expect(home).toContain("void refreshAuth()");
    expect(home).toContain("const checkoutRecoveryPending = !checkoutScope");
  });
  it("GPS es solo una acción explícita, nunca un prompt en la entrada", () => {
    expect(home).not.toContain("browseLocationPrompted");
    expect(home).toContain("onClick={() => void detectLocationForBrowsing()}");
    expect(home).toContain("geolocationErrorMessage(error)");
  });
  it("usa coordenadas exactas para cobertura y ofrece reintento sin afirmar cobertura", () => {
    expect(home).toContain('queryKey: ["delivery-coverage", coveragePoint?.latitude ?? null, coveragePoint?.longitude ?? null]');
    expect(home).toContain('state === "error" && onRetry');
    expect(home).toContain("onRetry={() => void coverageQuery.refetch()}");
    expect(home).toContain('coverage !== "covered" || addressOpen');
  });
  it("pedido y propina usan la misma confianza Stripe antes de navegar", () => {
    expect(home).toContain("checkoutResponseAction(submittedPaymentMethod, checkoutUrl");
    expect(home).toContain("if (!isTrustedStripeCheckoutUrl(checkoutUrl))");
    const tip = home.slice(home.indexOf("const tipCheckoutMutation"), home.indexOf("const savedDeliveryAddress"));
    expect(tip.indexOf("if (!isTrustedStripeCheckoutUrl(checkoutUrl))")).toBeLessThan(tip.indexOf("window.location.assign(checkoutUrl)"));
    expect(home).toContain('window.open(checkoutUrl, "_blank", "noopener,noreferrer")');
    expect(home).toContain("preserveCustomerCheckoutAttempt(attempt)");
  });
  it("el desglose real está tanto en la cesta como en el paso final", () => {
    expect(home.match(/<CheckoutBreakdown/g)).toHaveLength(2);
    expect(home).toContain('cartCount === 1 ? "producto" : "productos"');
  });
  it("acceso tiene etiqueta y autofill, y no presenta ausencia de tarjetas tras un error", () => {
    expect(account).toContain('htmlFor="customer-login-email"');
    expect(account).toContain('autoComplete="email"');
    expect(account).toContain('aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}');
    expect(account).toContain("Reintentar tarjetas");
    expect(account).toContain("disabled={busy || loading || Boolean(loadError) || Boolean(setup)}");
    expect(account).not.toContain("No hay promociones adicionales activas para esta cuenta.");
  });
});
