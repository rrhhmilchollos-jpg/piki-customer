import * as https from "node:https";
import type { ClientRequest, IncomingHttpHeaders, IncomingMessage } from "node:http";
import type { Express, RequestHandler } from "express";

const UPSTREAM_TIMEOUT_MS = 30_000;
const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const HOP_BY_HOP = new Set([
  "connection", "keep-alive", "proxy-authenticate", "proxy-authorization",
  "proxy-connection", "te", "trailer", "transfer-encoding", "upgrade",
]);

function endToEndHeaders(headers: IncomingHttpHeaders): IncomingHttpHeaders {
  const excluded = new Set(HOP_BY_HOP);
  const connection = headers.connection;
  for (const token of String(connection ?? "").split(",")) {
    excluded.add(token.trim().toLowerCase());
  }
  return Object.fromEntries(Object.entries(headers).filter(([name, value]) =>
    value !== undefined && !excluded.has(name.toLowerCase()),
  ));
}

function mutationOriginAllowed(headers: IncomingHttpHeaders, allowedOrigins: Set<string>): boolean {
  if (headers["sec-fetch-site"]?.toString().toLowerCase() === "cross-site") return false;
  if (typeof headers.origin !== "string" || typeof headers.host !== "string") return false;
  try {
    const origin = new URL(headers.origin);
    if (origin.protocol !== "https:" || origin.origin !== headers.origin) return false;
    if (allowedOrigins.has(origin.origin)) return true;
    // Render terminates TLS before Node. Compare the explicit HTTPS Origin with
    // the normalized browser Host, never with client-supplied X-Forwarded-Host.
    if (!/^[^/?#\\\s@]+$/.test(headers.host)) return false;
    return origin.origin === new URL(`https://${headers.host}`).origin;
  } catch {
    return false;
  }
}

/** No default origin. Registration fails closed in production; development may use its local router. */
export function createPikiApiProxy(
  configuredUrl: string | undefined = process.env.PIKI_API_URL,
  requestUpstream: typeof https.request = https.request,
): RequestHandler | undefined {
  const configured = configuredUrl?.trim();
  if (!configured) return undefined;
  let target: URL;
  try {
    target = new URL(configured);
    if (!/^https:\/\/[^/?#\\\s]+\/?$/i.test(configured) ||
        target.protocol !== "https:" || target.username || target.password ||
        target.pathname !== "/" || target.search || target.hash) throw new Error();
  } catch {
    // Never print the configured value: it might contain credentials.
    throw new Error("PIKI_API_URL must be an explicit HTTPS origin without credentials, path, query or fragment");
  }
  // Reuse Main's optional explicit allowlist, but never broaden it via wildcards,
  // native schemes, malformed URLs or non-HTTPS entries. No environment writes.
  const allowedOrigins = new Set<string>();
  for (const candidate of (process.env.CSRF_ALLOWED_ORIGINS ?? "").split(",")) {
    const value = candidate.trim();
    try {
      const origin = new URL(value);
      if (origin.protocol === "https:" && origin.origin === value && !origin.hostname.includes("*")) {
        allowedOrigins.add(origin.origin);
      }
    } catch { /* Invalid entries do not authorize any origin. */ }
  }

  return (req, res, next) => {
    // Registered without an Express mount path: retain the exact path and query.
    const path = req.url.split("?", 1)[0];
    if (!/^\/api\/(?:trpc|v1)(?:\/|$)/.test(path)) return next();
    try {
      const decoded = decodeURIComponent(path);
      if (/%(?:2f|5c|25)/i.test(path) ||
          /\\|\/{2,}|(?:^|\/)\.{1,2}(?:\/|$)|[\x00-\x20\x7f#]/.test(decoded) ||
          /[\x00-\x20\x7f#]/.test(req.url)) throw new Error();
    } catch {
      res.statusCode = 400;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end('{"error":"INVALID_PROXY_PATH"}');
      return;
    }
    if (MUTATING_METHODS.has(req.method.toUpperCase()) && !mutationOriginAllowed(req.headers, allowedOrigins)) {
      res.statusCode = 403;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end('{"error":"CSRF_ORIGIN_REJECTED","message":"Origen no autorizado para esta operación."}');
      return;
    }

    let upstream: ClientRequest | undefined;
    let response: IncomingMessage | undefined;
    let stopped = false;
    let headersTimer: ReturnType<typeof setTimeout> | undefined;
    const stop = () => {
      if (stopped) return;
      stopped = true;
      clearTimeout(headersTimer);
      if (upstream) req.unpipe(upstream);
      response?.destroy();
      upstream?.destroy();
    };
    const fail = (status: 502 | 504) => {
      if (stopped) return;
      stop();
      if (res.destroyed) return;
      // A partial JSON/SSE response must not become a fabricated success payload.
      if (res.headersSent) {
        res.destroy();
      } else {
        res.statusCode = status;
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.end(status === 504
          ? '{"error":"UPSTREAM_TIMEOUT"}'
          : '{"error":"UPSTREAM_UNAVAILABLE"}');
      }
    };
    req.once("aborted", stop);
    req.once("error", () => fail(502));
    res.once("error", stop);
    res.once("close", stop);
    // Header deadline also bounds DNS/connect/TLS; the socket timeout bounds idle
    // streaming afterwards, without a total-duration limit on active SSE streams.
    headersTimer = setTimeout(() => fail(504), UPSTREAM_TIMEOUT_MS);
    headersTimer.unref();
    try {
      upstream = requestUpstream({
        protocol: "https:",
        hostname: target.hostname.replace(/^\[|\]$/g, ""),
        port: target.port || undefined,
        method: req.method,
        path: req.url,
        headers: { ...endToEndHeaders(req.headers), host: target.host },
      }, incoming => {
        if (stopped) { incoming.destroy(); return; }
        response = incoming;
        clearTimeout(headersTimer);
        incoming.once("error", () => fail(502));
        incoming.once("aborted", () => fail(502));
        incoming.once("close", () => { if (!incoming.complete) fail(502); });
        res.statusCode = incoming.statusCode ?? 502;
        for (const [name, value] of Object.entries(endToEndHeaders(incoming.headers))) {
          if (value !== undefined) res.setHeader(name, value);
        }
        // Flush immediately for SSE; preserve upstream bytes, including cookies,
        // compressed bodies and non-2xx JSON, without buffering or interpretation.
        res.flushHeaders();
        incoming.pipe(res);
      });
      upstream.once("error", () => fail(502));
      upstream.setTimeout(UPSTREAM_TIMEOUT_MS, () => fail(504));
      req.pipe(upstream);
    } catch {
      fail(502);
    }
  };
}

export function registerPikiApiProxy(app: Express) {
  const proxy = createPikiApiProxy();
  if (proxy) {
    app.use(proxy);
  } else if (process.env.NODE_ENV === "production") {
    // Never serve local Drizzle/auth/realtime as an alternate authority when
    // central transport is missing. Vercel uses its explicit rewrites instead.
    app.use((req, res, next) => {
      if (!/^\/api\/(?:trpc|v1)(?:\/|$)/.test(req.url.split("?", 1)[0])) return next();
      res.status(503).set("Cache-Control", "no-store").json({ error: "PIKI_API_NOT_CONFIGURED" });
    });
  }
}
