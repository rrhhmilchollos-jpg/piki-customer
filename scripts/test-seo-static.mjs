import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fixture = fs.mkdtempSync(path.join(os.tmpdir(), "piki-seo-static-"));

function copy(source, destination) {
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(source, destination);
}

function assertMeta(html, attribute, key, expected) {
  const tags = [...html.matchAll(new RegExp(`<meta\\s+${attribute}="${key}"\\s+content="([^"]*)"\\s*\\/?>`, "gi"))];
  assert.equal(tags.length, 1, `expected exactly one ${key} tag`);
  assert.equal(tags[0][1], expected, `unexpected ${key} content`);
}

try {
  copy(path.join(projectRoot, "shared", "blog-posts.json"), path.join(fixture, "shared", "blog-posts.json"));
  copy(path.join(projectRoot, "client", "index.html"), path.join(fixture, "dist", "public", "index.html"));
  // Simulate output left by earlier phases/builds; work only in this fixture.
  fs.writeFileSync(path.join(fixture, "dist", "public", "sitemap.xml"), "stale");
  fs.mkdirSync(path.join(fixture, "dist", "public", "comida-a-domicilio-xativa"), { recursive: true });
  fs.writeFileSync(path.join(fixture, "dist", "public", "comida-a-domicilio-xativa", "index.html"), "stale");
  fs.mkdirSync(path.join(fixture, "dist", "public", "restaurantes", "old"), { recursive: true });
  fs.writeFileSync(path.join(fixture, "dist", "public", "restaurantes", "old", "index.html"), "stale");
  const historical = ["comida-a-domicilio-xativa", "restaurantes-a-domicilio-xativa", "pizza-a-domicilio-xativa", "hamburguesas-a-domicilio-xativa", "sushi-a-domicilio-xativa", "kebab-a-domicilio-xativa", "comida-china-a-domicilio-xativa"];
  const dynamicPaths = [...historical, "comida-a-domicilio-canals", "comida-a-domicilio-algemesi", "comida-a-domicilio-ciudad-nueva", "zonas", "restaurantes", "restaurante", "pizza-a-domicilio", "hamburguesas", "kebab-a-domicilio", "cocina"];
  for (const directory of ["dist/public", "client/public"]) {
    fs.mkdirSync(path.join(fixture, directory), { recursive: true });
    fs.writeFileSync(path.join(fixture, directory, "sitemap.xml"), "stale");
    for (const route of dynamicPaths) {
      fs.mkdirSync(path.join(fixture, directory, route), { recursive: true });
      fs.writeFileSync(path.join(fixture, directory, route, "index.html"), "STALE_INDEXABLE_CATALOGUE");
    }
  }

  execFileSync(process.execPath, [path.join(projectRoot, "scripts", "generate-seo-static.mjs")], {
    cwd: fixture,
    env: { ...process.env, PIKI_SEO_ROOT: fixture, PIKI_SEO_NOW: "2026-10-10T00:00:00.000Z" },
    stdio: "pipe",
  });

  const read = (relative) => fs.readFileSync(path.join(fixture, "dist", "public", relative), "utf8");
  const index = read("noticias/index.html");
  const article = read("noticias/solicitudes-riders-partners-unete/index.html");
  const guide = read("noticias/comprobar-cobertura-xativa/index.html");
  const newsSitemap = read("news-sitemap.xml");
  const rss = read("noticias/rss.xml");
  const home = read("index.html");
  const llms = read("llms.txt");
  const join = read("unete/index.html");
  const coverage = read("cobertura/index.html");

  assert.match(index, /Noticias, ideas y buen rollo/);
  assert.match(index, /piki-mascot\.png/);
  assert.match(article, /<link rel="canonical" href="https:\/\/pikidelivery\.com\/noticias\/solicitudes-riders-partners-unete">/);
  assert.match(article, /<meta property="og:type" content="article">/);
  assert.match(article, /<meta name="twitter:card" content="summary_large_image">/);
  assert.match(article, /"BlogPosting"/);
  assert.match(article, /"author":\{"@type":"Organization","name":"Equipo PIKI"\}/);
  assert.match(article, /2026-10-09T00:00:00\+00:00/);
  assert.match(article, /Descubre el secreto mejor guardado de PIKI/);
  assert.match(article, /2026-11-12T00:00:00\+00:00/);
  assert.match(article, /href="\/unete#partners"/);
  assert.match(article, /no crea un contrato ni activa pedidos o reparto/);
  assert.match(guide, /Cómo comprobar la cobertura de PIKI en Xàtiva/);
  for (const directory of ["dist/public", "client/public"]) for (const forbidden of ["sitemap.xml", ...dynamicPaths]) assert.equal(fs.existsSync(path.join(fixture, directory, forbidden)), false, `${directory}/${forbidden} must not shadow dynamic SSR/noindex`);
  assert.match(rss, /<title>Noticias PIKI<\/title>/);
  assert.match(rss, /Equipo PIKI/);
  assert.match(newsSitemap, /solicitudes-riders-partners-unete/);
  assert.doesNotMatch(newsSitemap, /comprobar-cobertura-xativa/);
  assert.doesNotMatch(newsSitemap, /actualizacion-web-y-nativa/);
  assert.equal((newsSitemap.match(/<news:news>/g) || []).length, 1);
  assert.match(home, /Tus restaurantes favoritos de/);
  assert.match(home, /sin pagar de más/);
  // Home copy belongs to its editorial source; this generator must not force
  // an unverified welcome benefit back into the preserved application template.
  assert.doesNotMatch(home, /Antojos con nombre propio|La cena empieza aquí|home-partner-card/);
  assert.doesNotMatch(home, /PIKI no es un simple directorio de restaurantes/);
  assert.doesNotMatch(home, /Una app de delivery con operación propia/);
  const howItWorks = read("como-funciona/index.html");
  assert.match(howItWorks, /PIKI no es un simple directorio de restaurantes/);
  assert.match(howItWorks, /<h1>Cómo funciona PIKI<\/h1>/);
  assert.match(howItWorks, /id="app"/);
  assertMeta(howItWorks, "property", "og:url", "https://pikidelivery.com/como-funciona");
  assert.match(home, /burger-hero\.webp/);
  assert.match(home, /Foto ilustrativa/);
  assert.match(home, /¿Por qué pedir en PIKI/);
  assert.match(home, /Comprueba envío con tu dirección/);
  assertMeta(home, "property", "og:image", "https://pikidelivery.com/images/home/burger-hero.webp");
  assert.match(home, /BIENVENIDA está retirada/);
  assert.match(home, /Xàtiva, Algemesí y Canals/);
  assert.match(home, /href="\/restaurantes\/go-tacos-mxdfk0db-c7c253"/);
  assert.match(home, /href="\/comida-a-domicilio-xativa"/);
  assert.match(home, /href="\/comida-a-domicilio-algemesi"/);
  assert.match(home, /href="\/comida-a-domicilio-canals"/);
  assert.match(home, /href="\/legal\/politica-privacidad"/);
  assert.doesNotMatch(home, /href="\/legal\/privacidad"/);
  assert.doesNotMatch(home, /Usa el código BIENVENIDA|Introduce BIENVENIDA/);
  for (const name of ["Kazoku Xàtiva", "Eleven Burgers", "Kings Tacos", "Mr Rooster", "Alibaba Kebab", "Kazoku Algemesí"]) assert.doesNotMatch(home, new RegExp(name));
  for (const category of ["burgers", "sushi", "tacos", "pizza", "kebab"]) assert.ok(home.includes(`/?category=${category}#restaurantes`));
  assert.match(home, /href="\/unete-como-restaurante"/);
  assert.match(home, /href="\/repartidores"/);
  assert.match(home, /Solo cuentan los descuentos confirmados en el resumen del pedido/);
  assert.doesNotMatch(home, /BIENVENIDA ofrece 5 €|en tu puerta en 30 min/);
  assert.doesNotMatch(home, /<form[^>]*seo-address|name="address"|en tu puerta en 30 min|más baratos que en Glovo/i);
  assert.doesNotMatch(home, /las solicitudes de partners y riders se revisan una a una/);
  assert.match(llms, /plataforma integral de reparto a domicilio/);
  assert.match(llms, /supera los 20 €/);
  assert.match(llms, /10 %/);
  assert.doesNotMatch(llms, /3,99 €/);
  assert.match(llms, /comida-a-domicilio-alzira/);
  assert.match(llms, /todavía no reparte en Alzira/);
  assert.match(llms, /comida-a-domicilio-valencia/);
  assert.match(llms, /comida-a-domicilio-albalat-de-la-ribera/);
  assert.match(llms, /hub de Algemesí/);
  assert.match(llms, /flota propia de riders/i);
  assert.doesNotMatch(llms, /\/restaurante\//);
  assert.doesNotMatch(llms, /Restaurantes y comida a domicilio en Xàtiva y La Costera/);
  assert.equal(home, fs.readFileSync(path.join(projectRoot, "client", "index.html"), "utf8"), "the SEO generator must not modify the home template");
  assert.doesNotMatch(home, /"@type": "GeoCircle"/);
  assert.match(home, /"name": "Canals"/);
  assert.match(join, /<link rel="canonical" href="https:\/\/pikidelivery\.com\/unete" \/>/);
  const joinTitle = "Únete a PIKI | Solicitudes de partners y riders en España";
  const joinDescription = "Partners, restaurantes, comercios y personas interesadas en repartir desde España pueden enviar una solicitud inicial a PIKI.";
  const joinImage = "https://pikidelivery.com/piki-mascot.png";
  const joinImageAlt = "La mascota de PIKI en una moto amarilla de reparto";
  assert.match(join, /<title>Únete a PIKI \| Solicitudes de partners y riders en España<\/title>/);
  assertMeta(join, "name", "description", joinDescription);
  assertMeta(join, "property", "og:type", "website");
  assertMeta(join, "property", "og:title", joinTitle);
  assertMeta(join, "property", "og:description", joinDescription);
  assertMeta(join, "property", "og:url", "https://pikidelivery.com/unete");
  assertMeta(join, "property", "og:image", joinImage);
  assertMeta(join, "property", "og:image:alt", joinImageAlt);
  assertMeta(join, "name", "twitter:card", "summary_large_image");
  assertMeta(join, "name", "twitter:title", joinTitle);
  assertMeta(join, "name", "twitter:description", joinDescription);
  assertMeta(join, "name", "twitter:image", joinImage);
  assertMeta(join, "name", "twitter:image:alt", joinImageAlt);
  assert.match(join, /<h1>Solicitudes de partners y riders en España<\/h1>/);
  assert.match(join, /La captación de solicitudes desde España no anuncia reparto nacional/);
  assert.match(coverage, /operación actual en La Costera/);
  assert.match(coverage, /href="\/zonas"/);
  for (const slug of ["comida-a-domicilio-alzira", "comida-a-domicilio-valencia", "comida-a-domicilio-albalat-de-la-ribera", "comida-a-domicilio-guadassuar", "comida-a-domicilio-polinya-de-xuquer", "hazte-partner-alzira", "hazte-partner-valencia", "trabajo-rider-alzira", "trabajo-rider-valencia"]) {
    const html = read(`${slug}/index.html`);
    assert.match(html, /rel="canonical"/, `${slug} must have a canonical`);
    assert.match(html, /property="og:title"/, `${slug} must have og:title`);
    assert.doesNotMatch(html, /3,99 €/, `${slug} must not publish the retired fixed fee`);
  }
  assert.match(read("comida-a-domicilio-alzira/index.html"), /todavía no reparte en Alzira/);
  assert.match(read("comida-a-domicilio-valencia/index.html"), /todavía no reparte en València/);
  for (const [slug, code] of [["comida-a-domicilio-alzira", "46017"], ["comida-a-domicilio-valencia", "46250"]]) {
    const html = read(`${slug}/index.html`);
    assert.match(html, /id="piki-waitlist-form"/, `${slug} must render the consumer waitlist form`);
    assert.match(html, new RegExp(`data-locality-code="${code}"`), `${slug} must carry its official locality code`);
    assert.match(html, /api\/v1\/public\/consumer-waitlist/, `${slug} must post to the consumer waitlist endpoint`);
    assert.match(html, /name="marketingConsent"/, `${slug} must require explicit marketing consent`);
  }
  assert.doesNotMatch(read("comida-a-domicilio-albalat-de-la-ribera/index.html"), /piki-waitlist-form/, "covered neighbour pages must not render the waitlist form");
  assert.match(read("comida-a-domicilio-albalat-de-la-ribera/index.html"), /desde su hub de Algemesí/);
  assertMeta(coverage, "property", "og:title", "Cobertura PIKI Delivery en La Costera | Tu dirección");
  assertMeta(coverage, "property", "og:url", "https://pikidelivery.com/cobertura");
  assertMeta(coverage, "property", "og:image", "https://pikidelivery.com/piki-hero.webp");
  assertMeta(coverage, "name", "twitter:title", "Cobertura PIKI Delivery en La Costera | Tu dirección");
  for (const slug of ["comida-para-recoger-xativa", "trabajo-rider-xativa", "hazte-partner-xativa", "cobertura"]) {
    const html = read(`${slug}/index.html`);
    const title = html.match(/<title>([^<]+)<\/title>/)?.[1];
    const description = html.match(/<meta name="description" content="([^"]*)"\s*\/?>/)?.[1];
    assert.ok(title && description, `${slug} must have a title and description`);
    assertMeta(html, "property", "og:title", title);
    assertMeta(html, "property", "og:description", description);
    assertMeta(html, "property", "og:url", `https://pikidelivery.com/${slug}`);
    assertMeta(html, "property", "og:image", "https://pikidelivery.com/piki-hero.webp");
    assertMeta(html, "name", "twitter:title", title);
    assertMeta(html, "name", "twitter:description", description);
  }
  const socialTags = (html) => [...html.matchAll(/<meta\s+(?:name|property)="(?:og|twitter):[^"]*"[^>]*>/gi)].map(([tag]) => tag);
  for (const slug of ["piki-club"]) {
    assert.deepEqual(socialTags(read(`${slug}/index.html`)), socialTags(home), `${slug} social metadata must remain unchanged`);
  }
  assert.match(read("robots.txt"), /Sitemap: https:\/\/pikidelivery\.com\/sitemap\.xml/);

  // Expiry/verification cannot be frozen into catalogue pages by a release.
  execFileSync(process.execPath, [path.join(projectRoot, "scripts", "generate-seo-static.mjs")], { cwd: fixture, env: { ...process.env, PIKI_SEO_ROOT: fixture, PIKI_SEO_NOW: "2027-01-01T00:00:00+01:00" }, stdio: "pipe" });
  for (const forbidden of ["sitemap.xml", ...dynamicPaths]) assert.equal(fs.existsSync(path.join(fixture, "dist/public", forbidden)), false);
  assert.equal(read("index.html"), home, "initial Home must remain a timeless, no-amount fallback after expiry");
  assert.doesNotMatch(read("index.html"), /5 €|envío gratis en tu primer pedido/i);
  // The live fee rule (free delivery over 20 €, service fee always) is current catalogue
  // policy, not the retired welcome promo, so it may appear in JSON-LD.
  assert.match(read("index.html"), /supera los 20 €/);

  console.log("SEO static generator checks passed.");
} finally {
  fs.rmSync(fixture, { recursive: true, force: true });
}
