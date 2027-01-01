import { isPublishedCustomerPartner } from "../../shared/customerPartnerPublication.js";
import blog from "../../shared/blog-posts.json" with { type: "json" };
import { mapPublicCatalogueRestaurant } from "../publicCatalogAdapter.js";
import type { MenuItem } from "../catalog.js";
import { getCitySeoMetadata, getRestaurantSeoTitle, WELCOME_SEO_VERIFIED } from "../../shared/seoEditorial.js";

const ORIGIN = "https://pikidelivery.com";
const CATALOG = "https://api.pikidelivery.com/api/v1/catalog/restaurants";
// Covers both response headers and body consumption; leave room for rendering
// within the configured Vercel Function duration (verify it in the deployment).
const CATALOG_TIMEOUT_MS = 12_000;
// These responses contain only anonymous public catalogue data. A previously
// published entry may remain visible briefly after it is removed at the origin.
const PUBLIC_CDN_CACHE = "public, s-maxage=60, stale-if-error=60";
const HIDDEN_SLUGS = new Set(["la-papa-king-mudk72i5", "nakama-sushi-xativa"]);
const HIDDEN_NAMES = new Set(["la papa king", "nakama sushi xàtiva"]);
// Catalogue-dependent pages are added separately only while indexable.
const STATIC_PATHS = ["/", "/como-funciona", "/comida-para-recoger-xativa", "/trabajo-rider-xativa", "/hazte-partner-xativa", "/cobertura", "/unete", "/unete-como-restaurante", "/repartidores", "/noticias", "/noticias/politica-editorial", "/noticias/autoria-y-transparencia", "/legal/politica-privacidad", "/legal/terminos", "/legal/cookies", "/legal/eliminacion-cuenta"];
// Honest expansion/capture pages: static informational content only. They are
// not catalogue-backed delivery pages and must never claim delivery coverage.
const EXPANSION_PATHS = ["/comida-a-domicilio-alzira", "/comida-a-domicilio-valencia", "/comida-a-domicilio-albalat-de-la-ribera", "/comida-a-domicilio-guadassuar", "/comida-a-domicilio-polinya-de-xuquer", "/hazte-partner-alzira", "/hazte-partner-valencia", "/trabajo-rider-alzira", "/trabajo-rider-valencia"];
const SAFE_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
type RecordValue = Record<string, unknown>;
type Restaurant = { slug: string; name: string; locality: string; localitySlug: string; localityCode: string; province: string; provinceCode: string; address: string; cuisine: string; category: string; menu: MenuItem[]; partnerDelivery: boolean; welcomeDeliveryPossible: boolean };
type Category = { segment: string; label: string; restaurants: Restaurant[] };
type Locality = { slug: string; name: string; restaurants: Restaurant[]; categories: Category[] };
type Catalogue = { restaurants: Restaurant[]; localities: Locality[] };
export type SeoResult = { status: number; headers: Record<string, string>; body: string };

function record(value: unknown): value is RecordValue { return !!value && typeof value === "object" && !Array.isArray(value); }
function text(value: unknown, max = 160): string { return typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max) : ""; }
function slugify(value: string): string { return value.toLocaleLowerCase("es").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 100).replace(/-+$/, ""); }
function escape(value: string): string { return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"); }
function json(value: unknown): string { return JSON.stringify(value).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029"); }
function absolute(path: string): string { return ORIGIN + path; }
// Preserve the pre-existing canonical restaurant namespace and Xàtiva landings.
function restaurantPath(r: Restaurant): string { return `/restaurantes/${r.slug}`; }
function restaurantAliasPath(r: Restaurant): string {
  const nameSlug = slugify(r.name);
  const localitySlug = slugify(r.locality);
  const alias = nameSlug.endsWith(`-${localitySlug}`) ? nameSlug : `${nameSlug}-${localitySlug}`;
  return `/restaurante/${alias}`;
}
function cityPath(l: Locality): string { return `/comida-a-domicilio-${l.slug}`; }
const HISTORIC_CATEGORIES: Record<string, string> = {
  "pizza-a-domicilio": "/pizza-a-domicilio-xativa", "hamburguesas": "/hamburguesas-a-domicilio-xativa",
  "kebab-a-domicilio": "/kebab-a-domicilio-xativa", "cocina/sushi": "/sushi-a-domicilio-xativa",
  "cocina/comida-china": "/comida-china-a-domicilio-xativa",
};
function categoryPath(l: Locality, c: Category): string { return (l.slug === "xativa" && HISTORIC_CATEGORIES[c.segment]) || `/${c.segment}/${l.slug}`; }
function categoryDefinition(r: Restaurant): { segment: string; label: string } | null {
  const label = r.category && !/^restaurante$/i.test(r.category) ? r.category : r.cuisine;
  if (!label) return null;
  const s = slugify(label);
  if (!s || !SAFE_SLUG.test(s)) return null;
  // Aliases are used only for explicit catalogue categories, never guessed from dishes.
  if (["pizza", "pizzas", "pizzeria", "pizzerias"].includes(s)) return { segment: "pizza-a-domicilio", label };
  if (["hamburguesa", "hamburguesas", "hamburgueseria", "hamburgueserias"].includes(s)) return { segment: "hamburguesas", label };
  if (["kebab", "kebabs"].includes(s)) return { segment: "kebab-a-domicilio", label };
  return { segment: `cocina/${s}`, label };
}

export function parseCatalogue(payload: unknown): Catalogue {
  const rows = Array.isArray(payload) ? payload : record(payload) && Array.isArray(payload.restaurants) ? payload.restaurants : record(payload) && record(payload.data) && Array.isArray(payload.data.restaurants) ? payload.data.restaurants : null;
  if (!rows) throw new Error("Formato de catálogo público inválido");
  if (rows.some(row => !record(row))) throw new Error("Registro de catálogo público inválido");
  const mapped: Restaurant[] = [];
  for (const raw of rows) {
    if (!record(raw)) throw new Error("Registro de catálogo público inválido");
    // Explicitly non-public businesses never create a page, even with a bad menu.
    if (raw.internalDemo === true || raw.isPublic === false || raw.public === false || raw.isPrivate === true || raw.private === true || raw.isPublished === false || raw.published === false || raw.visibility === "private" || raw.isActive === false || (typeof raw.onboardingStatus === "string" && raw.onboardingStatus !== "approved") || (typeof raw.availabilityStatus === "string" && raw.availabilityStatus !== "available") || raw.fulfillmentMode === "assisted_purchase" || (raw.listingType !== undefined && raw.listingType !== "official_partner" && raw.listingType !== "restaurant")) continue;
    const originalSlug = text(raw.slug, 160).toLowerCase();
    const name = text(raw.name);
    if (HIDDEN_SLUGS.has(originalSlug) || HIDDEN_NAMES.has(name.toLocaleLowerCase("es-ES")) || ["kfc-xativa-test", "partner-test"].includes(originalSlug)) continue;
    // The public catalogue endpoint already applies the publication gate but
    // intentionally omits internal lifecycle fields such as onboardingStatus.
    // Honour those fields when the endpoint exposes them; otherwise treat the
    // endpoint's public contract as the publication assertion. Substitute only
    // for this identity check: an empty/absent/non-array menu is not a veto.
    if (!isPublishedCustomerPartner({ ...raw, onboardingStatus: raw.onboardingStatus ?? "approved", menu: [null] })) throw new Error("Estado de publicación incompleto");
    if (typeof raw.slug !== "string" || raw.slug.trim().length > 160) throw new Error("Slug de catálogo inválido");
    const slug = text(raw.slug, 160).toLowerCase();
    const locality = text(raw.locality);
    const localitySlug = slugify(locality);
    // Some legacy/assisted records can be returned by the public catalogue
    // endpoint without a public locality yet. They are not indexable, but
    // must not take down every valid locality page or the sitemap.
    if (!localitySlug) continue;
    if (!SAFE_SLUG.test(slug) || !name || !text(raw.id ?? raw._id, 80)) throw new Error("Identidad de catálogo incompleta");
    // A missing/non-list menu means no publishable products, not an absent
    // business. But malformed entries in an actual list signal partial failure.
    if (Array.isArray(raw.menu) && raw.menu.some(item => !record(item) || (item.available !== false && item.orderable !== false && item.requestOnly !== true && (!text(item.id, 80) || !text(item.name) || typeof item.price !== "number" || !Number.isFinite(item.price) || item.price < 0)))) throw new Error("Producto de catálogo inválido");
    const customer = mapPublicCatalogueRestaurant(raw);
    if (!customer) throw new Error("Identidad de catálogo inválida");
    const menu = customer.menu.filter(item => !item.requestOnly && item.available !== false && item.orderable !== false).slice(0, 100);
    // A zero public delivery tariff cannot support the combined welcome offer.
    // An absent tariff is not a quote; the visible conditions require validation.
    const welcomeDeliveryPossible = customer.fee === undefined || customer.fee > 0;
    mapped.push({ slug, name, locality, localitySlug, localityCode: text(raw.localityCode, 5), province: text(raw.province), provinceCode: text(raw.provinceCode, 2), address: text(raw.address, 280), cuisine: text(raw.cuisine), category: text(raw.category), menu, partnerDelivery: raw.fulfillmentMode === "partner_delivery", welcomeDeliveryPossible });
  }
  // A repeated slug cannot safely identify one business; do not serve an
  // incomplete but apparently successful sitemap during catalogue corruption.
  const counts = new Map<string, number>();
  mapped.forEach(r => counts.set(r.slug, (counts.get(r.slug) || 0) + 1));
  if (Array.from(counts.values()).some(count => count > 1)) throw new Error("Slug de catálogo duplicado");
  const unique = mapped;
  const byCity = new Map<string, Restaurant[]>();
  unique.forEach(r => byCity.set(r.localitySlug, [...(byCity.get(r.localitySlug) || []), r]));
  const localities: Locality[] = [];
  for (const [slug, restaurants] of Array.from(byCity.entries())) {
    // Avoid merging distinct municipalities that normalize to the same slug.
    const localityCodes = new Set(restaurants.map(r => r.localityCode).filter(Boolean));
    const provinceCodes = new Set(restaurants.map(r => r.provinceCode).filter(Boolean));
    const provinces = new Set(restaurants.map(r => slugify(r.province)).filter(Boolean));
    if (localityCodes.size > 1 || provinceCodes.size > 1 || provinces.size > 1) throw new Error("Localidades homónimas sin slug inequívoco");
    restaurants.sort((a, b) => a.name.localeCompare(b.name, "es"));
    const categories = new Map<string, Category>();
    for (const r of restaurants) {
      const def = categoryDefinition(r);
      if (!def) continue;
      const group = categories.get(def.segment) || { ...def, restaurants: [] };
      group.restaurants.push(r);
      categories.set(def.segment, group);
    }
    localities.push({ slug, name: restaurants[0].locality, restaurants, categories: Array.from(categories.values()).sort((a, b) => a.label.localeCompare(b.label, "es")) });
  }
  localities.sort((a, b) => a.name.localeCompare(b.name, "es"));
  const accepted = new Set(localities.map(l => l.slug));
  return { restaurants: unique.filter(r => accepted.has(r.localitySlug)), localities };
}

async function loadCatalogue(fetcher: typeof fetch): Promise<Catalogue> {
  const response = await fetcher(CATALOG, { headers: { Accept: "application/json", "Cache-Control": "no-cache" }, cache: "no-store", signal: AbortSignal.timeout(CATALOG_TIMEOUT_MS) });
  if (!response.ok) throw new Error(`Catálogo HTTP ${response.status}`);
  return parseCatalogue(await response.json());
}

const css = `*{box-sizing:border-box}body{margin:0;background:#fffdf5;color:#171715;font:16px/1.6 system-ui,sans-serif}a{color:#184b38}a:focus-visible{outline:3px solid #cf572f;outline-offset:4px}.wrap{max-width:1080px;margin:auto;padding:0 22px}header{border-bottom:1px solid #e9e1d3}nav{display:flex;align-items:center;gap:22px;flex-wrap:wrap;padding:18px 0}.brand{font-size:28px;font-weight:900;letter-spacing:-.06em;text-decoration:none;color:#171715}.brand span{color:#dc5c35}.navlinks{display:flex;gap:16px;flex-wrap:wrap;font-weight:700;font-size:14px}.hero{padding:52px 0 28px}.badge{display:inline-block;border-radius:999px;background:#fff0a8;padding:6px 12px;font-size:12px;font-weight:800}.hero h1{font-size:clamp(38px,6vw,66px);line-height:1;letter-spacing:-.06em;margin:20px 0}.lead{color:#526057;max-width:750px;font-size:19px}.cta{display:inline-block;margin:15px 0 0;padding:13px 20px;background:#171715;color:#ffd72e;border-radius:999px;text-decoration:none;font-weight:800}.panel{padding:28px;border-radius:24px;background:#f7f1e7;margin:24px 0}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr));gap:14px}.card{padding:20px;border-radius:18px;background:#fff}.card h3{margin:4px 0}.muted{color:#536057}footer{margin-top:50px;padding:24px 0;border-top:1px solid #e9e1d3}.breadcrumbs{font-size:14px;color:#536057}.menu{columns:2;padding-left:24px}@media(max-width:600px){.hero{padding-top:35px}.panel{padding:20px}.menu{columns:1}}`;
function shell(path: string, title: string, description: string, body: string, graph: unknown[], indexable = true): string {
  const url = absolute(path);
  const schema = { "@context": "https://schema.org", "@graph": [{ "@type": "WebPage", "@id": `${url}#webpage`, url, name: title, description, inLanguage: "es-ES" }, ...graph] };
  const robots = indexable ? "index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1" : "noindex,follow";
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="${robots}"><title>${escape(title)}</title><meta name="description" content="${escape(description)}"><link rel="canonical" href="${escape(url)}"><link rel="alternate" hreflang="es-ES" href="${escape(url)}"><link rel="alternate" hreflang="x-default" href="${escape(url)}"><link rel="sitemap" type="application/xml" href="${ORIGIN}/sitemap.xml"><meta property="og:type" content="website"><meta property="og:site_name" content="PIKI Delivery"><meta property="og:locale" content="es_ES"><meta property="og:title" content="${escape(title)}"><meta property="og:description" content="${escape(description)}"><meta property="og:url" content="${escape(url)}"><meta property="og:image" content="${ORIGIN}/piki-hero.webp"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${escape(title)}"><meta name="twitter:description" content="${escape(description)}"><meta name="twitter:image" content="${ORIGIN}/piki-hero.webp"><script type="application/ld+json">${json(schema)}</script><style>${css}</style></head><body><header><nav class="wrap" aria-label="Navegación principal"><a class="brand" href="/">PIKI<span>.</span></a><div class="navlinks"><a href="/">Pedir</a><a href="/zonas">Localidades y restaurantes</a><a href="/cobertura">Cobertura</a><a href="/noticias">Noticias</a></div></nav></header><main class="wrap">${body}</main><footer class="wrap">PIKI Delivery · <a href="/">Ir a la aplicación</a> · <a href="/zonas">Localidades</a> · <a href="/unete">Únete a PIKI</a> · <a href="/legal/politica-privacidad">Privacidad</a></footer></body></html>`;
}
function breadcrumb(items: [string, string][]): unknown { return { "@type": "BreadcrumbList", itemListElement: items.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: absolute(path) })) }; }
function faqMarkup(faqs: [string, string][]): { html: string; schema: unknown } {
  return {
    html: `<section class="panel" aria-labelledby="faq-heading"><h2 id="faq-heading">Preguntas frecuentes</h2>${faqs.map(([question, answer]) => `<details><summary>${escape(question)}</summary><p>${escape(answer)}</p></details>`).join("")}</section>`,
    schema: { "@type": "FAQPage", mainEntity: faqs.map(([question, answer]) => ({ "@type": "Question", name: question, acceptedAnswer: { "@type": "Answer", text: answer } })) },
  };
}
function localityFaq(l: Locality, category?: Category): [string, string][] {
  const subject = category ? `${category.label} en ${l.name}` : `comercios en ${l.name}`;
  return [
    [`¿Puedo pedir ${subject}?`, "PIKI coordina el pedido entre el comercio y el rider en las zonas operativas. Comprueba tu dirección completa, el horario y las condiciones en PIKI antes de confirmar."],
    ["¿Cómo se confirma el reparto?", "La disponibilidad se comprueba en PIKI para la dirección completa y puede depender del comercio, el horario y la operación del momento."],
    ["¿Los precios y productos de esta página son definitivos?", "Consulta la carta y los precios actuales en PIKI. El restaurante puede actualizar sus productos y condiciones."],
  ];
}
// Never preselect a municipality from a potentially ambiguous catalogue label.
// The user must choose the locality and validate their complete address in PIKI.
function purchaseLink(restaurant?: Restaurant): string { return restaurant ? `/?restaurant=${encodeURIComponent(restaurant.slug)}#restaurantes` : "/#restaurantes"; }
function listing(restaurants: Restaurant[]): string { return `<div class="grid">${restaurants.map(r => `<article class="card"><h3><a href="${restaurantPath(r)}">${escape(r.name)}</a></h3>${r.cuisine || r.category ? `<p class="muted">${escape(r.cuisine || r.category)}</p>` : ""}${r.address ? `<p>${escape(r.address)}</p>` : ""}<a href="${restaurantPath(r)}">Ver ficha →</a></article>`).join("")}</div>`; }
function restaurantEntity(r: Restaurant): RecordValue {
  return { "@type": "Restaurant", name: r.name, url: absolute(restaurantPath(r)), address: { "@type": "PostalAddress", ...(r.address ? { streetAddress: r.address } : {}), addressLocality: r.locality }, ...(r.cuisine ? { servesCuisine: r.cuisine } : {}) };
}
function localEditorial(l: Locality): { intro: string; areas: string; practical: string } {
  const data: Record<string, { intro: string; areas: string; practical: string }> = {
    xativa: {
      intro: "En Xàtiva puedes consultar restaurantes y tipos de cocina locales desde PIKI y comprobar la entrega para tu dirección antes de pagar.",
      areas: "La cobertura se confirma para cada dirección del municipio, incluido el casco urbano cuando el comercio y la flota están operativos.",
      practical: "Código postal de referencia: 46800. Introduce calle y número para ver la oferta, el horario y el tiempo estimado que corresponden a tu pedido.",
    },
    algemesi: {
      intro: "La página de Algemesí reúne la oferta que PIKI tenga publicada para este municipio y evita mostrar cartas o comercios que no estén confirmados en el catálogo público.",
      areas: "La entrega no se presupone por el nombre de la localidad: PIKI valida la calle, el número, el comercio y la capacidad operativa del momento antes de permitir el pedido.",
      practical: "Código postal de referencia: 46680. La ficha de Kazoku Algemesí y cualquier otra ficha solo se enlazan cuando existe una carta pública activa y datos suficientes.",
    },
    canals: {
      intro: "En Canals, PIKI muestra las opciones de comida y los comercios que estén publicados y operativos, con información útil para comprobar la entrega antes de confirmar.",
      areas: "La disponibilidad se valida para la dirección completa de Canals y no se mezcla con Xàtiva ni con Algemesí: la localidad, el comercio y el turno operativo determinan la oferta.",
      practical: "Código postal de referencia: 46650. Go Tacos Canals se enlaza desde esta página únicamente cuando su catálogo público tiene productos activos.",
    },
  };
  return data[l.slug] || {
    intro: `Consulta la oferta publicada de PIKI en ${l.name} y comprueba la disponibilidad para tu dirección.`,
    areas: "La cobertura se valida para la dirección completa, el comercio, el horario y la capacidad operativa del momento.",
    practical: "Revisa siempre el precio, la tarifa y el tiempo estimado que aparecen antes de confirmar el pedido.",
  };
}
function cityHtml(l: Locality, category?: Category, now = Date.now(), verified = WELCOME_SEO_VERIFIED, allLocalities: Locality[] = []): string {
  const path = category ? categoryPath(l, category) : cityPath(l);
  const heading = category ? `${category.label} en ${l.name}` : `Comida a domicilio en ${l.name}`;
  const restaurants = (category?.restaurants || l.restaurants).filter(r => r.menu.length > 0);
  const metadata = getCitySeoMetadata(l.name, restaurants.some(r => r.welcomeDeliveryPossible), now, verified);
  const title = category ? `${heading} | PIKI Delivery` : metadata.title;
  const description = category ? `Pide ${category.label} a domicilio en ${l.name} con PIKI Delivery. Consulta comercios activos, cartas, tarifas y reparto local para tu dirección.` : metadata.description;
  const items: [string, string][] = [["PIKI", "/"], ["Localidades", "/zonas"], ...(category ? [[l.name, cityPath(l)] as [string, string]] : []), [heading, path]];
  const categories = l.categories.filter(c => c.restaurants.some(r => r.menu.length > 0));
  const categoryLinks = categories.length ? `<section class="panel"><h2>Explorar categorías en ${escape(l.name)}</h2><div class="navlinks">${categories.map(c => `<a href="${categoryPath(l, c)}">${escape(c.label)}</a>`).join("")}</div></section>` : "";
  const otherCities = allLocalities.filter(other => other.slug !== l.slug && other.restaurants.some(r => r.menu.length > 0));
  const otherCityLinks = otherCities.length ? `<section class="panel"><h2>Otras localidades con PIKI Delivery</h2><div class="navlinks">${otherCities.map(other => `<a href="${cityPath(other)}">Comida a domicilio en ${escape(other.name)}</a>`).join("")}</div></section>` : "";
  const questions = localityFaq(l, category);
  if (metadata.welcome) questions.push(["¿Cuáles son las condiciones de BIENVENIDA?", metadata.welcome.conditions]);
  const faqs = faqMarkup(questions);
  const promotion = metadata.welcome ? `<aside class="panel" aria-label="Condiciones de BIENVENIDA"><h2>5 € de regalo y envío gratis, si cumples las condiciones</h2><p>${escape(metadata.welcome.conditions)}</p></aside>` : "";
  const listings = restaurants.length ? listing(restaurants) : `<p>No hay opciones activas para esta localidad o categoría en este momento. Comprueba las opciones actuales y la cobertura de tu dirección en PIKI.</p>`;
  const editorial = localEditorial(l);
  const localDetails = category ? `Esta página agrupa la categoría ${category.label.toLocaleLowerCase("es-ES")} que el catálogo público relaciona con ${l.name}.` : `${editorial.intro} ${editorial.areas}`;
  const body = `<p class="breadcrumbs"><a href="/zonas">Localidades</a>${category ? ` / <a href="${cityPath(l)}">${escape(l.name)}</a>` : ""}</p><section class="hero"><span class="badge">PIKI Delivery · ${escape(l.name)}</span><h1>${escape(heading)}</h1><p class="lead">${escape(description)}</p><p>${escape(localDetails)} El nombre de una localidad puede ser compartido por varios municipios: elige tu localidad y valida la dirección completa.</p><p>${escape(editorial.practical)} Los productos, precios, tarifas y tiempos estimados se muestran según el comercio, el horario y la dirección seleccionada.</p><a class="cta" href="${purchaseLink()}">Ir a PIKI y elegir localidad</a></section>${promotion}<section class="panel"><h2>Comercios y comida disponibles con PIKI</h2>${listings}</section>${categoryLinks}${otherCityLinks}${faqs.html}`;
  const list = { "@type": "ItemList", "@id": `${absolute(path)}#listado`, name: `Comercios y comida a domicilio en ${l.name}`, itemListElement: restaurants.map((r, i) => ({ "@type": "ListItem", position: i + 1, url: absolute(restaurantPath(r)), item: restaurantEntity(r) })) };
  const city = { "@type": "City", "@id": `${absolute(path)}#city`, name: l.name, containedInPlace: { "@type": "AdministrativeArea", name: "Valencia" }, areaServed: { "@type": "City", name: l.name } };
  const collection = { "@type": "CollectionPage", "@id": `${absolute(path)}#collection`, url: absolute(path), name: heading, description, about: { "@id": `${absolute(path)}#city` }, isPartOf: { "@type": "WebSite", name: "PIKI Delivery", url: absolute("/") } };
  return shell(path, title, description, body, [collection, city, breadcrumb(items), ...(restaurants.length ? [list] : []), faqs.schema], restaurants.length > 0);
}
function detailHtml(r: Restaurant, l: Locality): string {
  const path = restaurantPath(r); const title = getRestaurantSeoTitle(r.name, r.locality, r.menu.length > 0);
  const description = `Consulta la carta y los precios de ${r.name} en ${r.locality}, sus horarios, y comprueba el reparto para tu dirección con PIKI Delivery antes de pedir online.`;
  const cuisineLabel = r.cuisine || r.category || "comida";
  const catDef = categoryDefinition(r);
  const matchedCategory = catDef ? l.categories.find(c => c.segment === catDef.segment) : undefined;
  const categoryExploreLink = matchedCategory ? ` · <a href="${categoryPath(l, matchedCategory)}">Ver más ${escape(matchedCategory.label)} en ${escape(l.name)}</a>` : "";
  const publicMenu = r.menu.filter(item => !item.requestOnly && item.available !== false && item.orderable !== false && Number.isFinite(item.price) && item.price >= 0).slice(0, 100);
  const menu = publicMenu.length ? `<section class="panel"><h2>Carta publicada</h2><p>Productos informativos publicados por el comercio; confirma la carta y el precio vigentes en PIKI antes de pedir.</p><ul class="menu">${publicMenu.map(item => `<li><strong>${escape(item.name)}</strong>${item.description ? ` — ${escape(item.description)}` : ""}<span class="muted"> · ${new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(item.price)}</span></li>`).join("")}</ul></section>` : `<section class="panel"><h2>Carta</h2><p>No hay productos disponibles para mostrar en esta ficha en este momento. Consulta las opciones en PIKI.</p></section>`;
  const faqs = faqMarkup([
    [`¿Cómo consulto la carta de ${r.name}?`, "La selección publicada en esta ficha es informativa. Consulta en PIKI la carta, disponibilidad, precios y condiciones vigentes antes de confirmar."],
    [`¿${r.name} reparte en mi dirección?`, "La cobertura se valida para la dirección completa en PIKI. Esta ficha no garantiza que el comercio esté abierto ni que reparta en todos los domicilios de la localidad."],
    ["¿Los productos y precios de esta ficha están garantizados?", "No. El comercio puede actualizar la carta y la disponibilidad. El importe que muestra PIKI antes de confirmar es el vigente."],
  ]);
  const body = `<p class="breadcrumbs"><a href="/zonas">Localidades</a> / <a href="${cityPath(l)}">${escape(l.name)}</a></p><section class="hero"><span class="badge">Restaurante · ${escape(r.locality)}</span><h1>${escape(r.name)}</h1><p class="lead">Consulta la información publicada y comprueba las opciones disponibles para tu dirección en PIKI.</p><p>${escape(r.name)} ofrece información pública sobre ${escape(cuisineLabel.toLocaleLowerCase("es-ES"))} en ${escape(r.locality)}. En PIKI puedes consultar la carta publicada y validar si la dirección, el horario y la operación del momento permiten el reparto.</p><p>La carta se abre directamente en PIKI. Elige tu localidad y valida tu dirección completa, horario y condiciones antes de pedir; el nombre de una localidad puede ser compartido por varios municipios.</p><a class="cta" href="${purchaseLink(r)}">Ver carta y pedir en PIKI</a></section><section class="panel"><h2>Información del restaurante</h2><p><strong>Localidad:</strong> ${escape(r.locality)}</p>${r.address ? `<p><strong>Dirección:</strong> ${escape(r.address)}</p>` : ""}${r.cuisine ? `<p><strong>Cocina:</strong> ${escape(r.cuisine)}</p>` : ""}${r.category ? `<p><strong>Categoría:</strong> ${escape(r.category)}</p>` : ""}<p>La apertura, los productos y el reparto dependen del momento y de la dirección. Compruébalos en la aplicación.</p><p><a href="${cityPath(l)}">Comida a domicilio en ${escape(l.name)}</a>${categoryExploreLink}</p></section><section class="panel"><h2>Cómo pedir con PIKI</h2><p>PIKI coordina el catálogo, el pedido, el pago disponible (Tarjeta, Bizum o Efectivo), la asignación operativa de nuestra flota propia de riders con seguimiento GPS en tiempo real, la recogida y la entrega en las zonas activas. La disponibilidad final se confirma al introducir la dirección completa y revisar el pedido.</p></section>${menu}${faqs.html}`;
  const graph: unknown[] = [breadcrumb([["PIKI", "/"], ["Localidades", "/zonas"], [l.name, cityPath(l)], [r.name, path]])];
  const restaurant: RecordValue = restaurantEntity(r);
  // Restaurant is a FoodEstablishment; the explicit pair helps consumers that
  // do not resolve the schema.org type hierarchy.
  restaurant["@type"] = ["Restaurant", "FoodEstablishment"];
  if (publicMenu.length) {
    restaurant.hasMenu = { "@type": "Menu", name: `Carta de ${r.name}`, hasMenuSection: [{ "@type": "MenuSection", name: "Productos publicados", hasMenuItem: publicMenu.map(item => ({ "@type": "MenuItem", name: item.name, ...(item.description ? { description: item.description } : {}), offers: { "@type": "Offer", price: item.price.toFixed(2), priceCurrency: "EUR" } })) }] };
    // Same identity-preserving CTA as the visible link, not proof of current
    // opening, delivery coverage or personal promotion eligibility.
    if (r.partnerDelivery) restaurant.potentialAction = { "@type": "OrderAction", name: "Ver carta y pedir en PIKI", description: "La carta se abre directamente en PIKI. Elige tu localidad y valida tu dirección completa, horario y condiciones antes de pedir; el nombre de una localidad puede ser compartido por varios municipios.", target: { "@type": "EntryPoint", urlTemplate: absolute(purchaseLink(r)) } };
  }
  graph.push(restaurant, faqs.schema);
  return shell(path, title, description, body, graph, publicMenu.length > 0);
}
function directoryHtml(localities: Locality[]): string {
  const title = "Localidades y restaurantes | PIKI Delivery";
  const description = "Explora localidades y restaurantes publicados en PIKI y comprueba la disponibilidad para tu dirección antes de pedir. Revisa horarios y reparto local.";
  const cityCards = localities.map(l => {
    const active = l.restaurants.filter(r => r.menu.length > 0);
    const linksHtml = active.map(r => `<li><a href="${restaurantPath(r)}">${escape(r.name)}</a>${r.cuisine || r.category ? ` <span class="muted">(${escape(r.cuisine || r.category)})</span>` : ""}</li>`).join("");
    return `<article class="card"><h3><a href="${cityPath(l)}">Comida a domicilio en ${escape(l.name)}</a></h3>${active.length ? `<ul>${linksHtml}</ul>` : ""}</article>`;
  }).join("");
  const body = `<section class="hero"><span class="badge">Explorar PIKI</span><h1>Localidades y restaurantes</h1><p class="lead">${escape(description)}</p><p>Elige tu localidad y escribe tu calle para comprobar si llegamos a tu puerta.</p><a class="cta" href="/">Ir a PIKI</a></section><section class="panel"><h2>Localidades con restaurantes en PIKI</h2>${localities.length ? `<div class="grid">${cityCards}</div>` : "<p>Estamos sumando restaurantes. Vuelve pronto.</p>"}</section>`;
  return shell("/zonas", title, description, body, [breadcrumb([["PIKI", "/"], ["Localidades", "/zonas"]])], localities.length > 0);
}
function sitemap(catalogue: Catalogue): string {
  const restaurants = catalogue.restaurants.filter(r => r.menu.length > 0);
  const localities = catalogue.localities.filter(l => l.restaurants.some(r => r.menu.length > 0));
  const paths = [...STATIC_PATHS, ...EXPANSION_PATHS, ...blog.articles.map(post => `/noticias/${post.slug}`), ...(localities.length ? ["/zonas"] : []), ...localities.flatMap(l => [cityPath(l), ...l.categories.filter(c => c.restaurants.some(r => r.menu.length > 0)).map(c => categoryPath(l, c))]), ...restaurants.map(restaurantPath)];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${Array.from(new Set(paths)).map(path => `  <url><loc>${escape(absolute(path))}</loc></url>`).join("\n")}\n</urlset>\n`;
}
function plain(status: number, title: string, extra = ""): SeoResult { return { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Vercel-CDN-Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow", ...(status === 503 ? { "Retry-After": "60" } : {}) }, body: `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${escape(title)} | PIKI</title></head><body><main><h1>${escape(title)}</h1><p>${escape(extra)}</p><p><a href="/">Ir a PIKI</a> · <a href="/zonas">Explorar localidades</a></p></main></body></html>` }; }
export async function renderSeo(params: Record<string, string | undefined>, fetcher: typeof fetch = fetch, now?: number, verified = WELCOME_SEO_VERIFIED): Promise<SeoResult> {
  const page = params.page || ""; const slug = params.slug || ""; const segment = params.segment || "";
  if (!["directory", "city", "oldCity", "category", "historicCategory", "restaurant", "sitemap", "oldRestaurant"].includes(page)) return plain(404, "Página no encontrada");
  if (["city", "oldCity", "restaurant", "oldRestaurant"].includes(page) && (!SAFE_SLUG.test(slug) || slug.length > 160)) return plain(404, "Página no encontrada");
  if (["category", "historicCategory"].includes(page) && (!SAFE_SLUG.test(slug) || slug.length > 160 || !/^(?:pizza-a-domicilio|hamburguesas|kebab-a-domicilio|cocina\/[a-z0-9]+(?:-[a-z0-9]+)*)$/.test(segment))) return plain(404, "Página no encontrada");
  let catalog: Catalogue;
  try { catalog = await loadCatalogue(fetcher); } catch { return plain(503, "Catálogo temporalmente no disponible", "Vuelve a intentarlo más tarde."); }
  // Resolve editorial time after the asynchronous catalogue load, not before it.
  const timestamp = now ?? Date.now();
  const ok = (body: string, type = "text/html; charset=utf-8", indexable = true, expiresAt?: number): SeoResult => {
    const seconds = expiresAt === undefined ? 60 : Math.min(60, Math.max(0, Math.floor((expiresAt - timestamp) / 1000)));
    const cacheable = indexable && seconds > 0;
    return { status: 200, headers: { "Content-Type": type, "Cache-Control": cacheable ? "public, max-age=0, must-revalidate" : "no-store", "Vercel-CDN-Cache-Control": cacheable ? (expiresAt === undefined ? PUBLIC_CDN_CACHE : `public, s-maxage=${seconds}, must-revalidate`) : "no-store", ...(!indexable ? { "X-Robots-Tag": "noindex, follow" } : {}) }, body };
  };
  const redirect = (path: string): SeoResult => ({ status: 308, headers: { Location: path, "Cache-Control": "no-store", "Vercel-CDN-Cache-Control": "no-store" }, body: "" });
  if (page === "sitemap") return ok(sitemap(catalog), "application/xml; charset=utf-8");
  if (page === "directory") {
    const localities = catalog.localities.filter(l => l.restaurants.some(r => r.menu.length > 0));
    return ok(directoryHtml(localities), undefined, localities.length > 0);
  }
  if (page === "restaurant" || page === "oldRestaurant") {
    const r = catalog.restaurants.find(item => item.slug === slug) || catalog.restaurants.find(item => restaurantAliasPath(item) === `/restaurante/${slug}`); if (!r) return plain(404, "Restaurante no encontrado");
    if (page === "oldRestaurant") return redirect(restaurantPath(r));
    return ok(detailHtml(r, catalog.localities.find(l => l.slug === r.localitySlug)!), undefined, r.menu.length > 0);
  }
  const city = catalog.localities.find(l => l.slug === slug); if (!city) return plain(404, "Localidad no encontrada");
  if (page === "oldCity") return redirect(cityPath(city));
  if (page === "city") {
    const restaurants = city.restaurants.filter(r => r.menu.length > 0);
    const metadata = getCitySeoMetadata(city.name, restaurants.some(r => r.welcomeDeliveryPossible), timestamp, verified);
    return ok(cityHtml(city, undefined, timestamp, verified, catalog.localities), undefined, restaurants.length > 0, metadata.welcome?.endsAt);
  }
  const category = city.categories.find(c => c.segment === segment); if (!category) return plain(404, "Categoría no encontrada");
  if (page !== "historicCategory" && categoryPath(city, category) !== `/${segment}/${slug}`) return redirect(categoryPath(city, category));
  const restaurants = category.restaurants.filter(r => r.menu.length > 0);
  const metadata = getCitySeoMetadata(city.name, restaurants.some(r => r.welcomeDeliveryPossible), timestamp, verified);
  return ok(cityHtml(city, category, timestamp, verified, catalog.localities), undefined, restaurants.length > 0, metadata.welcome?.endsAt);
}
