import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";

const CACHE_NAME = "piki-customer-testbuild";
const template = readFileSync(new URL("../../public/sw.template.js", import.meta.url), "utf8")
  .replace("__BUILD_ID__", "testbuild")
  .replace("__CACHE_PREFIX__", "piki-customer")
  .replace("__APP_SHELL__", JSON.stringify(["/", "/assets/current.js"]));

type RequestShape = { url: string; method: string; mode: string; headers: Headers };
type WorkerEvent = {
  request?: RequestShape;
  data?: { type: string };
  respondWith?: (response: Promise<Response>) => void;
  waitUntil: (work: Promise<unknown>) => void;
};

function worker(current: Record<string, string>, online = false) {
  const listeners = new Map<string, (event: WorkerEvent) => void>();
  const legacy = { "/": "OLD_SELECT_HTML", "/assets/current.js": "OLD_ASSET" };
  const match = vi.fn(async (request: string | RequestShape, options?: { cacheName?: string }) => {
    const key = typeof request === "string" ? request : new URL(request.url).pathname;
    const data: Record<string, string> = options?.cacheName === CACHE_NAME ? current : legacy;
    return data[key] === undefined ? undefined : new Response(data[key]);
  });
  const remove = vi.fn(async () => true);
  const put = vi.fn(async () => undefined);
  const skipWaiting = vi.fn(async () => undefined);
  const fetchMock = vi.fn(async () => {
    if (!online) throw new Error("OFFLINE_TEST");
    const response = new Response("CURRENT_NETWORK");
    Object.defineProperty(response, "type", { value: "basic" });
    return response;
  });
  const caches = {
    match,
    open: vi.fn(async () => ({ put, keys: async () => [], match: async () => undefined })),
    keys: vi.fn(async () => ["piki-customer-old", CACHE_NAME, "other-role-cache"]),
    delete: remove,
  };
  class StubRequest {
    url: string;
    constructor(request: RequestShape | string) {
      this.url = typeof request === "string" ? request : request.url;
    }
  }
  runInNewContext(template, {
    self: {
      location: { origin: "https://pikidelivery.com" },
      addEventListener: (name: string, listener: (event: WorkerEvent) => void) => listeners.set(name, listener),
      clients: { claim: vi.fn(async () => undefined), matchAll: vi.fn(async () => []) },
      skipWaiting,
    },
    caches,
    fetch: fetchMock,
    Request: StubRequest,
    Response,
    URL,
    AbortController,
    setTimeout,
    clearTimeout,
    console,
  });

  function request(path: string, mode = "cors", headers = new Headers()) {
    let response: Promise<Response> | undefined;
    const pending: Promise<unknown>[] = [];
    listeners.get("fetch")!({
      request: { url: `https://pikidelivery.com${path}`, method: "GET", mode, headers },
      respondWith: (work) => { response = work; },
      waitUntil: (work) => { pending.push(work); },
    });
    return { response, pending };
  }

  return { request, match, fetchMock, remove, skipWaiting, listeners };
}

function expectScoped(match: ReturnType<typeof worker>["match"]) {
  expect(match.mock.calls.length).toBeGreaterThan(0);
  for (const call of match.mock.calls) expect(call[1]?.cacheName).toBe(CACHE_NAME);
}

describe("Customer service worker cache isolation", () => {
  it("uses only the current offline navigation shell, never another prefix", async () => {
    const sw = worker({ "/": "CURRENT_SEARCH_HTML" });
    expect(await (await sw.request("/", "navigate").response!).text()).toBe("CURRENT_SEARCH_HTML");
    expectScoped(sw.match);
  });

  it("does not fall back to a legacy shell when its current shell is absent", async () => {
    const sw = worker({});
    const response = await sw.request("/", "navigate").response!;
    expect(response.type).toBe("error");
    expect(await response.text()).not.toContain("OLD_SELECT_HTML");
    expectScoped(sw.match);
  });

  it("returns the current cached asset instead of a legacy asset", async () => {
    const sw = worker({ "/assets/current.js": "CURRENT_ASSET" });
    expect(await (await sw.request("/assets/current.js").response!).text()).toBe("CURRENT_ASSET");
    expect(sw.fetchMock).not.toHaveBeenCalled();
    expectScoped(sw.match);
  });

  it("fetches an uncached asset online rather than selecting another cache", async () => {
    const sw = worker({}, true);
    expect(await (await sw.request("/assets/current.js").response!).text()).toBe("CURRENT_NETWORK");
    expect(sw.fetchMock).toHaveBeenCalledOnce();
    expectScoped(sw.match);
  });

  it("does not supply an HTML shell as an offline asset and scopes the fallback lookup", async () => {
    const sw = worker({ "/": "CURRENT_SEARCH_HTML" });
    await expect(sw.request("/assets/current.js").response!).rejects.toThrow("OFFLINE_TEST");
    expect(sw.match).toHaveBeenCalledTimes(2);
    expectScoped(sw.match);
  });

  it("activates a fully cached worker immediately after installation", async () => {
    const sw = worker({}, true);
    let pending: Promise<unknown> | undefined;
    sw.listeners.get("install")!({ waitUntil: (work) => { pending = work; } });
    await pending;
    expect(sw.skipWaiting).toHaveBeenCalledOnce();
  });

  it("never intercepts API or authenticated requests", () => {
    const sw = worker({});
    expect(sw.request("/api/v1/catalog/restaurants").response).toBeUndefined();
    expect(sw.request("/release.json?piki_release=next").response).toBeUndefined();
    expect(sw.request("/sw.js").response).toBeUndefined();
    expect(sw.request("/", "navigate", new Headers({ "cache-control": "no-cache" })).response).toBeUndefined();
    expect(sw.request("/assets/current.js", "cors", new Headers({ authorization: "Bearer test-only" })).response).toBeUndefined();
    expect(sw.match).not.toHaveBeenCalled();
    expect(sw.fetchMock).not.toHaveBeenCalled();
  });

  it("cleans only obsolete Customer caches, not another application prefix", async () => {
    const sw = worker({});
    let pending: Promise<unknown> | undefined;
    sw.listeners.get("activate")!({ waitUntil: (work) => { pending = work; } });
    await pending;
    expect(sw.remove).toHaveBeenCalledExactlyOnceWith("piki-customer-old");
    expect(sw.remove).not.toHaveBeenCalledWith("other-role-cache");
    expect(sw.skipWaiting).not.toHaveBeenCalled();
  });
});
