import type { IncomingMessage, ServerResponse } from "node:http";
import { renderSeo } from "./hyperlocal.js";
import { routeFromPath } from "./routing.js";

// Anonymous public catalogue only; no auth, cookies, checkout or payment calls.
export async function seoHttpHandler(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD", "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" });
    res.end();
    return;
  }
  const result = await renderSeo(routeFromPath(req.url));
  res.writeHead(result.status, result.headers);
  res.end(req.method === "HEAD" ? undefined : result.body);
}
