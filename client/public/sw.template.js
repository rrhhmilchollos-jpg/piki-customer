const BUILD_ID = "__BUILD_ID__";
const CACHE_PREFIX = "__CACHE_PREFIX__-";
const CACHE_NAME = `${CACHE_PREFIX}${BUILD_ID}`;
const APP_SHELL = __APP_SHELL__;
const CONTROL_PATHS = new Set(["/sw.js", "/release.json", "/manifest.json", "/manifest-riders.json", "/manifest-partners.json", "/manifest-admin.json", "/piki-official-mascot-192.png", "/piki-official-mascot-512.png"]);

function isControlRequest(request, url) {
  return CONTROL_PATHS.has(url.pathname)
    || url.pathname.startsWith("/api/") || url.pathname.startsWith("/piki-api/")
    || url.pathname.startsWith("/auth/")
    || request.headers.has("authorization")
    || /\b(?:no-store|no-cache)\b/i.test(request.headers.get("cache-control") || "")
    || ["no-store", "reload", "no-cache"].includes(request.cache);
}

function canCache(response) {
  const cacheControl = response.headers.get("cache-control") || "";
  return response.ok
    && response.type === "basic"
    && !response.headers.has("authorization")
    && !response.headers.has("set-cookie")
    && !/\b(?:no-store|private)\b/i.test(cacheControl);
}

const CACHE_RETRY_LIMIT = 3;
const CACHE_REQUEST_TIMEOUT_MS = 12_000;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchForCache(asset) {
  let lastError;
  for (let attempt = 0; attempt < CACHE_RETRY_LIMIT; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), CACHE_REQUEST_TIMEOUT_MS);
    try {
      const url = new URL(asset, self.location.origin);
      if (url.origin !== self.location.origin) throw new Error(`CACHE_CROSS_ORIGIN_${asset}`);
      const response = await fetch(new Request(url.href, { cache: "no-store", credentials: "omit", redirect: "error" }), { signal: controller.signal });
      if (!response.ok) throw new Error(`CACHE_${response.status}_${asset}`);
      if (!canCache(response)) throw new Error(`CACHE_UNSAFE_${asset}`);
      return response;
    } catch (error) {
      lastError = error;
      if (attempt + 1 < CACHE_RETRY_LIMIT) await sleep(250 * (2 ** attempt));
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError instanceof Error ? lastError : new Error(`CACHE_FAILED_${asset}`);
}

async function cacheAppShell(cache) {
  for (const asset of APP_SHELL) {
    const response = await fetchForCache(asset);
    await cache.put(new Request(new URL(asset, self.location.origin).href), response);
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // A failed install leaves the prior worker active. Never activate a partial
    // or cross-surface shell. Only public, credential-free assets are fetched.
    await cacheAppShell(cache);
    // Taking control does NOT reload a page or discard its in-memory basket.
    // The page coordinator applies a build-scoped reload only when safe.
    await self.skipWaiting();
  })());
});

function isImmutableAppAsset(request, response) {
  const url = new URL(request.url);
  const type = response?.headers.get("content-type") || "";
  return url.origin === self.location.origin
    && /^\/assets\/[^/]+-[\w-]+\.(?:js|css)$/.test(url.pathname)
    && !url.search && canCache(response)
    && (/\.js$/.test(url.pathname) ? /(?:javascript|ecmascript)/i.test(type) : /text\/css/i.test(type));
}

async function retireOldCustomerCaches() {
  const keys = await caches.keys();
  const current = await caches.open(CACHE_NAME);
  for (const key of keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)) {
    const old = await caches.open(key);
    // A still-open old tab may need a lazy chunk during checkout. Retain only
    // immutable hashed JS/CSS, never old HTML, manifests, release or API data.
    for (const request of await old.keys()) {
      const response = await old.match(request);
      if (response && isImmutableAppAsset(request, response) && !(await current.match(request))) {
        await current.put(request, response);
      }
    }
    await caches.delete(key);
  }
}

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    await retireOldCustomerCaches();
    await self.clients.claim();
    const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    clients.forEach((client) => {
      client.postMessage({ type: "PIKI_SW_ACTIVATED", buildId: BUILD_ID });
    });
  })());
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") event.waitUntil(self.skipWaiting());
  if (event.data?.type === "GET_BUILD_ID") event.source?.postMessage({ type: "PIKI_SW_BUILD_ID", buildId: BUILD_ID });
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || isControlRequest(request, url)) return;

  if (request.mode === "navigate") {
    event.respondWith(fetch(new Request(request, { cache: "no-store" })).catch(async () => (await caches.match("/", { cacheName: CACHE_NAME })) || Response.error()));
    return;
  }

  event.respondWith((async () => {
    const cached = await caches.match(request, { cacheName: CACHE_NAME });
    if (cached) return cached;
    let response;
    try {
      response = await fetch(request);
    } catch (error) {
      const fallback = await caches.match("/", { cacheName: CACHE_NAME });
      if (fallback && request.mode === "navigate") return fallback;
      throw error;
    }
    if (canCache(response) && url.pathname.startsWith("/assets/")) {
      const cache = await caches.open(CACHE_NAME);
      event.waitUntil(cache.put(request, response.clone()));
    }
    return response;
  })());
});

self.addEventListener("push", (event) => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch { payload = { body: event.data?.text() || "" }; }
  const title = typeof payload.title === "string" ? payload.title : "PIKI";
  const body = typeof payload.body === "string" ? payload.body : "Tienes una actualización.";
  const path = typeof payload.url === "string" && payload.url.startsWith("/") ? payload.url : "/";
  event.waitUntil(self.registration.showNotification(title, {
    body,
    icon: "/piki-delivery-192.png",
    badge: "/piki-delivery-192.png",
    tag: typeof payload.tag === "string" ? payload.tag : "piki-notification",
    renotify: Boolean(payload.renotify),
    data: { path },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.path || "/", self.location.origin).href;
  event.waitUntil((async () => {
    const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const existing = clients.find((client) => client.url.startsWith(self.location.origin));
    if (existing) { await existing.navigate(target).catch(() => undefined); return existing.focus(); }
    return self.clients.openWindow(target);
  })());
});

self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => clients.forEach((client) => client.postMessage({ type: "PIKI_PUSH_SUBSCRIPTION_CHANGED" }))));
});
