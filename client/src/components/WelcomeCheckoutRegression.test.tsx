import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import WelcomeConditions from "@/pages/WelcomeConditions";
import { CheckoutRecipientFields, GuestCheckoutNotice } from "./CheckoutRecipientFields";
import { checkoutEmail } from "@/lib/checkoutEmail";
import { WELCOME_PROMOTION_HELP } from "@shared/publicWelcomePromotion";
import { readFileSync } from "node:fs";

const noop = () => {};
describe("welcome and guest checkout regression (offline)", () => {
  it.each(["", "  ", "a@", "a@example", "a@example..es", "a b@example.es", "a@example.es\nBcc:x", "<a>@example.es"])("rejects invalid mandatory email %j", value => {
    expect(checkoutEmail(value)).toBeNull();
  });
  it("normalizes valid email without modifying customer identity", () => {
    expect(checkoutEmail("  Cliente+PIKI@Example.es  ")).toBe("cliente+piki@example.es");
  });
  it("renders required email and an accessible explanation for guests", () => {
    const html = renderToStaticMarkup(<CheckoutRecipientFields name="" phone="" email="bad-email" onName={noop} onPhone={noop} onEmail={noop} />);
    expect(html).toContain('type="email"');
    expect(html).toContain('name="customerEmail"');
    expect(html).toContain('required=""');
    expect(html).toContain('aria-describedby="checkout-email-help"');
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain("Escribe un correo válido");
    const validHtml = renderToStaticMarkup(<CheckoutRecipientFields name="" phone="" email="" onName={noop} onPhone={noop} onEmail={noop} />);
    expect(validHtml).toContain("No se creará una cuenta");
  });
  it("keeps the conditions route available without welcome copy in the guest card", () => {
    const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
    const home = readFileSync(new URL('../pages/Home.tsx', import.meta.url), 'utf8');
    expect(app).toContain('path="/condiciones-bienvenida" component={WelcomeConditions}');
    expect(home).not.toContain('className="home-promo-strip"');
    const notice = renderToStaticMarkup(<GuestCheckoutNotice />);
    expect(notice).not.toContain('href="/condiciones-bienvenida"');
    expect(notice).not.toContain("BIENVENIDA");
  });
  it("renders retired BIENVENIDA instead of promising old benefits or a new free-shipping campaign", () => {
    const html = renderToStaticMarkup(<WelcomeConditions />);
    expect(html).toContain("BIENVENIDA ya no está disponible");
    expect(html).toContain(WELCOME_PROMOTION_HELP);
    expect(html).not.toMatch(/5 € de descuento|mínimo de 8 €|envío gratis|primer pedido elegible/);
    expect(html).toContain("comprar como invitado");
    expect(html).toContain('href="/#restaurantes"');
    expect(html).toContain('href="tel:+34634038662"');
  });
  it("keeps current checkout quote and app basket while restoring modern React hero", () => {
    const home = readFileSync(new URL('../pages/Home.tsx', import.meta.url), 'utf8');
    expect(home).toContain('className="home-hero home-section ');
    expect(home).not.toContain('CUSTOMER_HOME_PROMOTION');
    expect(home).toContain('CUSTOMER_HOME_TITLE');
    expect(home).not.toContain('<RaffleBanner />');
    expect(home).toContain('customerEmail: cleanCustomerEmail');
    expect(home).toContain('expectation: submittedQuote.expectation');
    expect(home).toContain('data-piki-sensitive-activity');
  });
});
