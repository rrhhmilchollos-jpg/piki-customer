import type { IncomingMessage, ServerResponse } from "node:http";
import { renderSeo } from "../../../server/seo/hyperlocal.js";

const SAFE_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const categories = new Set(["pizza-a-domicilio", "hamburguesas", "kebab-a-domicilio"]);

// Vercel Dev passes the original pathname to req.url, while another runtime may
// pass the rewritten pathname. Both encode the complete identity in the path.
// Neither req.query (including Vercel's dynamic route params) nor headers are
// trustworthy: an incoming query/header can override them.
function routeFromPath(url: string | undefined): Record<string, string | undefined> {
  const rawPath = (url || "").split("?", 1)[0];
  if (!rawPath.startsWith("/") || rawPath.startsWith("//")) return {};
  const rawParts = rawPath.slice(1).split("/");
  if (rawParts.at(-1) === "") rawParts.pop(); // trailing slash, if passed through
  let parts: string[];
  try {
    parts = rawParts.map(part => decodeURIComponent(part));
  } catch {
    return {};
  }
  // Do not let encoded slashes or delimiters turn one route into another.
  if (parts.some(part => !part || /[\/\\\u0000-\u001f\u007f]/.test(part))) return {};
  const validSlug = (part: string) => part.length <= 160 && SAFE_SLUG.test(part);

  if (parts[0] === "api" && parts[1] === "seo-route") {
    if (parts.length !== 4) return {};
    const [, , kind, slug] = parts;
    if (slug === "_" && kind === "sitemap.xml") return { page: "sitemap" };
    if (slug === "_" && kind === "zonas") return { page: "directory" };
    if (!validSlug(slug)) return {};
    if (kind === "comida-a-domicilio") return { page: "city", slug };
    if (kind === "restaurante") return { page: "oldRestaurant", slug };
    if (kind === "restaurantes") return { page: "restaurant", slug };
    if (categories.has(kind)) return { page: "category", segment: kind, slug };
    if (kind.startsWith("cocina~") && validSlug(kind.slice(7))) {
      return { page: "category", segment: `cocina/${kind.slice(7)}`, slug };
    }
    return {};
  }

  if (parts.length === 1 && parts[0] === "sitemap.xml") return { page: "sitemap" };
  if (parts.length === 1 && parts[0] === "zonas") return { page: "directory" };
  if (parts.length === 2 && validSlug(parts[1])) {
    const [kind, slug] = parts;
    if (kind === "comida-a-domicilio") return { page: "city", slug };
    if (kind === "restaurante") return { page: "oldRestaurant", slug };
    if (kind === "restaurantes") return { page: "restaurant", slug };
    if (categories.has(kind)) return { page: "category", segment: kind, slug };
  }
  if (parts.length === 3 && parts[0] === "cocina" && validSlug(parts[1]) && validSlug(parts[2])) {
    return { page: "category", segment: `cocina/${parts[1]}`, slug: parts[2] };
  }
  return {};
}

// Rendering reads only the anonymous public catalogue; no credential is needed.
export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD", "Cache-Control": "no-store" });
    res.end();
    return;
  }
  const result = await renderSeo(routeFromPath(req.url));
  res.writeHead(result.status, result.headers);
  res.end(req.method === "HEAD" ? undefined : result.body);
}
