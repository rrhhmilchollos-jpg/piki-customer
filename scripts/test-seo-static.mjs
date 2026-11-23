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
  const historical = [
    ["comida-a-domicilio-xativa", "Comida a domicilio en Xàtiva"],
    ["restaurantes-a-domicilio-xativa", "Restaurantes a domicilio en Xàtiva"],
    ["pizza-a-domicilio-xativa", "Pizza para llevar y a domicilio en Xàtiva"],
    ["hamburguesas-a-domicilio-xativa", "Hamburguesas a domicilio en Xàtiva"],
    ["sushi-a-domicilio-xativa", "Sushi a domicilio en Xàtiva"],
    ["kebab-a-domicilio-xativa", "Kebab a domicilio en Xàtiva"],
    ["comida-china-a-domicilio-xativa", "Comida china a domicilio en Xàtiva"],
  ];
  for (const [slug, heading] of historical) {
    const html = read(`${slug}/index.html`);
    assert.ok(html.includes(`<h1>${heading}</h1>`), `${slug} preserves its intent and useful content`);
    assert.ok(html.includes(`<link rel="canonical" href="https://pikidelivery.com/${slug}">`));
    assert.match(html, /<meta name="robots" content="index,follow/);
    assert.doesNotMatch(html, /<meta name="robots" content="noindex/);
    assert.doesNotMatch(html, /Ahora mismo no hay fichas individuales/);
  }
  for (const slug of ["pizza", "hamburguesas", "sushi", "kebab", "comida-china"]) {
    const html = read(`${slug}-a-domicilio-xativa/index.html`);
    assert.match(html, /Esta página no garantiza que haya comercios o productos disponibles/);
    assert.match(html, /Consultar si hay/);
  }
  assert.match(read("restaurantes-a-domicilio-xativa/index.html"), /<a href="\/zonas">Explorar localidades y fichas<\/a>/);
  for (const forbidden of ["sitemap.xml", "restaurantes"]) {
    assert.equal(fs.existsSync(path.join(fixture, "dist", "public", forbidden)), false, `${forbidden} must not shadow serverless routes`);
  }
  assert.match(rss, /<title>Noticias PIKI<\/title>/);
  assert.match(rss, /Equipo PIKI/);
  assert.match(newsSitemap, /solicitudes-riders-partners-unete/);
  assert.doesNotMatch(newsSitemap, /comprobar-cobertura-xativa/);
  assert.doesNotMatch(newsSitemap, /actualizacion-web-y-nativa/);
  assert.equal((newsSitemap.match(/<news:news>/g) || []).length, 1);
  assert.match(home, /Tus restaurantes favoritos de Xàtiva y La Costera en tu puerta en 30 min/);
  assert.match(home, /Promoción BIENVENIDA/);
  assert.match(home, /Kazoku Xàtiva/);
  assert.match(home, /confirma la dirección durante el checkout/);
  assert.doesNotMatch(home, /<form[^>]*seo-address|name="address"|¿Dónde te lo llevamos\?|Escribe tu dirección y te mostramos|Comprobamos la cobertura con tu dirección/i);
  assert.doesNotMatch(home, /las solicitudes de partners y riders se revisan una a una/);
  assert.match(llms, /Explora restaurantes de Xàtiva y La Costera sin dirección previa/);
  assert.doesNotMatch(llms, /disponibles según la dirección introducida por el cliente/);
  assert.equal(home, fs.readFileSync(path.join(projectRoot, "client", "index.html"), "utf8"), "the SEO generator must not modify the home template");
  assert.doesNotMatch(home, /"@type": "GeoCircle"/);
  assert.doesNotMatch(home, /"name": "Canals"/);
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
  assertMeta(coverage, "property", "og:title", "Cobertura de PIKI Delivery en La Costera | Comprueba tu dirección");
  assertMeta(coverage, "property", "og:url", "https://pikidelivery.com/cobertura");
  assertMeta(coverage, "property", "og:image", "https://pikidelivery.com/piki-hero.webp");
  assertMeta(coverage, "name", "twitter:title", "Cobertura de PIKI Delivery en La Costera | Comprueba tu dirección");
  for (const slug of [...historical.map(([slug]) => slug), "comida-para-recoger-xativa", "trabajo-rider-xativa", "hazte-partner-xativa", "cobertura"]) {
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
  for (const slug of ["riders", "partners", "admin", "piki-club"]) {
    assert.deepEqual(socialTags(read(`${slug}/index.html`)), socialTags(home), `${slug} social metadata must remain unchanged`);
  }
  assert.match(read("robots.txt"), /Sitemap: https:\/\/pikidelivery\.com\/sitemap\.xml/);

  console.log("SEO static generator checks passed.");
} finally {
  fs.rmSync(fixture, { recursive: true, force: true });
}
