import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import WelcomeConditions from "@/pages/WelcomeConditions";
import { CheckoutRecipientFields, GuestCheckoutNotice } from "./CheckoutRecipientFields";
import { checkoutEmail } from "@/lib/checkoutEmail";
import conditions from "@shared/welcome-conditions.json";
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
  it("has a real conditions route, not a dead home anchor", () => {
    const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
    const home = readFileSync(new URL('../pages/Home.tsx', import.meta.url), 'utf8');
    expect(app).toContain('path="/condiciones-bienvenida" component={WelcomeConditions}');
    expect(home).toContain('href="/condiciones-bienvenida" className="home-promo-strip"');
    expect(renderToStaticMarkup(<GuestCheckoutNotice />)).toContain('href="/condiciones-bienvenida"');
  });
  it("renders the full conditions and distinguishes BIENVENIDA from guest free shipping", () => {
    const html = renderToStaticMarkup(<WelcomeConditions />);
    expect(html).toContain(conditions.heading);
    expect(html).toContain("mínimo de 8 €");
    expect(html).toContain("5 € de descuento");
    expect(html).toContain("BIENVENIDA no está disponible para invitados");
    expect(html).toContain("13 de diciembre de 2026");
    expect(html).toContain("1 de enero de 2027");
    expect(html).toContain("Europe/Madrid");
    expect(html).toContain("exclusiva y no acumulable con BIENVENIDA");
    expect(html).toContain("no se añaden los 5 € de BIENVENIDA ni se consume su uso");
    expect(conditions.sections).toHaveLength(7);
  });
  it("keeps current checkout quote and app basket while restoring modern React hero", () => {
    const home = readFileSync(new URL('../pages/Home.tsx', import.meta.url), 'utf8');
    expect(home).toContain('className="home-hero home-section"');
    expect(home).toContain('CUSTOMER_HOME_PROMOTION');
    expect(home).toContain('customerEmail: cleanCustomerEmail');
    expect(home).toContain('expectation: submittedQuote.expectation');
    expect(home).toContain('data-piki-sensitive-activity');
  });
});
