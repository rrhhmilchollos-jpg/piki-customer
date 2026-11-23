import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer, request } from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const entry = "api/seo-route/[kind]/[slug]";
const catalogueUrl = "https://api.pikidelivery.com/api/v1/catalog/restaurants";

async function exerciseEmitted(outputDir) {
  const catalogueCalls = [];
  const fixture = {
    restaurants: [{
      _id: "fixture-burger",
      slug: "burger-canals",
      name: "Burger Canals",
      locality: "Canals",
      category: "Hamburguesas",
      isActive: true,
      onboardingStatus: "approved",
      availabilityStatus: "available",
      listingType: "official_partner",
      fulfillmentMode: "partner_delivery",
      menu: [{ id: "fixture-dish", name: "Hamburguesa", price: 8 }],
    }],
  };
  // No fetch implementation is allowed to reach the network, including during import.
  globalThis.fetch = async (url, options) => {
    catalogueCalls.push({ url: String(url), options });
    assert.equal(String(url), catalogueUrl, "unexpected network request");
    return new Response(JSON.stringify(fixture), { status: 200 });
  };

  // This is native Node ESM loading emitted JS, without a TypeScript loader or bundler.
  const { default: handler } = await import(pathToFileURL(path.join(outputDir, `${entry}.js`)).href);
  assert.equal(typeof handler, "function");
  assert.equal(catalogueCalls.length, 0, "import must not fetch the catalogue");

  const server = createServer((req, res) => {
    Promise.resolve(handler(req, res)).catch(error => {
      res.writeHead(500);
      res.end(String(error));
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const send = (method, url) => new Promise((resolve, reject) => {
    const req = request({ hostname: "127.0.0.1", port: address.port, method, path: url }, res => {
      const chunks = [];
      res.on("data", chunk => chunks.push(chunk));
      res.on("error", reject);
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString("utf8") }));
    });
    req.on("error", reject);
    req.end();
  });

  try {
    const rejected = await send("POST", "/api/seo-route/restaurantes/burger-canals");
    assert.equal(rejected.status, 405);
    assert.equal(rejected.headers.allow, "GET, HEAD");
    const missing = await send("GET", "/api/seo-route/unknown/burger-canals");
    assert.equal(missing.status, 404);
    assert.match(missing.headers["x-robots-tag"], /noindex/);
    const malformed = await send("GET", "/api/seo-route/restaurantes/burger%2Fcanals");
    assert.equal(malformed.status, 404);
    assert.equal(catalogueCalls.length, 0, "405 and invalid routes must precede catalogue access");

    const page = await send("GET", "/api/seo-route/restaurantes/burger-canals");
    assert.equal(page.status, 200);
    assert.match(page.headers["content-type"], /text\/html/);
    assert.match(page.body, /<h1>Burger Canals<\/h1>/);
    assert.match(page.body, /Hamburguesa/);
    assert.equal(catalogueCalls.length, 1);
    assert.equal(catalogueCalls[0].url, catalogueUrl);
    assert.equal(catalogueCalls[0].options.credentials, undefined);
    assert.deepEqual(catalogueCalls[0].options.headers, { Accept: "application/json", "Cache-Control": "no-cache" });

    // The sitemap also exercises the imported JSON data, not just its loading.
    const sitemap = await send("GET", "/api/seo-route/sitemap.xml/_");
    assert.equal(sitemap.status, 200);
    assert.match(sitemap.headers["content-type"], /application\/xml/);
    assert.match(sitemap.body, /\/noticias\/comprobar-cobertura-xativa<\/loc>/);
    assert.match(sitemap.body, /\/restaurantes\/burger-canals<\/loc>/);
    assert.equal(catalogueCalls.length, 2);
    console.log("Node ESM SEO route: import, 405/404 without catalogue, fixture GET and sitemap passed.");
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
}

if (process.argv[2] === "--run-emitted") {
  await exerciseEmitted(process.argv[3]);
} else {
  const outputDir = mkdtempSync(path.join(os.tmpdir(), "piki-seo-node-esm-"));
  // Do not inherit NODE_OPTIONS, catalogue configuration, tokens or other credentials.
  const env = { PATH: process.env.PATH || "" };
  try {
    execFileSync(process.execPath, [
      path.join(projectRoot, "node_modules/typescript/bin/tsc"),
      "--target", "ES2022", "--module", "ESNext", "--moduleResolution", "bundler",
      "--resolveJsonModule", "--esModuleInterop", "--skipLibCheck", "--strict",
      "--noEmitOnError", "--types", "node", "--rootDir", projectRoot, "--outDir", outputDir,
      path.join(projectRoot, `${entry}.ts`),
    ], { cwd: projectRoot, env, stdio: "inherit", timeout: 120_000 });
    writeFileSync(path.join(outputDir, "package.json"), '{"type":"module"}\n');
    execFileSync(process.execPath, [fileURLToPath(import.meta.url), "--run-emitted", outputDir], {
      cwd: projectRoot, env, stdio: "inherit", timeout: 30_000,
    });
  } finally {
    rmSync(outputDir, { recursive: true, force: true });
  }
}
