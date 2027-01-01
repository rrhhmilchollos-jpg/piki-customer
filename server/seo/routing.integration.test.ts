import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createServer, type IncomingMessage, type Server } from "node:http";
import { readFileSync } from "node:fs";
import handler from "../../api/seo-route/[kind]/[slug]";
import express from "express";
import { registerSeoRoutes } from "../_core/seoRoutes";
import { routeFromPath } from "./routing";

const config = JSON.parse(readFileSync("vercel.json", "utf8"));
const routes: { source: string; destination: string }[] = config.rewrites.filter(
  (r: { destination: string }) => r.destination.startsWith("/api/seo-route/")
);
const expectedRoutes: Record<string, string> = {
  "/sitemap.xml": "/api/seo-route/sitemap.xml/_",
  "/zonas": "/api/seo-route/zonas/_",
  "/:city(comida-a-domicilio-[a-z0-9-]+)": "/api/seo-route/ciudad-url/:city",
  "/comida-a-domicilio/:slug": "/api/seo-route/comida-a-domicilio/:slug",
  "/pizza-a-domicilio/:slug": "/api/seo-route/pizza-a-domicilio/:slug",
  "/hamburguesas/:slug": "/api/seo-route/hamburguesas/:slug",
  "/kebab-a-domicilio/:slug": "/api/seo-route/kebab-a-domicilio/:slug",
  "/cocina/:category/:slug": "/api/seo-route/cocina~:category/:slug",
  "/restaurante/:slug": "/api/seo-route/restaurante/:slug",
  "/restaurantes/:slug": "/api/seo-route/restaurantes/:slug",
  "/restaurantes-a-domicilio-xativa": "/api/seo-route/comida-a-domicilio/xativa",
  "/pizza-a-domicilio-xativa": "/api/seo-route/historico~pizza-a-domicilio/xativa",
  "/hamburguesas-a-domicilio-xativa": "/api/seo-route/historico~hamburguesas/xativa",
  "/kebab-a-domicilio-xativa": "/api/seo-route/historico~kebab-a-domicilio/xativa",
  "/sushi-a-domicilio-xativa": "/api/seo-route/historico~cocina~sushi/xativa",
  "/comida-china-a-domicilio-xativa": "/api/seo-route/historico~cocina~comida-china/xativa",
};
const base = {
  isActive: true, onboardingStatus: "approved", availabilityStatus: "available",
  listingType: "official_partner", fulfillmentMode: "partner_delivery",
  menu: [{ id: "dish", name: "Plato", price: 10 }],
};
const rows = [
  { ...base, _id: "ali", slug: "alibaba-kebab-xativa", name: "Alibaba Kebab", locality: "Xàtiva", category: "Kebab" },
  { ...base, _id: "rooster", slug: "rooster-kebab-xativa", name: "Mr Rooster", locality: "Xàtiva", category: "Kebab" },
  { ...base, _id: "pizza", slug: "pizza-canals", name: "Pizza Canals", locality: "Canals", category: "Pizza" },
  { ...base, _id: "burger", slug: "burger-canals", name: "Burger Canals", locality: "Canals", category: "Hamburguesas" },
  { ...base, _id: "kebab", slug: "kebab-canals", name: "Kebab Canals", locality: "Canals", category: "Kebab" },
  { ...base, _id: "tacos", slug: "tacos-canals", name: "Tacos Canals", locality: "Canals", category: "Tacos" },
  { ...base, _id: "empty", slug: "empty-alberic", name: "Empty Alberic", locality: "Alberic", category: "Pizza", menu: [] },
  // Published identities observed in the public catalogue; menu is a fixture.
  { ...base, _id: "kazoku-xativa", slug: "kazoku-xativa-mwbj9yzr", name: "Kazoku Xàtiva", locality: "Xàtiva", category: "Japonesa" },
  { ...base, _id: "kazoku-algemesi", slug: "kazoku-algemesi-mwdjf1zd", name: "Kazoku Algemesí", locality: "Algemesí", category: "Japonesa" },
  { ...base, _id: "go-tacos", slug: "go-tacos-mxdfk0db-c7c253", name: "Go Tacos", locality: "Canals", category: "Tacos" },
  { ...base, _id: "eleven", slug: "eleven-burgers-xativa", name: "Eleven Burgers Xàtiva", locality: "Xàtiva", category: "Hamburguesas" },
  { ...base, _id: "kings", slug: "kings-tacos-xativa", name: "Kings Tacos Xàtiva", locality: "Xàtiva", category: "Tacos" },
];
const nativeFetch = globalThis.fetch;
const servers: Server[] = [];

// Model Vercel's rewrite match and the two possible runtime-visible pathnames.
// req.query is deliberately populated from visitor input, as Vercel Dev does.
function rewrittenPath(path: string): string | undefined {
  for (const { source, destination } of routes) {
    const names: string[] = [];
    const literal = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    let pattern = "";
    let offset = 0;
    for (const token of source.matchAll(/:([a-zA-Z]\w*)(?:\(([^)]+)\))?/g)) {
      pattern += literal(source.slice(offset, token.index));
      pattern += `(${token[2] || "[^/]+"})`;
      names.push(token[1]);
      offset = token.index! + token[0].length;
    }
    pattern += literal(source.slice(offset));
    const match = path.match(new RegExp(`^${pattern}/?$`));
    if (!match) continue;
    return names.reduce((result, name, i) => result.replace(`:${name}`, match[i + 1]), destination);
  }
  return path.startsWith("/api/seo-route/") ? path : undefined;
}

async function listen(rewritten: boolean): Promise<string> {
  const server = createServer((req, res) => {
    const [path, query = ""] = (req.url || "").split("?", 2);
    const destination = rewrittenPath(path);
    if (!destination) { res.writeHead(404); res.end(); return; }
    const params = new URLSearchParams(query);
    (req as IncomingMessage & { query: Record<string, string | string[]> }).query = {};
    for (const key of new Set(params.keys())) {
      const values = params.getAll(key);
      (req as IncomingMessage & { query: Record<string, string | string[]> }).query[key] = values.length === 1 ? values[0] : values;
    }
    if (rewritten) req.url = `${destination}${query ? `?${query}` : ""}`;
    void handler(req, res);
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  servers.push(server);
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("No TCP listener");
  return `http://127.0.0.1:${address.port}`;
}

async function listenRender(): Promise<string> {
  const app = express();
  registerSeoRoutes(app);
  // A stale filesystem/SPA phase must never handle any SEO namespace.
  app.use((_req, res) => { res.status(200).type("html").send("STALE_STATIC_XATIVA_OR_SPA"); });
  const server = createServer(app);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  servers.push(server);
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("No TCP listener");
  return `http://127.0.0.1:${address.port}`;
}

let origins: string[];
beforeAll(async () => {
  vi.stubGlobal("fetch", (async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input) === "https://api.pikidelivery.com/api/v1/catalog/restaurants") {
      return new Response(JSON.stringify({ restaurants: rows }), { status: 200 });
    }
    return nativeFetch(input, init);
  }) as typeof fetch);
  origins = [await listen(false), await listen(true), await listenRender()];
});
afterAll(async () => {
  await Promise.all(servers.map(server => new Promise<void>(resolve => server.close(() => resolve()))));
  vi.unstubAllGlobals();
});

const hostile = "?page=restaurant&slug=rooster-kebab-xativa&segment=cocina%2Fsushi&category=sushi&kind=restaurantes&slug=rooster-kebab-xativa";
const headers = { "x-matched-path": "/api/seo-route/restaurantes/rooster-kebab-xativa", "x-invoke-path": "/restaurantes/rooster-kebab-xativa", "x-original-url": "/restaurantes/rooster-kebab-xativa" };

describe("SEO route identity through rewrites and HTTP", () => {
  it("places all SEO identity in internal pathnames, never query parameters", () => {
    expect(Object.fromEntries(routes.map(r => [r.source, r.destination]))).toEqual(expectedRoutes);
    for (const { destination } of routes) expect(destination).not.toContain("?");
  });

  it("rewrites a complete city segment and validates the internal city identity", () => {
    const path = "/comida-a-domicilio-la-llosa-de-ranes";
    const internal = "/api/seo-route/ciudad-url/comida-a-domicilio-la-llosa-de-ranes";
    expect(rewrittenPath(path)).toBe(internal);
    expect(routeFromPath(`${internal}${hostile}`)).toEqual({ page: "city", slug: "la-llosa-de-ranes" });
    expect(routeFromPath("/api/seo-route/ciudad-url/xativa?slug=xativa")).toEqual({});
    expect(routeFromPath("/api/seo-route/ciudad-url/comida-a-domicilio-?slug=xativa")).toEqual({});
    expect(routeFromPath("/api/seo-route/ciudad-url/comida-a-domicilio-xativa%2Falgemesi")).toEqual({});
  });

  it("keeps sitemap XML and the directory despite page/slug/query/header collisions", async () => {
    for (const origin of origins) {
      const map = await nativeFetch(`${origin}/sitemap.xml?page=directory&kind=zonas&slug=_`, { headers });
      expect(map.status).toBe(200);
      expect(map.headers.get("content-type")).toMatch(/application\/xml/);
      expect(await map.text()).toContain("<urlset");
      const directory = await nativeFetch(`${origin}/zonas${hostile}`, { headers });
      expect(directory.status).toBe(200);
      const body = await directory.text();
      expect(body).toContain("<h1>Localidades y restaurantes</h1>");
      expect(body).toContain('rel="canonical" href="https://pikidelivery.com/zonas"');
    }
  });

  it("keeps the restaurant slug and canonical despite conflicting duplicate parameters", async () => {
    for (const origin of origins) {
      const response = await nativeFetch(`${origin}/restaurantes/alibaba-kebab-xativa${hostile}`, { headers });
      expect(response.status).toBe(200);
      const body = await response.text();
      expect(body).toContain("<h1>Alibaba Kebab</h1>");
      expect(body).toContain("Cómo pedir con PIKI");
      expect(body).toContain("Kebab en Xàtiva");
      expect(body).not.toContain("Mr Rooster");
      expect(body).toContain('rel="canonical" href="https://pikidelivery.com/restaurantes/alibaba-kebab-xativa"');
    }
  });

  it("declares the legacy Gandia partner landing as a permanent equivalent redirect", () => {
    expect(config.redirects).toEqual(expect.arrayContaining([
      { source: "/hazte-partner-gandia", destination: "/unete", permanent: true },
      { source: "/hazte-partner-gandia/", destination: "/unete", permanent: true },
    ]));
  });

  it("serves honest expansion capture pages as static files, never as catalogue rewrites", () => {
    const staticRewrites = new Map(config.rewrites.map((r: { source: string; destination: string }) => [r.source, r.destination]));
    for (const slug of ["comida-a-domicilio-alzira", "comida-a-domicilio-valencia", "comida-a-domicilio-albalat-de-la-ribera", "comida-a-domicilio-guadassuar", "comida-a-domicilio-polinya-de-xuquer", "hazte-partner-alzira", "hazte-partner-valencia", "trabajo-rider-alzira", "trabajo-rider-valencia"]) {
      expect(staticRewrites.get(`/${slug}`), slug).toBe(`/${slug}/index.html`);
      expect(staticRewrites.get(`/${slug}/`), slug).toBe(`/${slug}/index.html`);
    }
    // The generic city rewrite must stay catalogue-only: expansion slugs are
    // resolved by the exact static rewrites above, which Vercel matches first.
    expect(staticRewrites.get("/:city(comida-a-domicilio-[a-z0-9-]+)")).toBe("/api/seo-route/ciudad-url/:city");
  });

  it("keeps the RSS feed crawlable for subscribers but out of the index", () => {
    expect(config.headers).toEqual(expect.arrayContaining([
      { source: "/noticias/rss.xml", headers: [{ key: "X-Robots-Tag", value: "noindex, follow" }] },
    ]));
  });

  it("uses the decoded pathname rather than a colliding dynamic parameter on direct internal requests", async () => {
    for (const origin of origins) for (const path of [
      "/restaurantes/%61libaba-kebab-xativa",
      "/api/seo-route/restaurantes/%61libaba-kebab-xativa",
    ]) {
      const response = await nativeFetch(`${origin}${path}${hostile}`, { headers });
      expect(response.status, path).toBe(200);
      const body = await response.text();
      expect(body).toContain("<h1>Alibaba Kebab</h1>");
      expect(body).not.toContain("Mr Rooster");
      expect(body).toContain('rel="canonical" href="https://pikidelivery.com/restaurantes/alibaba-kebab-xativa"');
    }
  });

  it("preserves city, all category kinds and cocina identities", async () => {
    const cases = [
      ["/comida-a-domicilio-canals", "Comida a domicilio en Canals"],
      ["/comida-a-domicilio-xativa", "Comida a domicilio en Xàtiva"],
      ["/pizza-a-domicilio/canals", "Pizza en Canals"],
      ["/hamburguesas/canals", "Hamburguesas en Canals"],
      ["/kebab-a-domicilio/canals", "Kebab en Canals"],
      ["/kebab-a-domicilio-xativa", "Kebab en Xàtiva"],
      ["/cocina/tacos/canals", "Tacos en Canals"],
    ];
    for (const origin of origins) for (const [path, heading] of cases) {
      const response = await nativeFetch(`${origin}${path}${hostile}`, { headers });
      expect(response.status, path).toBe(200);
      const body = await response.text();
      expect(body, path).toContain(`<h1>${heading}</h1>`);
      expect(body, path).toContain(`rel="canonical" href="https://pikidelivery.com${path}"`);
    }
  });

  it("keeps redirects on the path-derived identity", async () => {
    for (const origin of origins) for (const [path, location] of [
      ["/restaurante/alibaba-kebab-xativa", "/restaurantes/alibaba-kebab-xativa"],
      ["/comida-a-domicilio/xativa", "/comida-a-domicilio-xativa"],
      ["/comida-a-domicilio/canals", "/comida-a-domicilio-canals"],
      ["/restaurantes-a-domicilio-xativa", "/comida-a-domicilio-xativa"],
      ["/kebab-a-domicilio/xativa", "/kebab-a-domicilio-xativa"],
    ]) {
      const response = await nativeFetch(`${origin}${path}${hostile}`, { redirect: "manual", headers });
      expect(response.status, path).toBe(308);
      expect(response.headers.get("location"), path).toBe(location);
    }
  });

  it("serves seven canonical restaurant graphs after the existing alias redirects", async () => {
    const cases = [
      ["kazoku-xativa", "kazoku-xativa-mwbj9yzr", "Kazoku Xàtiva"],
      ["kazoku-algemesi", "kazoku-algemesi-mwdjf1zd", "Kazoku Algemesí"],
      ["go-tacos-canals", "go-tacos-mxdfk0db-c7c253", "Go Tacos"],
      ["eleven-burgers-xativa", "eleven-burgers-xativa", "Eleven Burgers Xàtiva"],
      ["kings-tacos-xativa", "kings-tacos-xativa", "Kings Tacos Xàtiva"],
      ["mr-rooster-xativa", "rooster-kebab-xativa", "Mr Rooster"],
      ["alibaba-kebab-xativa", "alibaba-kebab-xativa", "Alibaba Kebab"],
    ];
    for (const origin of origins) for (const [alias, slug, name] of cases) {
      const redirect = await nativeFetch(`${origin}/restaurante/${alias}`, { redirect: "manual" });
      expect(redirect.status, alias).toBe(308);
      expect(redirect.headers.get("location"), alias).toBe(`/restaurantes/${slug}`);
      const response = await nativeFetch(`${origin}/restaurante/${alias}`);
      expect(response.status, alias).toBe(200);
      const body = await response.text();
      const canonical = `https://pikidelivery.com/restaurantes/${slug}`;
      expect(body, alias).toContain(`rel="canonical" href="${canonical}"`);
      const json = body.match(/<script type="application\/ld\+json">(.*?)<\/script>/)?.[1];
      expect(json, alias).toBeTruthy();
      const graph = JSON.parse(json!)["@graph"];
      const restaurant = graph.find((node: any) => Array.isArray(node["@type"]) && node["@type"].includes("Restaurant"));
      expect(restaurant, alias).toMatchObject({ "@type": ["Restaurant", "FoodEstablishment"], name, url: canonical, hasMenu: { "@type": "Menu" }, potentialAction: { "@type": "OrderAction", target: { "@type": "EntryPoint", urlTemplate: `https://pikidelivery.com/?restaurant=${slug}#restaurantes` } } });
      expect(body, alias).toContain(`href="/?restaurant=${slug}#restaurantes">Ver carta y pedir en PIKI</a>`);
      expect(restaurant.hasMenu.hasMenuSection[0].hasMenuItem[0]).toMatchObject({ name: "Plato", offers: { price: "10.00", priceCurrency: "EUR" } });
      expect(graph.some((node: any) => node["@type"] === "FAQPage"), alias).toBe(true);
      expect(graph.find((node: any) => node["@type"] === "BreadcrumbList").itemListElement.at(-1).item, alias).toBe(canonical);
    }
  });

  it("lists only indexable canonical catalogue pages and retains alias redirects", async () => {
    for (const origin of origins) {
      const response = await nativeFetch(`${origin}/sitemap.xml`);
      expect(response.status).toBe(200);
      const xml = await response.text();
      const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
      expect(new Set(urls).size).toBe(urls.length);
      expect(urls.some(url => url.includes("/restaurante/"))).toBe(false);
      for (const city of ["xativa", "algemesi", "canals"]) expect(urls).toContain(`https://pikidelivery.com/comida-a-domicilio-${city}`);
      // Expansion capture pages are static files (see vercel.json), not
      // catalogue-backed SSR pages, so they are not fetched through the handler.
      const expansionStatic = new Set(["comida-a-domicilio-alzira", "comida-a-domicilio-valencia", "comida-a-domicilio-albalat-de-la-ribera", "comida-a-domicilio-guadassuar", "comida-a-domicilio-polinya-de-xuquer", "hazte-partner-alzira", "hazte-partner-valencia", "trabajo-rider-alzira", "trabajo-rider-valencia"]);
      for (const slug of expansionStatic) expect(urls).toContain(`https://pikidelivery.com/${slug}`);
      const catalogueUrls = urls.filter(url => /^https:\/\/pikidelivery\.com\/(?:zonas$|comida-a-domicilio-|pizza-a-domicilio|hamburguesas|kebab-a-domicilio|sushi-a-domicilio-|comida-china-a-domicilio-|cocina\/|restaurantes\/)/.test(url) && !expansionStatic.has(new URL(url).pathname.slice(1)));
      for (const canonical of catalogueUrls) {
        const path = new URL(canonical).pathname;
        const page = await nativeFetch(`${origin}${path}`, { redirect: "manual" });
        expect(page.status, path).toBe(200);
        expect(page.headers.get("x-robots-tag") ?? "", path).not.toMatch(/noindex/i);
        const html = await page.text();
        expect(html, path).toContain(`rel="canonical" href="${canonical}"`);
        expect(html, path).not.toContain('<meta name="robots" content="noindex');
      }
    }
  });

  it("handles trailing slashes, HEAD, rejected methods and malformed path components", async () => {
    for (const origin of origins) {
      const slash = await nativeFetch(`${origin}/restaurantes/alibaba-kebab-xativa/${hostile}`, { headers });
      expect(slash.status).toBe(200);
      expect(await slash.text()).toContain("<h1>Alibaba Kebab</h1>");
      const head = await nativeFetch(`${origin}/sitemap.xml?page=directory`, { method: "HEAD" });
      expect(head.status).toBe(200);
      expect(head.headers.get("content-type")).toMatch(/application\/xml/);
      expect(await head.text()).toBe("");
      const post = await nativeFetch(`${origin}/sitemap.xml?page=directory`, { method: "POST" });
      expect(post.status).toBe(405);
      expect(post.headers.get("allow")).toBe("GET, HEAD");
      for (const path of ["/restaurantes/alibaba%2Frooster", "/restaurantes/%ZZ", "/cocina/tacos%2Fsushi/canals", "/api/seo-route/restaurantes/alibaba%2Frooster"]) {
        const bad = await nativeFetch(`${origin}${path}${hostile}`, { headers });
        expect(bad.status, path).toBe(404);
        expect(bad.headers.get("x-robots-tag"), path).toContain("noindex");
      }
    }
  });

  it("never lets direct internal URLs or unknown slugs use query identity", async () => {
    for (const origin of origins) for (const path of [
      "/api/seo-route/restaurantes/inexistente",
      "/restaurantes/inexistente",
      "/comida-a-domicilio-inexistente",
      "/api/seo-route/desconocido/alibaba-kebab-xativa",
    ]) {
      const response = await nativeFetch(`${origin}${path}${hostile}`, { headers });
      expect(response.status, path).toBe(404);
      expect(await response.text()).not.toContain("Mr Rooster");
    }
  });

  it("serves identical HTML/XML/noindex on Vercel original/rewrite and Render before static fallback", async () => {
    for (const path of ["/sitemap.xml", "/zonas", "/comida-a-domicilio-xativa", "/comida-a-domicilio-canals", "/cocina/tacos/canals", "/kebab-a-domicilio-xativa", "/restaurantes/alibaba-kebab-xativa", "/comida-a-domicilio-alberic", "/restaurantes/empty-alberic", "/pizza-a-domicilio/alberic"]) {
      const responses = await Promise.all(origins.map(origin => nativeFetch(`${origin}${path}${hostile}`, { headers })));
      const bodies = await Promise.all(responses.map(response => response.text()));
      expect(new Set(bodies).size, path).toBe(1);
      expect(bodies[0], path).not.toContain("STALE_STATIC");
      expect(bodies[0], path).not.toContain("BIENVENIDA");
      for (const response of responses) expect(response.status, path).toBe(200);
      if (path.includes("alberic")) for (const response of responses) expect(response.headers.get("x-robots-tag"), path).toContain("noindex");
      if (path === "/sitemap.xml") expect(bodies[0]).not.toMatch(/empty-alberic|comida-a-domicilio-alberic|pizza-a-domicilio\/alberic/);
    }
  });
});
