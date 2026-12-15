#!/usr/bin/env node

/**
 * Read-only production/staging smoke test for Customer -> piki-api.
 *
 * It never sends credentials, creates accounts, or mutates orders. Configure:
 *   TRPC_SMOKE_WEB_URL=https://pikidelivery.com
 *   TRPC_SMOKE_API_URL=https://api.pikidelivery.com
 */

const webOrigin = normalizeOrigin(process.env.TRPC_SMOKE_WEB_URL || "https://pikidelivery.com");
const apiOrigin = normalizeOrigin(process.env.TRPC_SMOKE_API_URL || "https://api.pikidelivery.com");
const timeoutMs = Number(process.env.TRPC_SMOKE_TIMEOUT_MS || 15_000);

function normalizeOrigin(value) {
  const origin = String(value || "").trim().replace(/\/+$/, "");
  if (!/^https:\/\//i.test(origin)) throw new Error(`La URL debe ser HTTPS: ${origin || "(vacía)"}`);
  return origin.replace(/\/api(?:\/trpc)?$/i, "");
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function call(url, init = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      redirect: "manual",
      ...init,
      signal: controller.signal,
      headers: {
        accept: "application/json",
        "x-piki-surface": "customer-ci-smoke",
        "x-piki-client-version": "ci-smoke",
        "x-piki-client-build": process.env.GITHUB_SHA || "local-smoke",
        ...(init.headers || {}),
      },
    });
    const text = await response.text();
    let body;
    try { body = JSON.parse(text); } catch { throw new Error(`${url} devolvió HTTP ${response.status} no JSON: ${text.slice(0, 200)}`); }
    return { response, body };
  } finally {
    clearTimeout(timer);
  }
}

function assertAnonymousEnvelope(body, label) {
  assert(body && typeof body === "object" && !Array.isArray(body), `${label}: envelope inválido`);
  assert(body.result?.data?.json === null, `${label}: auth.me no devolvió json=null para una sesión anónima`);
}

function assertAnonymousBatch(body, label) {
  assert(Array.isArray(body) && body.length === 1, `${label}: batch tRPC inválido`);
  assertAnonymousEnvelope(body[0], label);
}

async function main() {
  const getUrl = (origin) => `${origin}/api/trpc/auth.me`;
  const postUrl = (origin) => `${origin}/api/trpc/auth.me?batch=1`;
  const batchBody = JSON.stringify({ "0": { json: null, meta: { values: ["undefined"] } } });

  const webGet = await call(getUrl(webOrigin));
  const apiGet = await call(getUrl(apiOrigin));
  assert(webGet.response.status === 200, `rewrite GET: HTTP ${webGet.response.status}`);
  assert(apiGet.response.status === 200, `API GET: HTTP ${apiGet.response.status}`);
  assertAnonymousEnvelope(webGet.body, "rewrite GET");
  assertAnonymousEnvelope(apiGet.body, "API GET");
  assert(JSON.stringify(webGet.body) === JSON.stringify(apiGet.body), "GET rewrite y API directo difieren");

  const headers = { "content-type": "application/json" };
  const webPost = await call(postUrl(webOrigin), { method: "POST", headers, body: batchBody });
  const apiPost = await call(postUrl(apiOrigin), { method: "POST", headers, body: batchBody });
  assert(webPost.response.status === 200, `rewrite POST batch: HTTP ${webPost.response.status}`);
  assert(apiPost.response.status === 200, `API POST batch: HTTP ${apiPost.response.status}`);
  assertAnonymousBatch(webPost.body, "rewrite POST batch");
  assertAnonymousBatch(apiPost.body, "API POST batch");
  assert(JSON.stringify(webPost.body) === JSON.stringify(apiPost.body), "POST batch rewrite y API directo difieren");

  for (const [name, headers] of [
    ["X-PIKI-Session", { "x-piki-session": "ci-invalid-session" }],
    ["cookie", { cookie: "piki_customer_session=ci-invalid-session" }],
  ]) {
    const result = await call(getUrl(apiOrigin), { headers });
    assert(result.response.status === 200, `${name}: HTTP ${result.response.status}`);
    assertAnonymousEnvelope(result.body, `${name} inválida`);
  }

  console.log(JSON.stringify({
    ok: true,
    checks: ["rewrite_get", "direct_get", "rewrite_post_batch", "direct_post_batch", "invalid_header_session", "invalid_cookie_session"],
    webOrigin,
    apiOrigin,
    readOnly: true,
  }, null, 2));
}

main().catch((error) => {
  console.error(JSON.stringify({ ok: false, error: error instanceof Error ? error.message : String(error) }));
  process.exitCode = 1;
});
