// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CUSTOMER_ACQUISITION_CHANNELS, CUSTOMER_MARKETING_FAQS, CUSTOMER_NEWSLETTER_COPY } from "@shared/customerMarketingContent";
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const home = read("../pages/Home.tsx");
const html = read("../../index.html");
const css = read("../../public/customer-marketing.css");
afterEach(() => { localStorage.clear(); vi.restoreAllMocks(); document.head.innerHTML = ""; delete (window as Window & { pikiGoogleTagStarted?: boolean }).pikiGoogleTagStarted; });

describe("marketing 1–3 sin modificar compra ni instituciones", () => {
  it("encuesta usa liveTracking canónico, nunca querystring o estado local como prueba", () => {
    expect(home).toContain('<PostOrderAttributionSurvey expectedOrderId={tracking.id} order={liveTracking} fulfillmentVerified={trackingFulfillmentVerified} authenticated={isAuthenticated} />');
    expect(home.indexOf("<PostOrderAttributionSurvey")).toBeLessThan(home.indexOf("</CustomerTrackingCard>"));
    expect(home).toContain("orderTrackingQuery.data?.id === trackingInput.id");
  });
  it("marketing queda antes del footer, conserva HomeApp y no sustituye el hero/banner", () => {
    const marketingIndex = home.indexOf("<CustomerMarketingFooter");
    const footerIndex = home.indexOf('<footer id="footer-piki"');
    // indexOf returns -1 for a missing component; -1 < footer was a false positive.
    expect(marketingIndex).toBeGreaterThanOrEqual(0);
    expect(footerIndex).toBeGreaterThanOrEqual(0);
    expect(marketingIndex).toBeLessThan(footerIndex);
    expect(home).toContain("<HomeApp"); expect(home).not.toContain("CUSTOMER_HOME_PROMOTION"); expect(home).not.toContain("<RaffleBanner />"); expect(home).toContain("CUSTOMER_HOME_TITLE");
  });
  it("HTML inicial conserva un H1 y copy exacto, canales y cuatro details cerrados", () => {
    const template = document.createElement("div"); template.innerHTML = html;
    expect(template.querySelectorAll("h1")).toHaveLength(1);
    expect(template.querySelector('[data-customer-newsletter] h2')?.textContent).toBe(CUSTOMER_NEWSLETTER_COPY);
    expect(template.querySelectorAll('[data-customer-faqs] details')).toHaveLength(4); expect(template.querySelectorAll('[data-customer-faqs] details[open]')).toHaveLength(0);
    for (const faq of CUSTOMER_MARKETING_FAQS) { expect(template.textContent).toContain(faq.question); expect(template.textContent).toContain(faq.answer); }
    for (const channel of CUSTOMER_ACQUISITION_CHANNELS) expect(template.querySelector(`input[value="${channel.value}"]`)).not.toBeNull();
    expect(template.querySelectorAll('[data-customer-marketing] form')).toHaveLength(0); expect(template.querySelectorAll('[data-customer-marketing] fieldset[disabled]')).toHaveLength(2); expect(template.querySelectorAll('[data-customer-marketing] input:checked')).toHaveLength(0);
    expect(template.textContent).toContain("Para enviar la solicitud, activa JavaScript");
  });
  it("URLs de privacidad permanecen sincronizadas y expansión nunca suscribe", () => {
    const privacy = read("../../public/legal/privacidad/index.html"); expect(privacy).toBe(read("../../public/legal/politica-privacidad/index.html"));
    for (const text of ["STARTBOOKING, S.L.", "B19427723", "no teléfonos ni correos electrónicos", "no te suscribe a una newsletter", "365 días", "marketing-2026-12-05-v1", "doble opt-in", "48 horas", "support@pikidelivery.com", "Abrir el enlace no confirma automáticamente", "El enlace de baja no caduca"]) expect(privacy).toContain(text);
    expect(privacy).not.toContain("/api/v1/admin/"); expect(privacy).not.toContain("token=");
  });
  it("soporte usa clearance de la barra y se oculta ante flujos sensibles", () => {
    expect(css).toContain("var(--piki-cookie-clearance, 0px)"); expect(css).toContain('body:has([aria-modal="true"], [data-piki-sensitive-activity="true"]) .customer-help-link { display: none; }');
    expect(css).toContain("@media (max-width: 380px)"); expect(css).not.toContain("url(");
  });
  it.each([null, "rejected"])("analytics previo/rechazado %s no carga scripts opcionales ni POST", choice => {
    if (choice) localStorage.setItem("piki-cookie-consent-v1", choice);
    const source = html.match(/<!-- Existing optional analytics:[\s\S]*?<script>([\s\S]*?)<\/script>/)![1];
    const append = vi.spyOn(document.head, "appendChild"); const request = vi.fn(); vi.stubGlobal("fetch", request);
    new Function(source)(); expect(append).not.toHaveBeenCalled(); expect(request).not.toHaveBeenCalled(); vi.unstubAllGlobals();
  });
  it("aceptación explícita carga solo el Google tag existente una vez, nunca newsletter", () => {
    localStorage.setItem("piki-cookie-consent-v1", "accepted");
    const source = html.match(/<!-- Existing optional analytics:[\s\S]*?<script>([\s\S]*?)<\/script>/)![1];
    const append = vi.spyOn(document.head, "appendChild"); const request = vi.fn(); vi.stubGlobal("fetch", request);
    new Function(source)(); expect(append).toHaveBeenCalledTimes(1); expect(document.querySelector("script")?.src).toBe("https://www.googletagmanager.com/gtag/js?id=G-D5K55WWXC3"); expect(request).not.toHaveBeenCalled(); vi.unstubAllGlobals();
  });
});
