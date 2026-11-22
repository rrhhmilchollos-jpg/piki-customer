import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const homeSource = readFileSync(new URL("../pages/Home.tsx", import.meta.url), "utf8");

function position(source: string, marker: string) {
  const index = source.indexOf(marker);
  expect(index, `missing marker: ${marker}`).toBeGreaterThanOrEqual(0);
  return index;
}

describe("customer Home reference sections", () => {
  it("renders the marketplace flow before the retained banners, how-to and acquisition sections", () => {
    const orderedSections = [
      '<section id="explorar"',
      '<section id="restaurantes"',
      "<SeasonBanner onExplore=",
      '<section id="como-pedir"',
      '<section id="colabora-con-piki"',
      '<footer id="footer-piki"',
    ].map((marker) => position(homeSource, marker));

    expect(orderedSections).toEqual([...orderedSections].sort((a, b) => a - b));
  });

  it("keeps independent how-to steps, partner/rider CTAs, existing routes and the expanded footer", () => {
    expect(homeSource).toContain("Pedir en PIKI es fácil");
    expect(homeSource).toContain("Elige tu dirección");
    expect(homeSource).toContain("Descubre y elige");
    expect(homeSource).toContain('href="/partners"');
    expect(homeSource).toContain("¿Tienes un restaurante? Hazte partner de PIKI");
    expect(homeSource).toContain('href="/riders"');
    expect(homeSource).toContain("¿Quieres repartir? Trabaja como rider con PIKI");
    expect(homeSource).toContain('aria-label="Ayuda"');
    expect(homeSource).toContain('aria-label="Trabajo y partners"');
    expect(homeSource).toContain('aria-label="Legal"');
  });

  it("preserves dynamic merchant search/filtering and retained banners while removing the requested panels", () => {
    expect(homeSource).toContain("filterCatalogue(publishedRestaurants.filter(isCustomerVisibleRestaurant)");
    expect(homeSource).toContain("value={search} onChange={(event) => setSearch(event.target.value)}");
    expect(homeSource).toContain("categories.map(({ label, icon: Icon, hue })");
    expect(homeSource).toContain("orderedRestaurants.map((restaurant) => <RestaurantCard");
    expect(homeSource).toContain("<SeasonBanner onExplore=");
    expect(homeSource).toContain("<PikiPassBanner isAuthenticated={isAuthenticated} />");
    expect(homeSource).toContain("<WeatherBanner location={deliveryLocation} />");
    expect(homeSource).not.toContain('aria-label="Partners PIKI y fichas del catálogo"');
    expect(homeSource).not.toContain("<KazokuPartners");
    expect(homeSource).not.toContain("<InformationalCatalogueLinks");
    expect(homeSource).not.toContain("<InstallAppBanner");
    expect(homeSource).not.toContain('aria-labelledby="cobertura-piki"');
    expect(homeSource).not.toContain("Fichas publicadas en esta localidad");
    expect(homeSource).not.toContain("Catálogo por localidad");
    expect(homeSource).not.toContain("¿Dónde te llevamos tu pedido?");
    expect(homeSource).not.toContain('aria-label="Elegir dirección de entrega"');
    const homeAddressSurface = homeSource.slice(homeSource.indexOf("data-home-campaign-ribbon"), homeSource.indexOf('<section id="explorar"'));
    expect(homeAddressSurface).not.toContain("openAddressDialog");
    expect(homeSource).toContain("openAddressDialog();");
    expect(homeSource).not.toContain("PIKI5");
  });

  it("keeps the campaign sourced from active campaigns rather than hardcoded offer copy", () => {
    expect(homeSource).toContain('activePromotionCampaigns.find((campaign) => campaign.id === "launch-offers")');
    expect(homeSource).toContain("launchPromotion?.code");
    expect(homeSource).toContain("launchPromotion.finePrint");
    expect(homeSource).toContain("launchPromotion.ctaLabel");
  });

  it("promotes BIENVENIDA with the 15 € minimum and a zero service fee", () => {
    expect(homeSource).toContain("BIENVENIDA: 5 € de descuento en pedidos desde 15 € + envío gratis desde 12 € (pedido mínimo 15 €)");
    expect(homeSource).toContain("tasa de servicio: 0 €");
    expect(homeSource).not.toContain("PIKI1");
    expect(homeSource).not.toContain("PIKI5");
  });
});
