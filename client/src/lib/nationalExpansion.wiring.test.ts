import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isSeoPath, routeFromPath } from "../../../server/seo/routing";
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const home = read("../pages/Home.tsx");
describe("expansión nacional · rutas y seguridad de integración", () => {
  it("CP/municipio no guardan coordenadas de reparto ni marcan dirección revisada", () => {
    const selection = home.slice(home.indexOf("const selectExpansionResolution ="), home.indexOf("const applyReverseCandidate ="));
    expect(selection).toContain("setBrowseMunicipality(expansionMunicipality(result))");
    expect(selection).not.toContain("setDeliveryAddressReviewed(");
    expect(selection).not.toContain("setDeliveryLocation("); expect(selection).not.toContain("setDeliveryAddressReviewed(true)");
    expect(selection).not.toContain("saveDeliveryAddress.mutate");
    expect(selection).toContain("expansionAddressCandidate(result)"); expect(selection).toContain("setGoogleSeedAddress(seed)"); expect(selection).toContain("setGoogleAddressMode(true)"); expect(selection).toContain("setAddressOpen(true)");
    expect(home).toContain("<GoogleDeliveryAddressFlow initialAddress={googleSeedAddress || address}");
    const input = home.slice(home.indexOf("const catalogInput ="), home.indexOf("// Opening/closing"));
    expect(input).toContain('if (expansionSelection && expansionSelection.coverage !== "not_covered") return catalogueBrowseFilter("", expansionSelection.city, null)');
    expect(home).not.toContain("(!expansionSelection || isExpansionRestaurantOpen(r))");
    expect(home).toContain('visibleCustomerCatalogue(orderedRestaurants, "", categoryFilter)');
    expect(home).toContain("matchesHomeFoodCategory(restaurant, homeCategoryKey)");
    expect(home).not.toContain("searchTerm");
    expect(home).toContain("hasPublishedOrderAvailability as isRestaurantOrderable");
    expect(home).not.toContain("HomePartnerDiscovery");
    expect(home).not.toContain("featuredItems");
  });
  it("el catálogo sigue siendo público y los controles guest, revisión, cobertura y cotización permanecen", () => {
    expect(home).toContain("trpc.catalog.list.useQuery(catalogInput,");
    expect(home).toContain("refetchInterval: customerPollingInterval(30_000)");
    expect(home).toContain("<GuestCheckoutNotice />");
    expect(home).toContain("<CheckoutRecipientFields name={recipientName}");
    expect(home).toContain('if (coverage !== "covered" || addressOpen)');
    expect(home).toContain('if (!deliveryLocation)');
    expect(home).toContain("addressConfirmationMatches(draftConfirmation");
    expect(home).toContain("quoteReadyForCheckout("); expect(home).toContain("checkoutMatchesQuote(response, submittedQuote)");
    expect(home).toContain("validCanonicalQuote(submittedQuote, subtotalCents)");
  });
  it.each([["/unete-como-restaurante", "RestaurantRecruitmentLanding"], ["/repartidores", "RiderRecruitmentLanding"]])("%s tiene ruta propia y no es interceptada por SEO local", (path, component) => {
    const app = read("../App.tsx"); const config = JSON.parse(read("../../../vercel.json"));
    expect(app).toContain(`<Route path="${path}" component={${component}} />`);
    expect(isSeoPath(path)).toBe(false); expect(routeFromPath(path)).toEqual({});
    expect(config.redirects.some((entry: { source: string }) => entry.source === path)).toBe(false);
    expect(config.rewrites.find((entry: { source: string }) => entry.source === path)?.destination).toBe(`${path}/index.html`);
    expect(read("../../../server/_core/vite.ts")).toContain(`"${path}"`);
    expect(read("../../../scripts/copy-join-route.mjs")).toContain(`path: "${path}"`);
    expect(home.slice(home.indexOf("<header"), home.indexOf("</header>"))).toContain(`href="${path}"`);
    expect(home.slice(home.indexOf('<footer id="footer-piki"'))).toContain(`href="${path}"`);
  });
  it("privacidad conserva identidad legal e informa finalidad y retirada sin newsletter", () => {
    const privacy = read("../../public/legal/politica-privacidad/index.html");
    expect(privacy).toContain("STARTBOOKING, S.L."); expect(privacy).toContain("B19427723");
    expect(privacy).toContain('id="expansion-y-colaboracion"'); expect(privacy).toContain("recuentos agregados por municipio y código postal");
    expect(privacy).toContain("no teléfonos ni correos electrónicos"); expect(privacy).toContain("no te suscribe a una newsletter");
    expect(privacy).toContain("mailto:contacto@pikidelivery.com"); expect(privacy).toContain("365 días"); expect(privacy).toContain("última solicitud consentida");
  });
});
