const SAFE_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const categories = new Set(["pizza-a-domicilio", "hamburguesas", "kebab-a-domicilio"]);
const historicalCategories: Record<string, string> = {
  "pizza-a-domicilio-xativa": "pizza-a-domicilio",
  "hamburguesas-a-domicilio-xativa": "hamburguesas",
  "kebab-a-domicilio-xativa": "kebab-a-domicilio",
  "sushi-a-domicilio-xativa": "cocina/sushi",
  "comida-china-a-domicilio-xativa": "cocina/comida-china",
};

// The original or rewritten pathname encodes the complete identity. Neither
// req.query (including platform route params) nor visitor headers may override it.
export function routeFromPath(url: string | undefined): Record<string, string | undefined> {
  const rawPath = (url || "").split("?", 1)[0];
  if (!rawPath.startsWith("/") || rawPath.startsWith("//")) return {};
  const rawParts = rawPath.slice(1).split("/");
  if (rawParts.at(-1) === "") rawParts.pop();
  let parts: string[];
  try { parts = rawParts.map(part => decodeURIComponent(part)); } catch { return {}; }
  if (parts.some(part => !part || /[\/\\\u0000-\u001f\u007f]/.test(part))) return {};
  const validSlug = (part: string) => part.length <= 160 && SAFE_SLUG.test(part);
  const categorySegment = (kind: string) => categories.has(kind) ? kind : kind.startsWith("cocina~") && validSlug(kind.slice(7)) ? `cocina/${kind.slice(7)}` : undefined;

  if (parts[0] === "api" && parts[1] === "seo-route") {
    if (parts.length !== 4) return {};
    const [, , kind, slug] = parts;
    if (slug === "_" && kind === "sitemap.xml") return { page: "sitemap" };
    if (slug === "_" && kind === "zonas") return { page: "directory" };
    if (!validSlug(slug)) return {};
    if (kind === "ciudad-url") {
      const city = slug.startsWith("comida-a-domicilio-") ? slug.slice(19) : "";
      return validSlug(city) ? { page: "city", slug: city } : {};
    }
    if (kind === "ciudad") return { page: "city", slug };
    if (kind === "comida-a-domicilio") return { page: "oldCity", slug };
    if (kind === "restaurante") return { page: "oldRestaurant", slug };
    if (kind === "restaurantes") return { page: "restaurant", slug };
    const historic = kind.startsWith("historico~");
    const segment = categorySegment(historic ? kind.slice(10) : kind);
    if (segment && (!historic || slug === "xativa")) return { page: historic ? "historicCategory" : "category", segment, slug };
    return {};
  }

  if (parts.length === 1) {
    const [kind] = parts;
    if (kind === "sitemap.xml") return { page: "sitemap" };
    if (kind === "zonas") return { page: "directory" };
    if (kind === "restaurantes-a-domicilio-xativa") return { page: "oldCity", slug: "xativa" };
    if (historicalCategories[kind]) return { page: "historicCategory", segment: historicalCategories[kind], slug: "xativa" };
    if (kind.startsWith("comida-a-domicilio-") && validSlug(kind.slice(19))) return { page: "city", slug: kind.slice(19) };
  }
  if (parts.length === 2 && validSlug(parts[1])) {
    const [kind, slug] = parts;
    if (kind === "comida-a-domicilio") return { page: "oldCity", slug };
    if (kind === "restaurante") return { page: "oldRestaurant", slug };
    if (kind === "restaurantes") return { page: "restaurant", slug };
    if (categories.has(kind)) return { page: "category", segment: kind, slug };
  }
  if (parts.length === 3 && parts[0] === "cocina" && validSlug(parts[1]) && validSlug(parts[2])) {
    return { page: "category", segment: `cocina/${parts[1]}`, slug: parts[2] };
  }
  return {};
}

/** Intercept SEO namespaces before static/SPA fallbacks, even malformed URLs. */
export function isSeoPath(url: string | undefined): boolean {
  return /^\/(?:api\/seo-route(?:\/|$)|sitemap\.xml(?:\/|$)|zonas(?:\/|$)|comida-a-domicilio(?:-|\/|$)|restaurantes-a-domicilio-xativa(?:\/|$)|restaurantes?(?:\/|$)|pizza-a-domicilio(?:-|\/|$)|hamburguesas(?:-a-domicilio-|\/|$)|kebab-a-domicilio(?:-|\/|$)|sushi-a-domicilio-|comida-china-a-domicilio-|cocina(?:\/|$))/.test((url || "").split("?", 1)[0]);
}
