const BUILD_ID = "731b2a03fb44";
const CACHE_PREFIX = "piki-customer-";
const CACHE_NAME = `${CACHE_PREFIX}${BUILD_ID}`;
const APP_SHELL = ["/","/riders","/partners","/admin","/manifest.json","/manifest-riders.json","/manifest-partners.json","/manifest-admin.json","/piki-mascot-192.png","/piki-mascot-512.png","/piki-hero.webp"];
const CONTROL_PATHS = new Set(["/sw.js", "/release.json", "/manifest.json", "/manifest-riders.json", "/manifest-partners.json", "/manifest-admin.json", "/piki-official-mascot-192.png", "/piki-official-mascot-512.png"]);

function isControlRequest(request, url) {
  return CONTROL_PATHS.has(url.pathname)
    || url.pathname.startsWith("/api/") || url.pathname.startsWith("/piki-api/")
    || url.pathname.startsWith("/auth/")
    || request.headers.has("authorization")
    || request.headers.get("cache-control") === "no-store";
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
      const response = await fetch(new Request(asset, { cache: "no-store" }), { signal: controller.signal });
      if (!response.ok) throw new Error(`CACHE_${response.status}_${asset}`);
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
    await cache.put(new Request(asset), response);
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Do not activate a partial shell: a transient network error retries, and
    // a persistent error makes this worker redundant instead of breaking the app.
    await cacheAppShell(cache);
    // Activate the complete shell immediately. Keeping an old worker waiting
    // can leave Android/PWA clients showing a retired Home indefinitely.
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME).map((key) => caches.delete(key)));
    await self.clients.claim();
    const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    clients.forEach((client) => {
      client.postMessage({ type: "PIKI_SW_ACTIVATED", buildId: BUILD_ID });
      // If an older worker rendered the retired Home before this worker took
      // control, reload only the public Home so the current bundle replaces it.
      const url = new URL(client.url);
      if (url.pathname === "/") void client.navigate(client.url);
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
