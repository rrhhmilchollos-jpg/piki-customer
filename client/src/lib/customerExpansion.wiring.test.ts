import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

describe("customer expansion wiring without a device or DB", () => {
  it("requests published catalogue records and filters locally instead of leaking address drafts", () => {
    const home = read("../pages/Home.tsx");
    expect(home).toContain("trpc.catalog.list.useQuery(catalogInput,");
    expect(home).toContain("municipalCustomerCatalogue(publishedRestaurants, catalogInput, catalogueMunicipality, officialMunicipalities)");
    expect(read("./customerCatalogueView.ts")).toContain("catalogue.filter(isCustomerVisibleRestaurant)");
    expect(home).toContain("isRestaurantOrderable(restaurant)");
    const input = home.slice(home.indexOf("const catalogInput ="), home.indexOf("// Opening/closing"));
    expect(input).toContain("catalogueBrowseFilter(address, browseLocality, deliveryMunicipality)");
    expect(input).toContain("deliveryLocation: destination");
    expect(input).not.toContain("addressPostalCode");
    expect(input).not.toContain("addressLocality");
    expect(home).not.toContain("founderRestaurantPriority");
    expect(home).not.toContain("<MunicipalityCombobox");
    expect(home).not.toContain('id="customer-catalog-search"');
    expect(home).toContain("catalogError || localityContextError ? []");
    expect(home).toContain("visibleRestaurants!.map((restaurant) => <RestaurantCard");
    expect(home).not.toContain("publishedCatalogueLocalities(");
    expect(home).not.toContain("Fichas publicadas en esta localidad");
    expect(home).not.toContain("Catálogo por localidad");
  });

  it("fails closed rather than offering local fallback menus when the canonical catalogue fails", () => {
    const source = read("../../../server/routers.ts");
    const catalogSource = source.slice(source.indexOf("async function customerCatalogue()"), source.indexOf("function requestOrigin"));
    expect(catalogSource).toContain("SERVICE_UNAVAILABLE");
    expect(catalogSource).not.toContain("?? restaurants");
    expect(source).toContain("filterCatalogue(catalogue, input)");
  });

  it("weather reuses the selected point and never prompts GPS on mount or assumes Xàtiva", () => {
    const weather = read("../components/WeatherBanner.tsx");
    expect(weather).not.toContain("navigator.geolocation");
    expect(weather).not.toContain("DEFAULT_POINT");
    expect(weather).toContain("location: WeatherLocation | null");
    expect(weather).toContain("Capacitor.isNativePlatform()");
    expect(read("../pages/Home.tsx")).not.toContain("<WeatherBanner");
  });

  it("keeps location/notifications foreground permissions and does not request microphone for playback", () => {
    const manifest = read("../../../android/app/src/main/AndroidManifest.xml");
    expect(manifest).toContain("android.permission.ACCESS_COARSE_LOCATION");
    expect(manifest).toContain("android.permission.ACCESS_FINE_LOCATION");
    expect(manifest).toContain("android.permission.POST_NOTIFICATIONS");
    expect(manifest).not.toContain("android.permission.ACCESS_BACKGROUND_LOCATION");
    expect(manifest).not.toContain("android.permission.RECORD_AUDIO");
    const splash = read("../components/PikiSplash.tsx");
    const effect = splash.slice(splash.indexOf("useEffect(() =>"), splash.indexOf("if (!visible)"));
    expect(effect).not.toContain("playWelcomeJingle()");
    expect(splash).toContain("Activar sonido PIKI");
  });
});
