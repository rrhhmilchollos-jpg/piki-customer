import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { renderSeo as renderSeoAtTime } from "./hyperlocal";
import { getCitySeoMetadata, getWelcomeSeoEditorial, WELCOME_SEO_VERIFIED } from "../../shared/seoEditorial";

const NOW = Date.parse("2026-11-29T12:00:00+01:00");
const renderSeo = (params: Record<string, string | undefined>, fetcher?: typeof fetch) => renderSeoAtTime(params, fetcher, NOW);

const base = { isActive: true, onboardingStatus: "approved", availabilityStatus: "available", listingType: "official_partner", fulfillmentMode: "partner_delivery", menu: [{ id: "dish", name: "Plato real", price: 10 }], isOpen: false, canOrder: false, withinHours: false };
const pizza = { ...base, _id: "pizza-id", updatedAt: "2026-11-24T10:00:00.000Z", slug: "pizzeria-xativa", name: "Pizza & <script>alert(1)</script>", locality: "Xàtiva", category: "Pizza", cuisine: "Italiana", address: "Calle <Mayor> 1", menu: [{ id: "one", name: "</script><img src=x onerror=alert(1)>", price: 5 }, { id: "two", name: "Margarita", price: 6 }] };
const burger = { ...base, _id: "burger-id", updatedAt: "2026-11-29T11:30:00.000Z", slug: "burger-canals", name: "Burger Canals", locality: "Canals", category: "Hamburguesas", menu: [{ id: "burger", name: "Burger real", price: 8 }] };
const rows = [pizza, burger];
const fetchCatalog = (items: unknown[]): typeof fetch => (async () => new Response(JSON.stringify({ restaurants: items }), { status: 200, headers: { "Content-Type": "application/json" } })) as typeof fetch;
const failure: typeof fetch = (async () => { throw new Error("down"); }) as typeof fetch;
const historic = ["/comida-a-domicilio-xativa", "/restaurantes-a-domicilio-xativa", "/pizza-a-domicilio-xativa", "/hamburguesas-a-domicilio-xativa", "/sushi-a-domicilio-xativa", "/kebab-a-domicilio-xativa", "/comida-china-a-domicilio-xativa"];
function graphOf(html: string): any[] {
  const script = html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)?.[1];
  return script ? JSON.parse(script)["@graph"] : [];
}
function restaurantOf(html: string): any {
  return graphOf(html).find(item => [item["@type"]].flat().includes("Restaurant"));
}

describe("SEO hiperlocal serverless", () => {
  it("defaults to neutral metadata even inside the welcome window until independent QA", async () => {
    expect(WELCOME_SEO_VERIFIED).toBe(false);
    expect(getWelcomeSeoEditorial(NOW)).toBeNull();
    const result = await renderSeo({ page: "city", slug: "canals", verified: "true", promo: "BIENVENIDA" }, fetchCatalog(rows));
    expect(result.status).toBe(200);
    expect(result.body).toContain("<title>Comida a domicilio en Canals | PIKI Delivery</title>");
    expect(result.body).not.toMatch(/BIENVENIDA|5 €|Envío Gratis/);
  });

  it("retains the exact requested templates behind verification and the shared exclusive editorial window", async () => {
    const welcome = getWelcomeSeoEditorial(NOW, true)!;
    const metadata = getCitySeoMetadata("Canals", true, NOW, true);
    expect(metadata.title).toBe("Comida a domicilio en Canals | 5 € de regalo y Envío Gratis - PIKI Delivery");
    expect(metadata.description).toBe("Pide comida a domicilio en Canals de tus restaurantes favoritos: sushi, burgers, pizzas y más. Entrega rápida local y 5 € de descuento en tu primer pedido con el código BIENVENIDA.");
    const verified = await renderSeoAtTime({ page: "city", slug: "canals" }, fetchCatalog(rows), NOW, true);
    expect(verified.body).toContain(`<title>${metadata.title}</title>`);
    for (const condition of ["subtotal mínimo de 8 €", "22/11/2026", "31/12/2026", "sin pedidos previos válidos", "no disponible como invitado", "mayor que 0 €", "automáticamente", "no está confirmado hasta"]) expect(verified.body).toContain(condition);
    const faq = graphOf(verified.body).find(item => item["@type"] === "FAQPage");
    expect(faq.mainEntity.at(-1).acceptedAnswer.text).toBe(welcome.conditions);
    expect(verified.body).toContain(welcome.conditions);
    expect(verified.headers["Vercel-CDN-Cache-Control"]).toBe("public, s-maxage=60, must-revalidate");
    const soon = await renderSeoAtTime({ page: "city", slug: "canals" }, fetchCatalog(rows), welcome.endsAt - 30_000, true);
    expect(soon.headers["Vercel-CDN-Cache-Control"]).toBe("public, s-maxage=30, must-revalidate");
    const lastMillisecond = await renderSeoAtTime({ page: "city", slug: "canals" }, fetchCatalog(rows), welcome.endsAt - 1, true);
    expect(lastMillisecond.headers["Vercel-CDN-Cache-Control"]).toBe("no-store");
    for (const time of [Date.parse("2026-11-21T23:59:59+01:00"), welcome.endsAt, welcome.endsAt + 86400_000, Number.NaN]) {
      const neutral = await renderSeoAtTime({ page: "city", slug: "canals" }, fetchCatalog(rows), time, true);
      expect(neutral.body).toContain("<title>Comida a domicilio en Canals | PIKI Delivery</title>");
      expect(neutral.body).not.toMatch(/BIENVENIDA|5 €|Envío Gratis/);
    }
  });

  it("keeps fallback for empty menus or zero delivery fees even when verification is enabled", async () => {
    for (const item of [{ ...burger, fee: 0 }, { ...burger, deliveryFeeCents: 0 }, { ...burger, menu: [] }]) {
      const result = await renderSeoAtTime({ page: "city", slug: "canals" }, fetchCatalog([item]), NOW, true);
      expect(result.body).not.toMatch(/BIENVENIDA|5 €|Envío Gratis/);
    }
  });

  it("automatically expands accented new cities/categories and excludes unavailable/orderable-false/request-only products", async () => {
    const newCity = { ...burger, _id: "new", slug: "tacos-algemesi", name: "Tacos Algemesí", locality: "Algemesí", category: "Tacos", menu: [{ id: "yes", name: "Taco real", price: 9 }, { id: "paused", name: "Pausado", price: 3, available: false }, { id: "no", name: "No vendible", price: 3, orderable: false }, { id: "request", name: "Consultar", price: 0, requestOnly: true }] };
    const city = await renderSeo({ page: "city", slug: "algemesi" }, fetchCatalog([newCity]));
    expect(city.body).toContain('rel="canonical" href="https://pikidelivery.com/comida-a-domicilio-algemesi"');
    expect(city.body).toContain('href="/cocina/tacos/algemesi"');
    const detail = await renderSeo({ page: "restaurant", slug: newCity.slug }, fetchCatalog([newCity]));
    expect(detail.body).toContain("<title>Tacos Algemesí a domicilio en Algemesí | Pide online en PIKI</title>");
    expect(detail.body).toContain("Taco real");
    expect(detail.body).not.toMatch(/Pausado|No vendible|Consultar/);
    for (const emptyMenu of [[], [{ id: "paused", name: "Pausado", price: 3, available: false }], [{ id: "no", name: "No vendible", price: 3, orderable: false }], [{ id: "request", name: "Consultar", price: 0, requestOnly: true }], [{ id: "no", name: "No vendible", orderable: false }], [{ id: "request", name: "Consultar", requestOnly: true }]]) {
      const item = { ...newCity, menu: emptyMenu };
      for (const params of [{ page: "city", slug: "algemesi" }, { page: "category", slug: "algemesi", segment: "cocina/tacos" }, { page: "restaurant", slug: newCity.slug }]) {
        const result = await renderSeo(params, fetchCatalog([item]));
        expect(result.status).toBe(200);
        expect(result.headers["X-Robots-Tag"]).toContain("noindex");
      }
      const map = await renderSeo({ page: "sitemap" }, fetchCatalog([item]));
      expect(map.body).not.toContain("/comida-a-domicilio-algemesi</loc>");
      expect(map.body).not.toContain("/restaurantes/tacos-algemesi</loc>");
    }
    const fakeRating = await renderSeo({ page: "restaurant", slug: newCity.slug }, fetchCatalog([{ ...newCity, rating: 4.9, reviews: 120, ratingSource: "google", reviewCount: 120 }]));
    expect(fakeRating.body).not.toMatch(/aggregateRating|ratingValue|reviewCount|4\.9|120 opiniones/);
  });

  it("escapes untrusted data in HTML and JSON-LD, with the historical restaurant canonical", async () => {
    const result = await renderSeo({ page: "restaurant", slug: pizza.slug }, fetchCatalog(rows));
    expect(result.status).toBe(200);
    expect(result.body).toContain('<h1>Pizza &amp; &lt;script&gt;alert(1)&lt;/script&gt;</h1>');
    expect(result.body).toContain('rel="canonical" href="https://pikidelivery.com/restaurantes/pizzeria-xativa"');
    expect(result.body).toContain('<meta property="og:url" content="https://pikidelivery.com/restaurantes/pizzeria-xativa">');
    expect(result.body).toContain("Calle &lt;Mayor&gt; 1");
    expect(result.body).toContain("Margarita");
    expect(result.body).not.toContain("</script><img");
    expect(result.body).not.toContain('<script>alert(1)</script>');
    expect(result.body).not.toMatch(/aggregateRating|priceRange/);
    const graph = graphOf(result.body);
    expect(restaurantOf(result.body).name).toBe(pizza.name);
    expect(result.body).toContain("\\u003cscript\\u003e");
    const menu = restaurantOf(result.body).hasMenu;
    expect(menu["@type"]).toBe("Menu");
    const menuItem = menu.hasMenuSection[0].hasMenuItem.find((x: any) => x.name === pizza.menu[1].name);
    expect(menuItem).toMatchObject({ "@type": "MenuItem", name: "Margarita", offers: { price: "6.00", priceCurrency: "EUR" } });
    expect(menuItem.description).toBeUndefined();
    expect(graph.some((x: any) => x["@type"] === "FAQPage")).toBe(true);
  });

  it("emits Menu and FAQPage only when their public content is present and visibly concordant", async () => {
    const actual = { ...pizza, menu: [{ id: "dish", name: "Plato & <real>", description: "Descripción pública", price: 12.34 }] };
    const detail = await renderSeo({ page: "restaurant", slug: actual.slug }, fetchCatalog([actual]));
    const restaurant = restaurantOf(detail.body);
    expect(detail.body).toContain("Plato &amp; &lt;real&gt;");
    expect(detail.body).toContain("Descripción pública");
    expect(detail.body).toContain("12,34 €");
    expect(restaurant.hasMenu.hasMenuSection[0].hasMenuItem[0]).toMatchObject({
      name: "Plato & <real>", description: "Descripción pública",
      offers: { "@type": "Offer", price: "12.34", priceCurrency: "EUR" },
    });
    const detailFaq = graphOf(detail.body).find((item: any) => item["@type"] === "FAQPage");
    for (const entry of detailFaq.mainEntity) {
      expect(detail.body).toContain(`<summary>${entry.name.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</summary>`);
      expect(detail.body).toContain(entry.acceptedAnswer.text);
    }

    const requestOnly = { ...actual, menu: [{ id: "request", name: "A consultar", description: "Sin precio público", price: 0, requestOnly: true }] };
    const noMenu = await renderSeo({ page: "restaurant", slug: actual.slug }, fetchCatalog([requestOnly]));
    const noMenuRestaurant = restaurantOf(noMenu.body);
    expect(noMenuRestaurant.hasMenu).toBeUndefined();
    expect(noMenuRestaurant.potentialAction).toBeUndefined();
    expect(noMenu.body).not.toContain("A consultar");

    for (const params of [{ page: "city", slug: "canals" }, { page: "category", segment: "hamburguesas", slug: "canals" }]) {
      const page = await renderSeo(params, fetchCatalog(rows));
      const faq = graphOf(page.body).find((item: any) => item["@type"] === "FAQPage");
      expect(faq.mainEntity.length).toBeGreaterThan(0);
      for (const entry of faq.mainEntity) {
        expect(page.body).toContain(entry.name.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"));
        expect(page.body).toContain(entry.acceptedAnswer.text);
      }
    }
  });

  it("marks only a published delivery partner's real ordering CTA without asserting availability or a direct restaurant link", async () => {
    const detail = await renderSeo({ page: "restaurant", slug: burger.slug }, fetchCatalog([burger]));
    const restaurant = restaurantOf(detail.body);
    expect(restaurant["@type"]).toEqual(["Restaurant", "FoodEstablishment"]);
    expect(restaurant.url).toBe("https://pikidelivery.com/restaurantes/burger-canals");
    expect(restaurant.potentialAction).toEqual({
      "@type": "OrderAction",
      name: "Ir a PIKI y buscar restaurante",
      description: "En PIKI elige tu localidad y busca el restaurante; el nombre de una localidad puede ser compartido por varios municipios.",
      target: { "@type": "EntryPoint", urlTemplate: "https://pikidelivery.com/#restaurantes" },
    });
    expect(detail.body).toContain('<a class="cta" href="/#restaurantes">Ir a PIKI y buscar restaurante</a>');
    expect(detail.body).toContain(restaurant.potentialAction.description);
    expect(readFileSync("client/src/pages/Home.tsx", "utf8")).toContain('<section id="restaurantes"');
    expect(detail.body).not.toMatch(/\?restaurant=|deliveryMethod|actionStatus/);
    // A published partner may be closed; this is a potential action, not a
    // guarantee of an order right now or delivery to an unverified address.
    expect(burger.canOrder).toBe(false);
    for (const mode of [undefined, null, "unknown"]) {
      const noProof = await renderSeo({ page: "restaurant", slug: burger.slug }, fetchCatalog([{ ...burger, fulfillmentMode: mode }]));
      expect(restaurantOf(noProof.body).potentialAction).toBeUndefined();
    }
    const excluded = await renderSeo({ page: "restaurant", slug: burger.slug }, fetchCatalog([{ ...burger, fulfillmentMode: "assisted_purchase" }]));
    expect(excluded.status).toBe(404);
  });

  it("preserves a published restaurant through paused, empty, missing or non-list menus", async () => {
    for (const menu of [[{ id: "paused", name: "Producto pausado", price: 10, available: false }], [], null, { malformed: true }, undefined]) {
      const item = { ...burger, menu };
      const detail = await renderSeo({ page: "restaurant", slug: burger.slug }, fetchCatalog([item]));
      expect(detail.status).toBe(200);
      expect(detail.body).toContain("Burger Canals");
      expect(detail.body).toContain("No hay productos disponibles para mostrar");
      expect(detail.body).not.toContain("Producto pausado");
      expect(detail.body).not.toContain("<ul class=\"menu\">");
      expect(detail.headers["X-Robots-Tag"]).toBe("noindex, follow");
      expect(detail.body).toContain('<meta name="robots" content="noindex,follow">');
      const map = await renderSeo({ page: "sitemap" }, fetchCatalog([item]));
      expect(map.status).toBe(200);
      expect(map.body).not.toContain("/restaurantes/burger-canals</loc>");
      expect(map.body).not.toContain("/comida-a-domicilio-canals</loc>");
      expect(map.body).not.toContain("/hamburguesas/canals</loc>");
      const city = await renderSeo({ page: "city", slug: "canals" }, fetchCatalog([item]));
      expect(city.status).toBe(200);
      expect(city.headers["X-Robots-Tag"]).toContain("noindex");
      expect(city.body).not.toContain("BIENVENIDA");
    }
    const paused = { ...burger, menu: [{ id: "paused", name: "Agotado", price: 1, available: false }, { id: "active", name: "Disponible", price: 2 }] };
    const detail = await renderSeo({ page: "restaurant", slug: burger.slug }, fetchCatalog([paused]));
    expect(detail.body).toContain("Disponible");
    expect(detail.body).not.toContain("Agotado");
  });

  it("renders new city and category pages only for catalogue data", async () => {
    const city = await renderSeo({ page: "city", slug: "canals" }, fetchCatalog(rows));
    expect(city.status).toBe(200);
    expect(city.body).toContain("Comida a domicilio en Canals");
    expect(city.body).toContain('href="/restaurantes/burger-canals"');
    const category = await renderSeo({ page: "category", segment: "hamburguesas", slug: "canals" }, fetchCatalog(rows));
    expect(category.status).toBe(200);
    expect(category.body).toContain("Hamburguesas en Canals");
    expect(category.body).toContain('https://pikidelivery.com/hamburguesas/canals');
    expect(category.body).toContain("Burger Canals");
    expect(category.body).not.toContain("Pizza &amp;");
  });

  it("resolves editorial restaurant aliases but publishes only the canonical path", async () => {
    const kazoku = { ...burger, _id: "kazoku-id", slug: "kazoku-xativa-internal", name: "Kazoku", locality: "Xàtiva", cuisine: "Japonesa" };
    const detail = await renderSeo({ page: "restaurant", slug: "kazoku-xativa" }, fetchCatalog([kazoku]));
    expect(detail.status).toBe(200);
    expect(detail.body).toContain("<h1>Kazoku</h1>");
    const map = await renderSeo({ page: "sitemap" }, fetchCatalog([kazoku]));
    expect(map.body).not.toContain("/restaurante/kazoku-xativa</loc>");
    expect(map.body).toContain("/restaurantes/kazoku-xativa-internal</loc>");
  });

  it("nests only visible catalogue restaurants in city ItemList entities", async () => {
    const city = await renderSeo({ page: "city", slug: "canals" }, fetchCatalog(rows));
    const list = graphOf(city.body).find((item: any) => item["@type"] === "ItemList");
    expect(list.itemListElement).toHaveLength(1);
    expect(list.itemListElement[0].item).toMatchObject({
      "@type": "Restaurant",
      name: "Burger Canals",
      url: "https://pikidelivery.com/restaurantes/burger-canals",
      address: { "@type": "PostalAddress", addressLocality: "Canals" },
    });
    expect(list.itemListElement[0].item).not.toHaveProperty("aggregateRating");
    expect(list.itemListElement[0].item).not.toHaveProperty("reviews");
    expect(city.body).not.toContain("Pizza &amp;");
  });

  it("does not imply or trigger an unambiguous locality filter for namesakes without codes", async () => {
    const homonym = { ...burger, locality: "San Martín", category: "Tacos" };
    for (const params of [{ page: "city", slug: "san-martin" }, { page: "category", slug: "san-martin", segment: "cocina/tacos" }, { page: "restaurant", slug: burger.slug }]) {
      const page = await renderSeo(params, fetchCatalog([homonym]));
      expect(page.status).toBe(200);
      expect(page.body).toContain('href="/#restaurantes"');
      expect(page.body).not.toMatch(/\?(locality|localityCode|province|provinceCode)=/);
      expect(page.body).toMatch(/elige tu localidad|selecciona tu municipio/i);
      expect(page.body).toContain("compartido por varios municipios");
    }
  });

  it("only includes catalogue-backed cities/categories, preserving viable historical canonicals", async () => {
    for (const items of [[], [pizza], rows]) {
      const result = await renderSeo({ page: "sitemap" }, fetchCatalog(items));
      expect(result.status).toBe(200);
      expect(result.headers["Content-Type"]).toMatch(/application\/xml/);
      for (const path of historic) {
        const expected = items.length > 0 && ["/comida-a-domicilio-xativa", "/pizza-a-domicilio-xativa"].includes(path);
        expect(result.body.includes(`<loc>https://pikidelivery.com${path}</loc>`)).toBe(expected);
      }
      expect(result.body).toContain("/noticias/comprobar-cobertura-xativa</loc>");
      expect(result.body).toContain("/noticias/politica-editorial</loc>");
      expect(result.body).not.toContain("/comida-a-domicilio/xativa</loc>");
      expect(result.body).not.toContain("/pizza-a-domicilio/xativa</loc>");
      expect(result.body).toContain("<lastmod>2026-11-12</lastmod>");
      expect(result.body).not.toContain("<lastmod>2026-11-29</lastmod>");
      expect(result.body).toContain("<priority>1.0</priority>");
    }
    const map = await renderSeo({ page: "sitemap" }, fetchCatalog(rows));
    expect(map.body).toContain("/comida-a-domicilio-canals</loc>");
    expect(map.body).toContain("/hamburguesas/canals</loc>");
    expect(map.body).toContain("/restaurantes/burger-canals</loc>");
    expect(map.body).not.toContain("/restaurante/burger-canals</loc>");
    expect(map.body).toContain("<priority>0.9</priority>");
    expect(map.body).toContain("<priority>0.8</priority>");
    expect(map.body).toMatch(/<loc>https:\/\/pikidelivery\.com\/restaurantes\/burger-canals<\/loc><lastmod>2026-11-29T11:30:00\.000Z<\/lastmod><priority>0\.8<\/priority>/);
    expect(map.body).toMatch(/<loc>https:\/\/pikidelivery\.com\/comida-a-domicilio-canals<\/loc><lastmod>2026-11-29T11:30:00\.000Z<\/lastmod><priority>0\.9<\/priority>/);
    expect(map.body).toMatch(/<loc>https:\/\/pikidelivery\.com\/hamburguesas\/canals<\/loc><lastmod>2026-11-29T11:30:00\.000Z<\/lastmod><priority>0\.8<\/priority>/);
    for (const updatedAt of ["ayer", "2026-02-30T10:00:00.000Z"]) {
      const withoutDate = await renderSeo({ page: "sitemap" }, fetchCatalog([{ ...burger, updatedAt }]));
      expect(withoutDate.body).toMatch(/<loc>https:\/\/pikidelivery\.com\/restaurantes\/burger-canals<\/loc><priority>0\.8<\/priority>/);
      expect(withoutDate.body).not.toMatch(/<loc>https:\/\/pikidelivery\.com\/restaurantes\/burger-canals<\/loc><lastmod>/);
      expect(withoutDate.body).not.toContain("2026-02-30");
    }
  });

  it("only redirects equivalent new routes towards existing historical canonicals", async () => {
    const city = await renderSeo({ page: "oldCity", slug: "xativa" }, fetchCatalog(rows));
    expect(city.status).toBe(308);
    expect(city.headers.Location).toBe("/comida-a-domicilio-xativa");
    expect(city.headers["Cache-Control"]).toBe("no-store");
    expect(city.headers["Vercel-CDN-Cache-Control"]).toBe("no-store");
    const category = await renderSeo({ page: "category", segment: "pizza-a-domicilio", slug: "xativa" }, fetchCatalog(rows));
    expect(category.status).toBe(308);
    expect(category.headers.Location).toBe("/pizza-a-domicilio-xativa");
    const old = await renderSeo({ page: "oldRestaurant", slug: pizza.slug }, fetchCatalog(rows));
    expect(old.status).toBe(308);
    expect(old.headers.Location).toBe("/restaurantes/pizzeria-xativa");
    const config = JSON.parse(readFileSync("vercel.json", "utf8"));
    const bySource = new Map(config.rewrites.map((r: { source: string; destination: string }) => [r.source, r.destination]));
    expect(bySource.get("/:city(comida-a-domicilio-[a-z0-9-]+)")).toBe("/api/seo-route/ciudad-url/:city");
    expect(bySource.get("/comida-a-domicilio-xativa")).toBeUndefined();
    expect(bySource.get("/restaurantes-a-domicilio-xativa")).toBe("/api/seo-route/comida-a-domicilio/xativa");
    for (const path of historic.slice(2)) expect(bySource.get(path)).toMatch(/^\/api\/seo-route\/historico~/);
    expect(bySource.get("/restaurante/:slug")).toBe("/api/seo-route/restaurante/:slug");
    expect(bySource.get("/restaurantes/:slug")).toBe("/api/seo-route/restaurantes/:slug");
    expect(bySource.get("/api/v1/:path*")).toBe("https://api.pikidelivery.com/api/v1/:path*");
    expect(bySource.get("/api/trpc/:path*")).toBe("https://api.pikidelivery.com/api/trpc/:path*");
  });

  it("caches only successful anonymous public pages on the targeted CDN", async () => {
    const privateMarker = "SECRET_INTERNAL_DATA_NEVER_FOR_HTML_OR_XML";
    const f = fetchCatalog([{ ...burger, internalNotes: privateMarker, customerEmail: privateMarker }]);
    for (const params of [
      { page: "directory" },
      { page: "city", slug: "canals" },
      { page: "category", segment: "hamburguesas", slug: "canals" },
      { page: "restaurant", slug: burger.slug },
      { page: "sitemap" },
    ]) {
      const result = await renderSeo(params, f);
      expect(result.status).toBe(200);
      expect(result.headers["Cache-Control"]).toBe("public, max-age=0, must-revalidate");
      expect(result.headers["Vercel-CDN-Cache-Control"]).toBe("public, s-maxage=60, stale-if-error=60");
      expect(result.headers["Set-Cookie"]).toBeUndefined();
      expect(result.body).not.toContain(privateMarker);
    }
    for (const params of [
      { page: "unknown" },
      { page: "restaurant", slug: "../invalido" },
      { page: "restaurant", slug: "ausente" },
      { page: "city", slug: "ausente" },
      { page: "category", segment: "pizza-a-domicilio", slug: "canals" },
    ]) {
      const result = await renderSeo(params, f);
      expect(result.status).toBe(404);
      expect(result.headers["Cache-Control"]).toBe("no-store");
      expect(result.headers["Vercel-CDN-Cache-Control"]).toBe("no-store");
    }
  });

  it("allows an anonymous catalogue response after 5s and aborts a stalled body at 12s", async () => {
    vi.useFakeTimers();
    const timeout = vi.spyOn(AbortSignal, "timeout").mockImplementation((ms) => {
      const controller = new AbortController();
      setTimeout(() => controller.abort(new DOMException("Timed out", "TimeoutError")), ms);
      return controller.signal;
    });
    try {
      let requestSignal: AbortSignal | null | undefined;
      const delayed: typeof fetch = async (url, options) => {
        expect(String(url)).toBe("https://api.pikidelivery.com/api/v1/catalog/restaurants");
        expect(options?.headers).toEqual({ Accept: "application/json", "Cache-Control": "no-cache" });
        expect(options?.cache).toBe("no-store");
        expect(options?.credentials).toBeUndefined();
        const signal = options?.signal;
        requestSignal = signal;
        await new Promise<void>((resolve, reject) => {
          const timer = setTimeout(resolve, 6000);
          signal?.addEventListener("abort", () => { clearTimeout(timer); reject(signal.reason); }, { once: true });
        });
        return new Response(JSON.stringify({ restaurants: rows }));
      };
      const slowPage = renderSeo({ page: "sitemap" }, delayed);
      await vi.advanceTimersByTimeAsync(6000);
      expect((await slowPage).status).toBe(200);
      expect(requestSignal?.aborted).toBe(false);
      expect(timeout).toHaveBeenCalledWith(12_000);

      // The fetch has received its headers, but the JSON body never finishes.
      const stalledBody: typeof fetch = async (_url, options) => {
        const signal = options?.signal;
        requestSignal = signal;
        return { ok: true, json: () => new Promise((_resolve, reject) => {
          signal?.addEventListener("abort", () => reject(signal.reason), { once: true });
        }) } as Response;
      };
      const stalledPage = renderSeo({ page: "sitemap" }, stalledBody);
      await vi.advanceTimersByTimeAsync(11_999);
      expect(requestSignal?.aborted).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      const failed = await stalledPage;
      expect(requestSignal?.aborted).toBe(true);
      expect(failed.status).toBe(503);
      expect(failed.body).not.toContain("<urlset");
      expect(failed.headers["Cache-Control"]).toBe("no-store");
      expect(failed.headers["Vercel-CDN-Cache-Control"]).toBe("no-store");
    } finally {
      vi.clearAllTimers();
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });

  it("returns 503, not an incomplete successful sitemap, on errors and partial corruption", async () => {
    const invalid: typeof fetch[] = [failure, (async () => new Response("{}")) as typeof fetch, (async () => new Response('{"restaurants":[null]}')) as typeof fetch, (async () => new Response("unavailable", { status: 500 })) as typeof fetch,
      fetchCatalog([pizza, { ...burger, name: null }]), fetchCatalog([pizza, { ...burger, _id: null }]), fetchCatalog([pizza, { ...burger, menu: [{ id: "bad", name: "Sin precio" }] }]), fetchCatalog([pizza, { ...burger, menu: [null] }]), fetchCatalog([pizza, { ...pizza, _id: "duplicate" }]),
      fetchCatalog([{ ...burger, localityCode: "11111" }, { ...burger, _id: "other", slug: "other", localityCode: "22222" }])];
    for (const f of invalid) {
      const result = await renderSeo({ page: "sitemap" }, f);
      expect(result.status).toBe(503);
      expect(result.body).not.toContain("<urlset");
      expect(result.headers["Cache-Control"]).toBe("no-store");
      expect(result.headers["Vercel-CDN-Cache-Control"]).toBe("no-store");
      expect(result.headers["Retry-After"]).toBe("60");
      expect(result.headers["X-Robots-Tag"]).toMatch(/noindex/);
    }
    // A successful invocation does not create a process-local fallback.
    expect((await renderSeo({ page: "sitemap" }, fetchCatalog(rows))).status).toBe(200);
    expect((await renderSeo({ page: "sitemap" }, failure)).status).toBe(503);
    expect((await renderSeo({ page: "restaurant", slug: pizza.slug }, failure)).status).toBe(503);
  });

  it("never indexes unpublished, private, hidden or invalid route identities", async () => {
    const exclusions = [
      { isActive: false }, { internalDemo: true }, { onboardingStatus: "pending_review" }, { availabilityStatus: "coming_soon" },
      { listingType: "local_directory" }, { fulfillmentMode: "assisted_purchase" }, { isPublic: false }, { isPrivate: true },
      { isPublished: false }, { visibility: "private" },
    ].map((fields, i) => ({ ...burger, _id: `excluded-${i}`, slug: `excluded-${i}`, ...fields }));
    const hidden = { ...burger, _id: "hidden", slug: "nakama-sushi-xativa" };
    const f = fetchCatalog([pizza, ...exclusions, hidden]);
    const map = await renderSeo({ page: "sitemap" }, f);
    expect(map.status).toBe(200);
    expect(map.body).toContain("/restaurantes/pizzeria-xativa");
    for (const item of [...exclusions, hidden]) {
      expect(map.body).not.toContain(item.slug);
      expect((await renderSeo({ page: "restaurant", slug: item.slug }, f)).status).toBe(404);
    }
    for (const params of [{ page: "city", slug: "inexistente" }, { page: "restaurant", slug: "../escape" }, { page: "category", segment: "hamburguesas", slug: "xativa" }]) {
      const result = await renderSeo(params, fetchCatalog(rows));
      expect(result.status).toBe(404);
      expect(result.headers["X-Robots-Tag"]).toMatch(/noindex/);
    }
  });

  it("ignores approved catalogue records without a public locality", async () => {
    const incomplete = { ...burger, _id: "legacy-without-locality", slug: "legacy-without-locality", locality: null };
    const map = await renderSeo({ page: "sitemap" }, fetchCatalog([incomplete, ...rows]));
    expect(map.status).toBe(200);
    expect(map.body).not.toContain("legacy-without-locality");
    expect(map.body).toContain("/comida-a-domicilio-xativa</loc>");
    expect((await renderSeo({ page: "city", slug: "xativa" }, fetchCatalog([incomplete, ...rows]))).status).toBe(200);
  });
});
