import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const homeSource = readFileSync(new URL("../pages/Home.tsx", import.meta.url), "utf8");
const appSource = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
const accountSource = readFileSync(new URL("../components/AccountHub.tsx", import.meta.url), "utf8");
const restaurantModalSource = readFileSync(new URL("../components/RestaurantInfoModal.tsx", import.meta.url), "utf8");
const languageSource = readFileSync(new URL("../components/LanguageSelector.tsx", import.meta.url), "utf8");
const expansionSource = readFileSync(new URL("../components/ExpansionSearch.tsx", import.meta.url), "utf8");

function position(source: string, marker: string) {
  const index = source.indexOf(marker);
  expect(index, `missing marker: ${marker}`).toBeGreaterThanOrEqual(0);
  return index;
}

describe("customer Home reference sections", () => {
  it("abre la Home sin bienvenida, sonido inicial ni avisos superpuestos", () => {
    expect(homeSource).not.toContain("PikiSplash");
    expect(homeSource).not.toContain("AvailabilityBanner");
    expect(homeSource).not.toContain("Activar sonido PIKI");
    expect(homeSource).not.toContain("data-home-campaign-ribbon");
    expect(homeSource).not.toContain("WeatherBanner");
    const header = homeSource.slice(homeSource.indexOf("<header"), homeSource.indexOf("</header>"));
    expect(header).not.toContain("LanguageSelector");
    const footer = homeSource.slice(homeSource.indexOf('<footer id="footer-piki"'));
    expect(footer).toContain('<LanguageSelector placement="top" />');
    expect(languageSource).toContain("max-w-[calc(100vw-6rem)]");
    expect(languageSource).toContain("max-h-[min(28rem,70dvh)] overflow-y-auto");
    expect(homeSource).toContain('data-home-hero id="home-lookup"');
    expect(homeSource).toContain('<ExpansionSearch onResolution={selectExpansionResolution}');
    expect(homeSource).toContain('fetchPriority={index === 0 ? "high" : "auto"}');
    expect(homeSource).toContain("<CheckoutSoundControl");
  });

  it("usa lenguaje comercial en los textos visibles del cliente", () => {
    const visibleSources = [
      homeSource,
      languageSource,
      accountSource,
      restaurantModalSource,
      readFileSync(new URL("../lib/promotions.ts", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//, ""),
      readFileSync(new URL("../lib/checkoutSafety.ts", import.meta.url), "utf8"),
      readFileSync(new URL("../lib/customerOrderTracking.ts", import.meta.url), "utf8"),
      readFileSync(new URL("../pages/LocalSeoPage.tsx", import.meta.url), "utf8"),
      readFileSync(new URL("../components/KazokuPartners.tsx", import.meta.url), "utf8"),
      readFileSync(new URL("../components/KazokuFeaturedDishes.tsx", import.meta.url), "utf8"),
      readFileSync(new URL("../components/CheckoutSoundControl.tsx", import.meta.url), "utf8"),
      readFileSync(new URL("../pikiRelease.tsx", import.meta.url), "utf8"),
    ].join("\n");
    for (const phrase of ["La API confirma", "no se presupone", "Fase 1", "Comercios publicados", "Elige algo que te apetezca", "geocerca", "catálogo operativo", "por el servidor", "El servidor ", "primer pedido elegible", "cuenta es elegible", "el checkout", "este checkout", "el worker", "build publicado", "nuevo build"]) {
      expect(visibleSources, phrase).not.toContain(phrase);
    }
    expect(homeSource).toContain('eyebrow="Cerca de ti" title="Restaurantes para pedir"');
  });

  it("muestra la franja de envío gratis sólo dentro de la ventana editorial actual", () => {
    expect(homeSource).toContain("data-home-free-delivery-banner");
    expect(homeSource).toContain("🎁 Envío GRATIS en tu primer pedido con el código BIENVENIDA");
    expect(homeSource).not.toContain("applyFreeDeliveryOffer");
    expect(homeSource).not.toContain("ENVIO_GRATIS_SEMANA_PIKI_2026");
  });

  it("prioriza la conversión en el primer viewport", () => {
    expect(expansionSource).toContain("Tu comida favorita a domicilio en minutos");
    expect(homeSource).toContain("🎁 Envío GRATIS en tu primer pedido con el código BIENVENIDA");
    expect(homeSource).toContain("data-home-saved-address");
    expect(homeSource).toContain("onUseLocation={detectLocationForBrowsing}");
    expect(expansionSource).toContain("📍 Usar mi ubicación actual");
  });

  it("quita los botones flotantes Mapa/Acceder y deja el acceso en la cabecera", () => {
    expect(accountSource).not.toContain("piki-account-launcher");
    expect(accountSource).not.toContain('setPanel("map")');
    const header = homeSource.slice(homeSource.indexOf("<header"), homeSource.indexOf("</header>"));
    expect(header).toContain('aria-label="Iniciar sesión"');
    expect(header).toContain('aria-label="Abrir mi perfil"');
  });

  it("los corazones guardan favoritos con estado visible y la cuenta los muestra", () => {
    expect(homeSource).toContain("useFavoriteIds()");
    expect(homeSource).toContain("aria-pressed={isFavorite}");
    expect(homeSource).toContain('fill-red-600 text-red-600');
    expect(homeSource).not.toContain('localStorage.getItem(key)');
    expect(accountSource).toContain('panel === "favorites"');
    expect(accountSource).toContain('["Favoritos", onFavorites]');
    expect(accountSource).toContain("Aún no tienes favoritos");
    expect(homeSource).toContain('"piki:open-restaurant"');
  });

  it("la cesta se restaura al recargar y solo se vacía cuando el cliente la vacía", () => {
    expect(homeSource).toContain("readStoredBasket()");
    expect(homeSource).toContain("restoreStoredBasket(stored, publishedRestaurants)");
    expect(homeSource).toContain("writeStoredBasket(basket)");
    expect(homeSource).toContain("skipBasketWrite");
  });

  it("renders the marketplace before retained banners and the footer", () => {
    const orderedSections = [
      '<section data-home-hero',
      '<section aria-labelledby="kazoku-xativa-platos-titulo"',
      '<section id="restaurantes"',
      '<footer id="footer-piki"',
    ].map((marker) => position(homeSource, marker));

    expect(orderedSections).toEqual([...orderedSections].sort((a, b) => a - b));
  });

  it("removes the homepage how-to panel while preserving /piki-pass and professional footer links", () => {
    expect(homeSource).not.toContain("Pedir en PIKI es fácil");
    expect(homeSource).not.toContain("Elige tu dirección");
    expect(homeSource).not.toContain("Descubre y elige");
    expect(homeSource).not.toContain("Todo en unos pasos");
    expect(homeSource).not.toContain('id="como-pedir"');
    expect(appSource).toContain('<Route path="/piki-pass" component={PikiClub} />');
    const footer = homeSource.slice(homeSource.indexOf('<footer id="footer-piki"'));
    expect(footer).toContain('href="/partners"');
    expect(footer).toContain('href="/riders"');
    expect(homeSource).not.toContain('id="colabora-con-piki"');
    expect(homeSource.indexOf('href="/partners"')).toBeGreaterThan(homeSource.indexOf('<footer id="footer-piki"'));
    expect(homeSource.indexOf('href="/riders"')).toBeGreaterThan(homeSource.indexOf('<footer id="footer-piki"'));
    expect(homeSource).toContain('aria-label="Ayuda"');
    expect(homeSource).toContain('aria-label="Legal"');
  });

  it("keeps the storefront and non-Pass banners while removing the selected browse panels and controls", () => {
    expect(homeSource).toContain("municipalCustomerCatalogue(publishedRestaurants, catalogInput, currentMunicipality, officialMunicipalities)");
    expect(homeSource).toContain("visibleRestaurants!.map((restaurant) => <RestaurantCard");
    expect(homeSource).not.toContain("PikiPassBanner");
    expect(homeSource).not.toContain("<WeatherBanner");
    expect(homeSource).not.toContain("data-home-campaign-ribbon");
    expect(homeSource).toContain("data-home-quick-search");
    expect(homeSource).toContain("data-home-reorder");
    expect(homeSource).not.toContain("MunicipalityCombobox");
    expect(homeSource).not.toContain('id="customer-catalog-search"');
    expect(homeSource).not.toContain("categories.map(({ label, icon: Icon, hue })");
    expect(homeSource).not.toContain('id="explorar"');
    expect(homeSource).not.toContain('aria-label="Partners PIKI y fichas del catálogo"');
    expect(homeSource).not.toContain("<KazokuPartners");
    expect(homeSource).not.toContain("<InformationalCatalogueLinks");
    expect(homeSource).not.toContain("<InstallAppBanner");
    expect(homeSource).not.toContain('aria-labelledby="cobertura-piki"');
    expect(homeSource).not.toContain("Fichas publicadas en esta localidad");
    expect(homeSource).not.toContain("Catálogo por localidad");
    expect(homeSource).not.toContain("¿Dónde te llevamos tu pedido?");
    expect(homeSource).not.toContain('aria-label="Elegir dirección de entrega"');
    // Cero fricción: la dirección se consulta desde el único comprobador del hero.
    const heroEnd = homeSource.indexOf("</section>", homeSource.indexOf('<section data-home-hero'));
    const homeAddressSurface = homeSource.slice(heroEnd, homeSource.indexOf("<main>"));
    expect(homeAddressSurface).not.toContain("Comprobar dirección");
    expect(homeSource).toContain('<ExpansionSearch onResolution={selectExpansionResolution}');
    expect(expansionSource).toContain('aria-label="Buscar mi zona"');
    expect(homeSource).not.toContain('aria-label="Abrir selector de dirección"');
    expect(homeSource).not.toContain("PIKI5");
  });

  it("no muestra banners promocionales en la Home (cero fricción)", () => {
    expect(homeSource).not.toContain("launchPromotion");
    expect(homeSource).not.toContain('aria-label="Oferta de bienvenida de PIKI"');
    expect(homeSource).not.toContain("envío gratis desde 12 €");
    expect(homeSource).not.toContain("PIKI1");
    expect(homeSource).not.toContain("PIKI5");
    expect(homeSource).not.toContain("Top ventas");
    expect(homeSource).not.toContain("{item.popular &&");
    expect(homeSource).not.toContain("Favorito local");
  });

  it("opens the storefront without a preset address and keeps GPS exploration separate from delivery confirmation", () => {
    expect(homeSource).toContain('useState("");');
    expect(homeSource).toContain('data-native-customer={nativeCustomer ? "true" : undefined}');
    expect(homeSource).toContain('aria-label="Detectar mi ubicación para explorar"');
    expect(homeSource).toContain("setBrowseMunicipality(resolved)");
    expect(homeSource).toContain("no guarda ni confirma una dirección de entrega");
    expect(homeSource).toContain('openAddressDialog(); return;');
    expect(homeSource).toContain("expansionMunicipality(result)");
    expect(homeSource).toContain("visibleCustomerCatalogue(orderedRestaurants, searchTerm, categoryFilter)");
    expect(homeSource).not.toContain("isExpansionRestaurantOpen(r)");
    expect(homeSource).toContain("hasPublishedOrderAvailability as isRestaurantOrderable");
    expect(readFileSync(new URL("../components/ExpansionSearch.tsx", import.meta.url), "utf8")).toContain("Tu comida favorita a domicilio en minutos");
  });

  it("renders only published, photographed Kazoku Xàtiva dishes with a direct add action", () => {
    expect(homeSource).toContain('aria-labelledby="kazoku-xativa-platos-titulo"');
    expect(homeSource).toContain('candidate.name.trim().toLocaleLowerCase("es-ES") === "kazoku xàtiva"');
    expect(homeSource).toContain('"kazoku-102", "kazoku-111", "kazoku-11", "kazoku-104", "kazoku-109", "kazoku-110"');
    expect(homeSource).toContain("item.image?.trim()");
    expect(homeSource).toContain("Kazoku Xàtiva");
    expect(homeSource).toContain("Sushi, arroz y tempura");
    expect(homeSource).toContain("Ver carta");
    expect(homeSource).toContain('{isRestaurantOrderable(restaurant) ? "Añadir" : "Programar"}</button>');
    expect(homeSource).toContain("Envío desde {deliveryFee}");
    expect(homeSource).toContain("publishedDeliveryEstimate(restaurant)");
  });

  it("shows weekly opening hours and a zero-review label without inventing a rating", () => {
    expect(homeSource).toContain("publishedWeeklyHoursLabel(restaurant)");
    expect(homeSource).toContain("Nuevo en PIKI");
    expect(homeSource).toContain("KAZOKU_FEATURED_ITEM_IDS.some((id) => id === item.id)");
    expect(restaurantModalSource).toContain("restaurant.reviews === 0 ?");
    expect(restaurantModalSource).toContain("Aún sin reseñas");
  });

  it("mantiene el contenido SEO al final, antes del footer", () => {
    expect(homeSource).toContain("data-home-seo");
    expect(homeSource).toContain("Una app de delivery con operación propia");
    expect(homeSource).toContain("Cómo pedir con PIKI");
    expect(homeSource).toContain("Preguntas frecuentes");
    expect(position(homeSource, "data-home-seo")).toBeLessThan(position(homeSource, '<footer id="footer-piki"'));
  });

  it("keeps the Kazoku showcase visible while closed and routes its CTA to scheduling", () => {
    expect(homeSource).toContain('if (!restaurant || restaurant.availabilityStatus !== "available") return [];');
    expect(homeSource).not.toContain('restaurant.availabilityStatus !== "available" || !isRestaurantOrderable(restaurant)');
    expect(homeSource).toContain('setSelectedRestaurant(restaurant); setScheduledFor(null); return;');
    expect(homeSource).toContain('isRestaurantOrderable(restaurant) ? "Añadir" : "Programar"');
    expect(homeSource).toContain('aria-label={`${isRestaurantOrderable(restaurant) ? "Añadir" : "Programar"} ${item.name}`}');
  });

  it("offers optional account access while the final checkout has no registration gate", () => {
    const recipientSource = readFileSync(new URL("../components/CheckoutRecipientFields.tsx", import.meta.url), "utf8");
    expect(homeSource).not.toContain("Necesitas una cuenta para confirmar el pedido");
    expect(homeSource).toContain("<GuestCheckoutNotice />");
    expect(recipientSource).toContain('detail: { mode: "login" }');
    expect(accountSource).toContain('mode === "login" || mode === "register"');
    expect(accountSource).toContain("setAuthMode(mode); setPanel(\"auth\")");
    expect(accountSource).toContain("utils.auth.me.fetch(undefined, { staleTime: 0 })");
    expect(homeSource).toContain("Pedir ahora");
    const submit = homeSource.slice(homeSource.indexOf("const submitOrder = () =>"), homeSource.indexOf("checkoutMutation.mutate("));
    expect(submit).not.toContain("if (!isAuthenticated)");
    expect(submit).not.toContain('new CustomEvent("piki:open-customer-auth")');
    expect(submit).toContain("if (!deliveryAddressReviewed");
    expect(submit).toContain("checkoutRecipient(recipientName, recipientPhone)");
  });
});
