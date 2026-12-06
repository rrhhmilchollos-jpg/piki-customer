import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { afterEach, describe, expect, it, vi } from "vitest";

function basic(body: string, contentType = "text/html", extra: Record<string, string> = {}) {
  const response = new Response(body, { headers: { "content-type": contentType, ...extra } });
  Object.defineProperty(response, "type", { value: "basic" });
  return response;
}

function lifecycle(fetcher: (request: Request) => Promise<Response> = async () => basic("CURRENT")) {
  const listeners = new Map<string, (event: { waitUntil(work: Promise<unknown>): void }) => void>();
  const data = new Map<string, Map<string, Response>>([
    ["piki-customer-old", new Map([
      ["https://pikidelivery.com/", basic("OLD_HTML")],
      ["https://pikidelivery.com/release.json", basic("OLD_RELEASE", "application/json")],
      ["https://pikidelivery.com/assets/Checkout-oldhash.js", basic("OLD_LAZY_CHECKOUT_JS", "application/javascript")],
      ["https://pikidelivery.com/assets/index-fakehash.js", basic("OLD_HTML_IN_ASSET_PATH", "text/html")],
    ])],
    ["piki-customer-current", new Map([["https://pikidelivery.com/", basic("CURRENT_HTML")]])],
    ["other-origin-app-cache", new Map([["https://pikidelivery.com/", basic("UNRELATED")]])],
  ]);
  const caches = {
    keys: async () => [...data.keys()],
    delete: vi.fn(async (name: string) => data.delete(name)),
    open: async (name: string) => {
      if (!data.has(name)) data.set(name, new Map());
      const cache = data.get(name)!;
      return {
        keys: async () => [...cache.keys()].map(url => new Request(url)),
        match: async (request: Request) => cache.get(request.url),
        put: async (request: Request, response: Response) => { cache.set(request.url, response); },
      };
    },
  };
  const client = { url: "https://pikidelivery.com/", navigate: vi.fn(), postMessage: vi.fn() };
  const skipWaiting = vi.fn(async () => undefined);
  const claim = vi.fn(async () => undefined);
  const fetchMock = vi.fn(fetcher);
  const template = readFileSync(new URL("../../public/sw.template.js", import.meta.url), "utf8")
    .replace("__BUILD_ID__", "current").replace("__CACHE_PREFIX__", "piki-customer")
    .replace("__APP_SHELL__", JSON.stringify(["/", "/assets/index-currenthash.js"]));
  runInNewContext(template, {
    self: { location: { origin: "https://pikidelivery.com" }, clients: { claim, matchAll: async () => [client] }, skipWaiting,
      addEventListener: (name: string, listener: typeof listeners extends Map<string, infer V> ? V : never) => listeners.set(name, listener) },
    caches, fetch: fetchMock, Request, Response, URL, Error, AbortController, setTimeout, clearTimeout, console,
  });
  const dispatch = (event: string) => {
    let pending: Promise<unknown> | undefined;
    listeners.get(event)!({ waitUntil: work => { pending = work; } });
    return pending!;
  };
  return { data, caches, client, skipWaiting, claim, fetchMock, dispatch };
}

afterEach(() => vi.useRealTimers());

describe("safe customer worker activation", () => {
  it("claims clients and announces the build but never navigates even the public Home", async () => {
    const sw = lifecycle();
    await sw.dispatch("activate");
    expect(sw.claim).toHaveBeenCalledOnce();
    expect(sw.client.postMessage).toHaveBeenCalledWith({ type: "PIKI_SW_ACTIVATED", buildId: "current" });
    expect(sw.client.navigate).not.toHaveBeenCalled();
  });
  it("retires only old customer cache names, retaining hashed checkout chunks but not stale HTML or release", async () => {
    const sw = lifecycle();
    await sw.dispatch("activate");
    expect(sw.caches.delete).toHaveBeenCalledExactlyOnceWith("piki-customer-old");
    expect(sw.data.has("other-origin-app-cache")).toBe(true);
    const current = sw.data.get("piki-customer-current")!;
    expect(await current.get("https://pikidelivery.com/")!.text()).toBe("CURRENT_HTML");
    expect(current.has("https://pikidelivery.com/release.json")).toBe(false);
    expect(current.has("https://pikidelivery.com/assets/index-fakehash.js")).toBe(false);
    expect(await current.get("https://pikidelivery.com/assets/Checkout-oldhash.js")!.text()).toBe("OLD_LAZY_CHECKOUT_JS");
  });
  it("installs only a complete credential-free, redirect-free same-origin shell before skipWaiting", async () => {
    const sw = lifecycle();
    await sw.dispatch("install");
    expect(sw.skipWaiting).toHaveBeenCalledOnce();
    expect(sw.fetchMock.mock.calls).toHaveLength(2);
    for (const [request] of sw.fetchMock.mock.calls) {
      expect(new URL(request.url).origin).toBe("https://pikidelivery.com");
      expect(request.credentials).toBe("omit");
      expect(request.redirect).toBe("error");
      expect(request.cache).toBe("no-store");
    }
  });
  it("rejects private shell data and leaves the old active worker/cache intact", async () => {
    vi.useFakeTimers();
    const sw = lifecycle(async () => basic("PRIVATE", "text/html", { "cache-control": "private, no-store" }));
    const result = sw.dispatch("install");
    const rejected = expect(result).rejects.toThrow(/CACHE_UNSAFE/);
    await vi.runAllTimersAsync();
    await rejected;
    expect(sw.skipWaiting).not.toHaveBeenCalled();
    expect(sw.caches.delete).not.toHaveBeenCalled();
    expect(sw.data.has("piki-customer-old")).toBe(true);
  });
  it("does not activate a shell when a mandatory redirect/network request fails", async () => {
    vi.useFakeTimers();
    const sw = lifecycle(async () => { throw new Error("REDIRECT_DISALLOWED"); });
    const result = sw.dispatch("install");
    const rejected = expect(result).rejects.toThrow("REDIRECT_DISALLOWED");
    await vi.runAllTimersAsync(); await rejected;
    expect(sw.skipWaiting).not.toHaveBeenCalled();
    expect(sw.fetchMock).toHaveBeenCalledTimes(3);
  });
});
