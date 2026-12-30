import { createElement } from "react";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Restaurant } from "../../../server/catalog";
import { CUSTOMER_HOME_TITLE, CUSTOMER_HOME_DESCRIPTION, CUSTOMER_HOME_HEADING, CUSTOMER_HOME_PROMOTION, HOME_FOOD_CATEGORIES, matchesHomeFoodCategory } from "@shared/customerHomeContent";
import { HomeApp, HomeWhyPiki, PIKI_CUSTOMER_GOOGLE_PLAY_URL } from "./HomeConversion";
import { visibleCustomerCatalogue, strictOperationalZoneCatalogue } from "@/lib/customerCatalogueView";

const fixture = (name: string, category: string, extra: Partial<Restaurant> = {}): Restaurant => ({ id: `fixture-${name}`, name, category, locality: "Xàtiva", menu: [{ id: "fixture-dish", name: "Producto de prueba offline", description: "", price: 10 }], listingType: "official_partner", onboardingStatus: "approved", availabilityStatus: "available", isActive: true, canOrder: false, isOpen: false, withinHours: false, reason: "closed", ...extra });
const homeSource = readFileSync(new URL("../pages/Home.tsx", import.meta.url), "utf8");
const conversionSource = readFileSync(new URL("./HomeConversion.tsx", import.meta.url), "utf8");
const homeContentSource = readFileSync(new URL("../../../shared/customerHomeContent.ts", import.meta.url), "utf8");
const homeTemplate = readFileSync(new URL("../../index.html", import.meta.url), "utf8");

describe("Home conversion · categorías y cobertura", () => {
  it("sincroniza Canals en todos los metadatos, H1, areaServed y fallback promocional", () => {
    expect(homeTemplate).toContain(`<title>${CUSTOMER_HOME_TITLE}</title>`);
    for (const key of ["og:title", "twitter:title"]) expect(homeTemplate).toContain(`${key}" content="${CUSTOMER_HOME_TITLE}"`);
    for (const key of ["description", "og:description", "twitter:description"]) expect(homeTemplate).toContain(`${key}" content="${CUSTOMER_HOME_DESCRIPTION}"`);
    const graph = JSON.parse(homeTemplate.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1])["@graph"];
    expect(graph.find((item: any) => item["@type"] === "WebPage")).toMatchObject({ name: CUSTOMER_HOME_TITLE, description: CUSTOMER_HOME_DESCRIPTION });
    const heading = homeTemplate.match(/<h1\b[^>]*>(.*?)<\/h1>/)![1].replace(/<[^>]+>/g, "").replace(/\.$/, "");
    expect(heading).toBe(CUSTOMER_HOME_HEADING);
    expect(graph.find((item: any) => item["@type"] === "Service").areaServed.map((item: any) => item.name)).toEqual(["Xàtiva", "Algemesí", "Canals"]);
    expect(homeTemplate).not.toContain("BIENVENIDA: 5");
    expect(homeTemplate).toContain("BIENVENIDA está retirada y no se aplica a cuentas nuevas ni antiguas");
    expect(homeTemplate).not.toContain("home-promo-strip");
    expect(homeTemplate).not.toContain("home-promotion-terms");
    const benefits = homeTemplate.split('<section class="home-section home-why"')[1]?.split("</section>")[0] || "";
    expect(benefits).not.toMatch(/BIENVENIDA/i);
    expect(CUSTOMER_HOME_PROMOTION).not.toMatch(/€|gratis|Usa el código/i);
    expect(homeTemplate).toContain('href="/restaurantes/go-tacos-mxdfk0db-c7c253"');
  });
  it.each([
    ["burgers", "Hamburguesas"], ["sushi", "Restaurante japonés"], ["tacos", "Mexicana"], ["pizza", "Pizzería"], ["kebab", "Kebab"],
  ])("%s filtra una categoría publicada real: %s", (key, category) => {
    expect(matchesHomeFoodCategory({ category }, key)).toBe(true);
    expect(matchesHomeFoodCategory({ category: "Frutería" }, key)).toBe(false);
  });
  it("presenta búsqueda simplificada, chips de municipio y cinco categorías con conteos del catálogo", () => {
    expect(homeSource).toContain('inputPlaceholder="Escribe tu calle y número en Xàtiva, Algemesí o Canals..."');
    expect(homeSource).toContain("homeCategoryCounts.get(key)");
    expect(homeSource).toContain("visibleCustomerCatalogue(orderedRestaurants)");
    for (const key of ["burgers", "sushi", "tacos", "pizza", "kebab"]) expect(homeSource).toContain(`"${key}"`);
    expect(homeSource).toContain("Destacados cerca de ti");
    expect(homeSource).toContain("Ver carta");
  });
  it("no inventa coincidencia si falta categoría y no muta disponibilidad ni filas", () => {
    const rows = [fixture("Eleven Burgers", "Hamburguesas"), fixture("Kazoku Xàtiva", "Japonesa"), fixture("Kings Tacos", "Mexicana")];
    const snapshot = JSON.stringify(rows);
    const filtered = visibleCustomerCatalogue(rows).filter(row => matchesHomeFoodCategory(row, "sushi"));
    expect(filtered.map(row => row.name)).toEqual(["Kazoku Xàtiva"]);
    expect(filtered[0].canOrder).toBe(false);
    expect(JSON.stringify(rows)).toBe(snapshot);
    expect(matchesHomeFoodCategory({}, "pizza")).toBe(false);
    expect(HOME_FOOD_CATEGORIES).toHaveLength(7);
  });
  it("elimina la sección editorial y sus seis tarjetas de la Home React y del shell estático", () => {
    expect(homeSource).not.toContain("HomePartnerDiscovery");
    expect(homeSource).not.toContain("data-home-partners");
    expect(conversionSource).not.toContain("HomePartnerDiscovery");
    expect(conversionSource).not.toContain("Antojos con nombre propio");
    expect(homeContentSource).not.toContain("HOME_PARTNER_DISCOVERY");
    expect(homeContentSource).not.toContain("homePartnerMatches");
    expect(homeTemplate).not.toContain("Antojos con nombre propio");
    expect(homeTemplate).not.toContain("home-partner-card");
    for (const restaurant of ["Kazoku Xàtiva", "Eleven Burgers", "Kings Tacos", "Mr Rooster", "Alibaba Kebab", "Kazoku Algemesí"]) {
      expect(homeTemplate).not.toContain(restaurant);
    }
  });
  it("el catálogo operativo sigue separando Algemesí de Xàtiva", () => {
    const rows = [fixture("Kazoku Xàtiva", "Japonesa"), fixture("Kazoku Algemesí", "Japonesa", { locality: "Algemesí" })];
    expect(strictOperationalZoneCatalogue(rows, { code: "46145", name: "Xàtiva", province: "Valencia" }).map(row => row.name)).toEqual(["Kazoku Xàtiva"]);
  });
  it("las ventajas evitan promesas ficticias y destacan el pedido como invitado", () => {
    const html = renderToStaticMarkup(createElement(HomeWhyPiki));
    expect(html).toContain("Productos, envío y tasas visibles antes de pagar");
    expect(html).toContain("Comprueba envío con tu dirección y revisa el importe final");
    expect(html).toContain("Pide sin registrarte");
    expect(html).toContain("Explora cartas y haz tu pedido como invitado en segundos, sin crear cuenta obligatoria.");
    expect(html).not.toMatch(/Glovo|30 min|Envío gratis|BIENVENIDA/i);
  });
  it("usa el badge oficial de Google Play Store y enlace telefónico directo en el pie de página", () => {
    const html = renderToStaticMarkup(createElement(HomeApp));
    expect(html).toContain(PIKI_CUSTOMER_GOOGLE_PLAY_URL);
    expect(html).toContain("Google Play");
    expect(html).not.toContain("Instalación desde el navegador");
    expect(homeSource).toContain("GooglePlayBadge");
    expect(homeSource).toContain('href="tel:+34634038662"');
  });
});
