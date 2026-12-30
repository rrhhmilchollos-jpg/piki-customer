import { readFileSync } from "node:fs";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const homeSource = readFileSync(new URL("../pages/Home.tsx", import.meta.url), "utf8");
const homeConversionSource = readFileSync(new URL("../components/HomeConversion.tsx", import.meta.url), "utf8");
const homeContentSource = readFileSync(new URL("../../../shared/customerHomeContent.ts", import.meta.url), "utf8");
const appSource = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
const accountSource = readFileSync(new URL("../components/AccountHub.tsx", import.meta.url), "utf8");
const restaurantModalSource = readFileSync(new URL("../components/RestaurantInfoModal.tsx", import.meta.url), "utf8");
const languageSource = readFileSync(new URL("../components/LanguageSelector.tsx", import.meta.url), "utf8");
const restaurantLinkSource = readFileSync(new URL("../hooks/useRestaurantLink.ts", import.meta.url), "utf8");

function position(source: string, marker: string) {
  const index = source.indexOf(marker);
  expect(index, `missing marker: ${marker}`).toBeGreaterThanOrEqual(0);
  return index;
}

describe("customer Home reference sections", () => {
  it("requires a published slot before payment policy lookup and passes scheduledFor through quote and checkout", () => {
    expect(homeSource).toContain("const hasCheckoutScheduledSlot = !requiresScheduledSlot || hasValidScheduledSlot(paymentRestaurant);");
    expect(homeSource).toContain("enabled: Boolean(paymentRestaurant && cart.length && hasCheckoutScheduledSlot)");
    expect(homeSource).toContain("Selecciona una franja publicada para programar el pedido.");
    expect(homeSource).toContain("nextOpeningSlots(paymentRestaurant!).map(slot => <option");
    expect(homeSource).toContain("hasValidScheduledSlot(paymentRestaurant) ? { ...baseQuoteInput, scheduledFor: scheduledFor! }");
    expect(homeSource).toContain("checkoutMutation.mutate(\n      attempt.payload");
    expect(homeSource).toContain("!paymentMethodReady && hasCheckoutScheduledSlot");
  });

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
    expect(homeSource).toContain('loading="lazy"');
    expect(homeSource).not.toContain("<CheckoutSoundControl");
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
    ].map(source => ts.transpileModule(source, { compilerOptions: { removeComments: true, jsx: ts.JsxEmit.Preserve, target: ts.ScriptTarget.ES2022 } }).outputText).join("\n");
    for (const phrase of ["La API confirma", "no se presupone", "Fase 1", "Comercios publicados", "Elige algo que te apetezca", "geocerca", "catálogo operativo", "por el servidor", "El servidor ", "primer pedido elegible", "cuenta es elegible", "el checkout", "este checkout", "el worker", "build publicado", "nuevo build"]) {
      expect(visibleSources, phrase).not.toContain(phrase);
    }
    expect(homeSource).toContain('catalogueMunicipality ? `Abierto ahora en ${catalogueMunicipality.name}` : "Abierto ahora cerca de ti"');
    expect(homeSource.match(/Abierto ahora en \$\{catalogueMunicipality/g)).toHaveLength(1);
  });

  it("no reinventa la franja de envío gratis retirada", () => {
    expect(homeSource).not.toContain("data-home-free-delivery-banner");
    expect(homeSource).not.toContain("Gratis · 1 semana de bienvenida");
    expect(homeSource).toContain("<CheckoutBreakdown");
    expect(homeSource).not.toContain("applyFreeDeliveryOffer");
    expect(homeSource).not.toContain("ENVIO_GRATIS_SEMANA_PIKI_2026");
  });

  it("quita los botones flotantes y deja el acceso a cuenta fuera de la cabecera principal", () => {
    expect(accountSource).not.toContain("piki-account-launcher");
    expect(accountSource).not.toContain('setPanel("map")');
    const header = homeSource.slice(homeSource.indexOf("<header"), homeSource.indexOf("</header>"));
    expect(header).not.toContain('aria-label="Iniciar sesión"');
    expect(header).not.toContain(">Restaurantes</button>");
    expect(homeSource).toContain("Accede a tu cuenta");
    expect(homeSource).toContain('window.dispatchEvent(new CustomEvent("piki:open-customer-auth"))');
  });

  it("los corazones guardan favoritos con estado visible y la cuenta los muestra", () => {
    expect(homeSource).toContain("useFavoriteIds()");
    expect(homeSource).toContain("aria-pressed={isFavorite}");
    expect(homeSource).toContain('fill-red-600 text-red-600');
    expect(homeSource).not.toContain('localStorage.getItem(key)');
    expect(accountSource).toContain('panel === "favorites"');
    expect(accountSource).toContain('["Favoritos", onFavorites]');
    expect(accountSource).toContain("Aún no tienes favoritos");
    expect(homeSource).toContain("useRestaurantLink()");
    expect(restaurantLinkSource).toContain('"piki:open-restaurant"');
  });

  it("la cesta se restaura al recargar y solo se vacía cuando el cliente la vacía", () => {
    expect(homeSource).toContain("readStoredBasket()");
    expect(homeSource).toContain("restoreStoredBasket(stored, menuCatalogue || publishedRestaurants)");
    expect(homeSource).toContain("writeStoredBasket(basket)");
    expect(homeSource).toContain("skipBasketWrite");
  });

  it("renders the marketplace before retained banners and the footer", () => {
    const orderedSections = [
      '<section data-home-hero',
      'className="home-section home-categories ',
      '<section id="restaurantes"',
      '<CustomerMarketingFooter city=',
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
    expect(footer).toContain('href="/unete-como-restaurante"');
    expect(footer).toContain('href="/repartidores"');
    expect(footer).not.toContain('href="/partners"');
    expect(footer).not.toContain('href="/riders"');
    expect(homeSource).not.toContain('id="colabora-con-piki"');
    expect(footer.indexOf('href="/unete-como-restaurante"')).toBeGreaterThan(-1);
    expect(footer.indexOf('href="/repartidores"')).toBeGreaterThan(-1);
    expect(homeSource).toContain('aria-label="Ayuda"');
    expect(homeSource).toContain('aria-label="Legal"');
  });

  it("keeps the storefront and non-Pass banners while removing the selected browse panels and controls", () => {
    expect(homeSource).toContain("municipalCustomerCatalogue(publishedRestaurants, catalogInput, catalogueMunicipality, officialMunicipalities)");
    expect(homeSource).toContain("visibleRestaurants!.map((restaurant) => <RestaurantCard");
    expect(homeSource).not.toContain("PikiPassBanner");
    expect(homeSource).not.toContain("<WeatherBanner");
    expect(homeSource).not.toContain("data-home-campaign-ribbon");
    expect(homeSource).not.toContain("data-home-quick-search");
    expect(homeSource).not.toContain('aria-label="Buscar restaurantes o platos"');
    expect(homeSource).not.toContain('aria-labelledby="kazoku-xativa-platos-titulo"');
    expect(homeSource).not.toContain("native-featured-dishes");
    expect(homeSource).not.toContain("featuredItems");
    expect(homeSource).not.toContain("categoryOptions");
    expect(homeSource).toContain("HOME_FOOD_CATEGORIES.map");
    expect(homeSource).toContain("matchesHomeFoodCategory");
    expect(homeSource).not.toContain("HomePartnerDiscovery");
    expect(homeSource).not.toContain('aria-labelledby="home-favorites-title"');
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
    // Cero fricción: la dirección se elige con un toque desde la cabecera de la Home.
    const heroEnd = homeSource.indexOf("</section>", homeSource.indexOf('<section data-home-hero'));
    const homeAddressSurface = homeSource.slice(heroEnd, homeSource.indexOf("<main>"));
    expect(homeAddressSurface).not.toContain("¿Dónde te entregamos?");
    expect(homeSource).toContain("openAddressDialog();");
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
    expect(homeSource).toContain('visibleCustomerCatalogue(orderedRestaurants, "", categoryFilter)');
    expect(homeSource).not.toContain("isExpansionRestaurantOpen(r)");
    expect(homeSource).toContain("hasPublishedOrderAvailability as isRestaurantOrderable");
    const expansionSource = readFileSync(new URL("../components/ExpansionSearch.tsx", import.meta.url), "utf8");
    expect(expansionSource).toContain("El código postal permite explorar; la disponibilidad del reparto se comprueba con la dirección completa, el comercio y el horario.");
    expect(expansionSource).toContain("Prefiero explorar sin dirección");
    expect(expansionSource).toContain("reset(); onBrowse();");
    expect(homeSource).toContain("onUseLocation={detectLocationForBrowsing}");
  });

  it("mounts the approved categories and live catalogue without the removed discovery block", () => {
    expect(homeSource).toContain('aria-labelledby="home-categories-title"');
    expect(homeSource).toContain('role="group" aria-label="Tipos de comida"');
    expect(homeSource).toContain("HOME_FOOD_CATEGORIES.map");
    expect(homeSource).toContain("matchesHomeFoodCategory(restaurant, homeCategoryKey)");
    expect(homeSource).not.toContain("HomePartnerDiscovery");
    expect(homeSource).not.toContain("data-home-partners");
    expect(homeConversionSource).not.toContain("HomePartnerDiscovery");
    expect(homeConversionSource).not.toContain("Antojos con nombre propio.");
    expect(homeContentSource).not.toContain("HOME_PARTNER_DISCOVERY");
    for (const category of ['label: "Burgers", emoji: "🍔"', 'label: "Sushi", emoji: "🍣"', 'label: "Tacos", emoji: "🌮"', 'label: "Pizza", emoji: "🍕"', 'label: "Kebab", emoji: "🥙"']) {
      expect(homeContentSource).toContain(category);
    }
    expect(homeSource).toContain("CustomerMarketingFooter city={currentMunicipality?.name}");
    expect(homeSource).not.toContain("data-home-quick-search");
    expect(homeSource).not.toContain('aria-label="Buscar restaurantes o platos"');
    expect(homeSource).not.toContain('aria-labelledby="kazoku-xativa-platos-titulo"');
    expect(homeSource).not.toContain('"kazoku-102", "kazoku-111", "kazoku-11"');
    expect(homeSource).not.toContain("native-featured-dishes");
    expect(homeSource).not.toContain("featuredItems");
    expect(homeSource).not.toContain("categoryOptions");
    expect(homeSource).not.toContain("searchTerm");
  });

  it("shows weekly opening hours without marking unrated restaurants as new or exposing information controls", () => {
    expect(homeSource).toContain("publishedWeeklyHoursLabel(restaurant)");
    expect(homeSource).not.toContain('"Nuevo"');
    expect(homeSource).toContain('typeof restaurant.reviews === "number" && restaurant.reviews >= 3');
    const heroStart = homeSource.indexOf('className="restaurant-hero-card');
    const heroEnd = homeSource.indexOf("</p>", heroStart);
    const restaurantHero = homeSource.slice(heroStart, heroEnd);
    expect(restaurantHero).toContain("<Star aria-hidden=\"true\"");
    expect(restaurantHero).toContain("selectedRestaurant.rating.toFixed(1)");
    expect(restaurantHero).not.toContain("Nuevo");
    expect(restaurantHero).not.toContain("Información");
    expect(homeSource).not.toContain("RestaurantInfoModal");
    expect(homeSource).not.toContain("setRestaurantInfoOpen");
    expect(homeSource).toContain('className="fixed inset-0 z-40 flex items-stretch justify-center bg-[#0b0d12] p-0 lg:items-center lg:bg-black/60 lg:p-4"');
    expect(homeSource).toContain('className="relative flex h-[100dvh] max-h-none w-full max-w-none flex-col overflow-hidden bg-[#0b0d12] shadow-2xl lg:h-auto lg:max-h-[96dvh] lg:max-w-[770px] lg:rounded-[1.8rem]"');
  });

  it("keeps the guest checkout card without welcome-promotion copy or a registration gate", () => {
    const recipientSource = readFileSync(new URL("../components/CheckoutRecipientFields.tsx", import.meta.url), "utf8");
    expect(homeSource).not.toContain("Necesitas una cuenta para confirmar el pedido");
    expect(homeSource).toContain("<GuestCheckoutNotice />");
    expect(homeSource).toContain("<CheckoutRecipientFields name={recipientName}");
    expect(recipientSource).not.toContain("Completa tus datos de entrega");
    expect(recipientSource).not.toContain("BIENVENIDA está retirada");
    expect(recipientSource).not.toContain("Ver condiciones");
    expect(recipientSource).toContain('detail: { mode: "login" }');
    expect(accountSource).toContain('mode === "login" || mode === "register"');
    expect(accountSource).toContain("setAuthMode(mode);");
    expect(accountSource).toContain('setPanel("auth");');
    expect(accountSource).toContain("utils.auth.me.fetch(undefined, { staleTime: 0 })");
    expect(homeSource).toContain("Pedir ahora");
    // Sin banners duplicados de Go Tacos en la Home de referencia; el enlace directo sigue cableado.
    expect(homeSource).not.toContain("onClick={() => openRestaurantLink(GO_TACOS_CANALS)}");
    expect(homeSource).toContain("useRestaurantLink()");
    expect(recipientSource).toContain('type="email"');
    expect(recipientSource).toContain("required aria-invalid={invalidEmail}");
    const submit = homeSource.slice(homeSource.indexOf("const submitOrder = () =>"), homeSource.indexOf("checkoutMutation.mutate("));
    expect(submit).not.toContain("if (!isAuthenticated)");
    expect(submit).not.toContain('new CustomEvent("piki:open-customer-auth")');
    expect(submit).toContain("if (!deliveryLocation)");
    expect(submit).toContain('coverage !== "covered" || addressOpen');
    expect(submit).toContain("checkoutRecipient(recipientName, recipientPhone)");
  });

  it("consulta perfil privado solo con sesión verificada y panel de cuenta o perfil", () => {
    expect(accountSource).toContain('panel === "account"');
    expect(accountSource).toContain('enabled: isAuthenticated && (panel === "account" || panel === "profile")');
    expect(accountSource).toContain('refetchOnMount: "always"');
    expect(accountSource).toContain('window.addEventListener("piki:open-customer-profile"');
  });

  it("opens the login panel when the header account button sends an event without a mode", () => {
    expect(homeSource).toContain('new CustomEvent("piki:open-customer-auth")');
    expect(accountSource).toContain('else setAuthMode("login");');
    expect(accountSource).toContain('setPanel("auth");');
  });
});
