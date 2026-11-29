import { mkdir, readFile, writeFile } from "node:fs/promises";

const origin = "https://pikidelivery.com";
const outputRoot = new URL("../dist/public/", import.meta.url);
const indexPath = new URL("../dist/public/index.html", import.meta.url);
const source = await readFile(indexPath, "utf8");

function escapeAttribute(value) {
  return value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
}

function setMeta(html, kind, key, value) {
  const matcher = new RegExp(`<meta\\s+${kind}="${key}"[^>]*\\/?\\s*>`);
  const tag = `<meta ${kind}="${key}" content="${escapeAttribute(value)}" />`;
  if (!matcher.test(html)) throw new Error(`Missing ${kind} metadata: ${key}`);
  return html.replace(matcher, tag);
}

function organization() {
  return {
    "@type": "Organization",
    "@id": `${origin}/#organization`,
    name: "PIKI",
    alternateName: "Piki: comida a domicilio",
    url: `${origin}/`,
    logo: `${origin}/piki-delivery-512.png`,
  };
}

function webPage(url, name, about) {
  return {
    "@type": "WebPage",
    "@id": `${url}#webpage`,
    url,
    name,
    inLanguage: "es-ES",
    isPartOf: { "@id": `${origin}/#website` },
    ...(about ? { about: { "@id": about } } : {}),
  };
}

function metadata(html, { path, title, description, imageAlt, graph }) {
  const canonical = `${origin}${path}`;
  html = html.replace(new RegExp(`<title>[\\s\\S]*?</title>`), `<title>${title}</title>`);
  html = setMeta(html, "name", "description", description);
  html = html.replace(new RegExp(`<link\\s+rel="canonical"[^>]*\\/?\\s*>`), `<link rel="canonical" href="${canonical}" />`);
  html = setMeta(html, "property", "og:title", title);
  html = setMeta(html, "property", "og:description", description);
  html = setMeta(html, "property", "og:url", canonical);
  html = setMeta(html, "property", "og:type", "website");
  html = setMeta(html, "property", "og:image:alt", imageAlt);
  html = setMeta(html, "name", "twitter:title", title);
  html = setMeta(html, "name", "twitter:description", description);
  html = setMeta(html, "name", "twitter:image:alt", imageAlt);
  html = html.replace(
    new RegExp(`<script type="application/ld\\+json">[\\s\\S]*?</script>`),
    `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@graph": graph })}</script>`,
  );
  return html;
}

function putFallback(html, body) {
  const start = "<!-- PIKI_SEO_START -->";
  const end = "<!-- PIKI_SEO_END -->";
  if (!html.includes(start) || !html.includes(end)) throw new Error("Missing PIKI SEO fallback markers");
  return html.replace(new RegExp(`${start}[\\s\\S]*?${end}`), `${start}${body}${end}`);
}

const joinBody = `
      <div class="seo-fallback">
        <header class="seo-nav"><a class="seo-brand" href="/">PIKI<span aria-hidden="true">.</span></a><nav class="seo-links" aria-label="Enlaces principales"><a href="/">Pedir con PIKI</a><a href="/comida-a-domicilio-xativa">Comida en Xàtiva</a></nav></header>
        <main class="seo-content">
          <p>PIKI · Xàtiva y su entorno</p>
          <h1>Únete a PIKI</h1>
          <p class="seo-lead">PIKI recibe solicitudes iniciales de riders y restaurantes o comercios que quieren informarse sobre una posible colaboración.</p>
          <p>Los riders pueden compartir sus datos de contacto, municipio, vehículo y disponibilidad. Los negocios pueden indicar el establecimiento, dirección y persona de contacto. El equipo responsable revisa cada solicitud y, si procede, contacta para pedir la información necesaria.</p>
          <p>Enviar una solicitud no garantiza su aceptación ni crea un alta. Los formularios y el aviso de privacidad aparecen en esta página cuando se carga la aplicación.</p>
          <a class="seo-cta" href="#riders">Información para riders</a>
          <a class="seo-cta" href="#partners">Información para comercios</a>
          <p>La plataforma tiene como municipio de referencia Xàtiva, Valencia. La expansión y disponibilidad en otras localidades se confirma caso a caso.</p>
        </main>
        <footer class="seo-footer"><span>PIKI · Xàtiva</span><a href="/comida-a-domicilio-xativa">Comida a domicilio en Xàtiva</a></footer>
      </div>`;

let joinHtml = metadata(source, {
  path: "/unete",
  title: "Únete a PIKI: riders y comercios en Xàtiva",
  description: "Envía una solicitud inicial para colaborar como rider o comercio con PIKI en Xàtiva. El equipo responsable revisará cada caso.",
  imageAlt: "Únete a PIKI como rider o comercio en Xàtiva",
  graph: [
    organization(),
    { "@type": "WebSite", "@id": `${origin}/#website`, url: `${origin}/`, name: "Piki: comida a domicilio", inLanguage: "es-ES", publisher: { "@id": `${origin}/#organization` } },
    webPage(`${origin}/unete`, "Únete a PIKI: riders y comercios en Xàtiva"),
  ],
});
joinHtml = putFallback(joinHtml, joinBody);
const joinDirectory = new URL("unete/", outputRoot);
await mkdir(joinDirectory, { recursive: true });
await writeFile(new URL("index.html", joinDirectory), joinHtml, "utf8");
console.log("Generated route-specific recruitment HTML: /unete");

const prlDirectory = new URL("formacion-prl/", outputRoot);
await mkdir(prlDirectory, { recursive: true });
await writeFile(new URL("index.html", prlDirectory), source, "utf8");
console.log("Generated route-specific PRL HTML: /formacion-prl");

// City/category/restaurant documents are served by the shared live SEO renderer.
// Do not create even a transient Xàtiva landing file in this release step.

// Independent national recruitment landings keep their SPA bundle and real forms.
// Never redirect these paths to /unete or an operational application.
const recruitmentLandings = [
  {
    path: "/unete-como-restaurante",
    title: "Únete como restaurante a PIKI | Solicitudes en España",
    description: "Una alternativa a Glovo y Uber Eats: solicita información para tu restaurante. Comisiones acordadas contigo y flota PIKI en zonas operativas.",
    heading: "Tu cocina. Más cerca de tus clientes.",
    intro: "Solicita información para tu restaurante o comercio desde cualquier municipio de España. Comisiones justas y transparentes acordadas contigo, liquidaciones claras y calendario de pagos acordado.",
    detail: "Una alternativa a Glovo y Uber Eats. Flota PIKI en zonas operativas, aperturas por fases: enviar una solicitud no activa el reparto ni garantiza aceptación.",
  },
  {
    path: "/repartidores",
    title: "Repartidores PIKI | Envía tu solicitud desde España",
    description: "¿Quieres repartir con PIKI? Envía tu solicitud desde tu municipio. Incorporación revisada, condiciones claras y aperturas por fases.",
    heading: "Tu próxima ruta puede empezar con PIKI.",
    intro: "Envía tu solicitud como repartidor desde España, indicando contacto, municipio, vehículo y disponibilidad. El equipo revisará la documentación y las necesidades reales de cada zona.",
    detail: "Condiciones claras y calendario de pagos acordado. La operación se activa por fases: la solicitud no garantiza incorporación, ingresos, volumen de reparto ni fecha de apertura.",
  },
];
for (const landing of recruitmentLandings) {
  let html = metadata(source, { ...landing, imageAlt: "Mascota PIKI en su scooter de reparto", graph: [organization(), { "@type": "WebSite", "@id": `${origin}/#website`, url: `${origin}/`, name: "PIKI", inLanguage: "es-ES", publisher: { "@id": `${origin}/#organization` } }, webPage(`${origin}${landing.path}`, landing.title)] });
  html = html.replace(/<link\s+rel="alternate"\s+hreflang="(?:es-ES|x-default)"[^>]*\/?\s*>/g, "");
  html = putFallback(html, `<div class="seo-fallback"><header class="seo-nav"><a class="seo-brand" href="/">PIKI</a><nav class="seo-links" aria-label="Navegación principal"><a href="/">Pedir con PIKI</a><a href="/unete-como-restaurante">Restaurantes</a><a href="/repartidores">Repartidores</a></nav></header><main class="seo-content"><p>Solicitudes nacionales · Operación local</p><h1>${landing.heading}</h1><p class="seo-lead">${landing.intro}</p><p>${landing.detail}</p><p>Selecciona provincia y municipio del catálogo oficial INE en el formulario de esta página. La solicitud se envía al servicio de PIKI cuando cargas la aplicación; no hay alta automática.</p><a class="seo-cta" href="#solicitud">Enviar solicitud</a><p>Consulta el <a href="/legal/politica-privacidad#expansion-y-colaboracion">aviso de privacidad</a>.</p></main><footer class="seo-footer"><a href="/">Pedir con PIKI</a><a href="/unete-como-restaurante">Únete como restaurante</a><a href="/repartidores">Repartidores</a></footer></div>`);
  const directory = new URL(`${landing.path.slice(1)}/`, outputRoot);
  await mkdir(directory, { recursive: true });
  await writeFile(new URL("index.html", directory), html, "utf8");
  console.log(`Generated independent national recruitment HTML: ${landing.path}`);
}
