import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { customerSessionHeaders, CUSTOMER_PRIVATE_AUTH_REQUIRED } from "./customerSessionHeaders";
import { connectCustomerRealtime } from "./realtime";
const flush = async () => { for (let i = 0; i < 15; i += 1) await Promise.resolve(); };
function storage() {
  const map = new Map<string, string>();
  return { getItem: vi.fn((key: string) => map.get(key) ?? null), setItem: vi.fn((key: string, value: string) => { map.set(key, value); }), removeItem: vi.fn((key: string) => { map.delete(key); }) };
}
beforeEach(() => {
  vi.useFakeTimers(); vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("localStorage", storage()); vi.stubGlobal("sessionStorage", storage());
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
describe("shared tRPC credentials for customer SSE/REST", () => {
  it("sends the existing session and only the existing named bearer cookie", () => {
    localStorage.setItem("piki-customer-session", "mock-customer-session");
    sessionStorage.setItem("manus-cookie", "unrelated=do-not-send; app_session_id=mock-bearer; other=value");
    expect(customerSessionHeaders({ "Last-Event-ID": "cursor" })).toEqual({ "X-PIKI-Surface": "customer", "X-PIKI-Session": "mock-customer-session", Authorization: "Bearer mock-bearer", "Last-Event-ID": "cursor" });
    expect(customerSessionHeaders()).not.toHaveProperty("Cookie");
  });
  it("does not fabricate credentials and tolerates unavailable storage", () => {
    expect(customerSessionHeaders()).toEqual({ "X-PIKI-Surface": "customer" });
    vi.stubGlobal("localStorage", { getItem() { throw new Error("blocked"); } });
    expect(customerSessionHeaders()).toEqual({ "X-PIKI-Surface": "customer" });
  });
});
describe("private fetch SSE (all responses mocked)", () => {
  it.each([401, 403])("stops after %i, emits denial and never retries/delivers private events", async status => {
    const denied = vi.fn(); window.addEventListener(CUSTOMER_PRIVATE_AUTH_REQUIRED, denied);
    const request = vi.fn(async () => new Response('{}', { status })); vi.stubGlobal("fetch", request);
    localStorage.setItem("piki-customer-session", "existing-token");
    const onEvent = vi.fn(); const stop = connectCustomerRealtime(onEvent, { isCurrent: () => true, accountKey: "A" });
    await flush(); await vi.advanceTimersByTimeAsync(60_000);
    expect(request).toHaveBeenCalledOnce(); expect(onEvent).not.toHaveBeenCalled(); expect(denied).toHaveBeenCalledOnce();
    expect((denied.mock.calls[0][0] as CustomEvent).detail.status).toBe(status);
    expect(request.mock.calls[0][1]).toMatchObject({ credentials: "include", headers: { "X-PIKI-Surface": "customer", "X-PIKI-Session": "existing-token" } });
    expect(localStorage.removeItem).not.toHaveBeenCalled(); stop();
  });
  it("does not request SSE without a current verified epoch", async () => {
    const request = vi.fn(); vi.stubGlobal("fetch", request);
    const stop = connectCustomerRealtime(vi.fn(), { isCurrent: () => false }); await flush();
    expect(request).not.toHaveBeenCalled(); stop();
  });
  it("drops a late old-session SSE response and does not reconnect it", async () => {
    let resolve!: (response: Response) => void; let current = true;
    const request = vi.fn(() => new Promise<Response>(r => { resolve = r; })); vi.stubGlobal("fetch", request);
    const onEvent = vi.fn(); const stop = connectCustomerRealtime(onEvent, { isCurrent: () => current, accountKey: "A" });
    current = false;
    resolve(new Response('id: old-id\ndata: {"type":"order.status_changed","payload":{"message":"private A"}}\n\n', { headers: { "content-type": "text/event-stream" } }));
    await flush(); await vi.advanceTimersByTimeAsync(10_000);
    expect(request).toHaveBeenCalledOnce(); expect(onEvent).not.toHaveBeenCalled(); expect(sessionStorage.setItem).not.toHaveBeenCalled(); stop();
  });
  it("accepts valid events and scopes replay cursors per account", async () => {
    sessionStorage.setItem("piki-realtime-last-event:customer:A", "A-cursor");
    const request = vi.fn(async () => new Response('id: B-next\ndata: {"type":"order.status_changed","payload":{"message":"B update"}}\n\n', { headers: { "content-type": "text/event-stream" } })); vi.stubGlobal("fetch", request);
    const onEvent = vi.fn(); const stop = connectCustomerRealtime(onEvent, { accountKey: "B" }); await flush(); stop();
    expect(onEvent).toHaveBeenCalledOnce();
    expect(request.mock.calls[0][1].headers).not.toHaveProperty("Last-Event-ID");
    expect(sessionStorage.getItem("piki-realtime-last-event:customer:B")).toBe("B-next");
    expect(sessionStorage.getItem("piki-realtime-last-event:customer:A")).toBe("A-cursor");
  });
  it("transient errors reconnect only until cleanup and cancel their timer", async () => {
    const request = vi.fn(async () => new Response('{}', { status: 503 })); vi.stubGlobal("fetch", request);
    const stop = connectCustomerRealtime(vi.fn()); await flush(); await vi.advanceTimersByTimeAsync(1_500);
    expect(request).toHaveBeenCalledTimes(2); stop(); await vi.advanceTimersByTimeAsync(30_000);
    expect(request).toHaveBeenCalledTimes(2); expect(vi.getTimerCount()).toBe(0);
  });
});


describe("GPS SSE lifecycle and wire format", () => {
  it("uses the same API origin as native tRPC, never the localhost WebView API", async () => {
    const { customerRealtimeUrl } = await import("./realtime");
    expect(customerRealtimeUrl(false, "https://api.example.test/")).toBe("/api/v1/realtime/events");
    expect(customerRealtimeUrl(true, "https://api.example.test/")).toBe("https://api.example.test/api/v1/realtime/events");
    expect(customerRealtimeUrl(true, "")).toBe("https://api.pikidelivery.com/api/v1/realtime/events");
  });
  it("dispatches ready on initial connection and reconnect without treating it as GPS", async () => {
    const ready = vi.fn(); const event = vi.fn();
    window.addEventListener("piki:realtime-ready", ready);
    const request = vi.fn(async () => new Response('event: ready\ndata: {"channel":"customer"}\n\n', { headers: { "content-type": "text/event-stream" } })); vi.stubGlobal("fetch", request);
    const stop = connectCustomerRealtime(event, { accountKey: "gps-fixture" }); await flush();
    expect(ready).toHaveBeenCalledOnce(); expect(event).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1_500); expect(ready).toHaveBeenCalledTimes(2);
    expect(sessionStorage.setItem).not.toHaveBeenCalled(); stop(); await flush(); expect(vi.getTimerCount()).toBe(0);
  });
  it("parses named GPS frames across CRLF and UTF-8 byte boundaries, comments and multiline data", async () => {
    const wire = ': heartbeat\r\nevent: ready\r\ndata: {"channel":"customer"}\r\n\r\nid:gps-cursor\r\nevent:rider.location_updated\r\ndata:{"type":"rider.location_updated",\r\ndata: "payload":{"publicCode":"order-fixture","name":"María"}}\r\n\r\n';
    const bytes = new TextEncoder().encode(wire);
    const body = new ReadableStream<Uint8Array>({ start(controller) { for (const byte of bytes) controller.enqueue(new Uint8Array([byte])); controller.close(); } });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(body, { headers: { "content-type": "text/event-stream" } })));
    const event = vi.fn(); const ready = vi.fn(); window.addEventListener("piki:realtime-ready", ready);
    const stop = connectCustomerRealtime(event, { accountKey: "gps-fixture" });
    for (let i = 0; i < 50; i++) await flush(); stop();
    expect(ready).toHaveBeenCalledOnce(); expect(event).toHaveBeenCalledExactlyOnceWith({ type: "rider.location_updated", payload: { publicCode: "order-fixture", name: "María" } });
    expect(sessionStorage.getItem("piki-realtime-last-event:customer:gps-fixture")).toBe("gps-cursor");
  });
  it("rejects malformed frames and a ready for another surface", async () => {
    const wire = 'event:ready\ndata:{"channel":"admin"}\n\ndata:{bad json}\n\ndata:{"type":"rider.location_updated","payload":[]}\n\ndata:null\n\ndata:{"payload":{}}\n\n';
    vi.stubGlobal("fetch", vi.fn(async () => new Response(wire, { headers: { "content-type": "text/event-stream" } })));
    const event = vi.fn(); const ready = vi.fn(); window.addEventListener("piki:realtime-ready", ready);
    const stop = connectCustomerRealtime(event); await flush(); stop();
    expect(event).not.toHaveBeenCalled(); expect(ready).not.toHaveBeenCalled();
  });
  it("aborts a silently stalled stream and reconnects while preserving only its account cursor", async () => {
    const cancelled = vi.fn(); const signals: AbortSignal[] = [];
    const request = vi.fn(async (_url, options) => {
      signals.push(options.signal);
      return new Response(new ReadableStream({ cancel: cancelled }), { headers: { "content-type": "text/event-stream" } });
    }); vi.stubGlobal("fetch", request);
    const stop = connectCustomerRealtime(vi.fn(), { accountKey: "gps-fixture" }); await flush();
    await vi.advanceTimersByTimeAsync(45_000); expect(signals[0].aborted).toBe(true); expect(cancelled).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(1_500); expect(request).toHaveBeenCalledTimes(2);
    stop(); await flush(); expect(signals[1].aborted).toBe(true); expect(vi.getTimerCount()).toBe(0);
  });
  it("keeps an active heartbeat stream open but never emits heartbeat as a GPS fix", async () => {
    let stream!: ReadableStreamDefaultController<Uint8Array>;
    vi.stubGlobal("fetch", vi.fn(async () => new Response(new ReadableStream<Uint8Array>({ start(c) { stream = c; } }), { headers: { "content-type": "text/event-stream" } })));
    const event = vi.fn(); const stop = connectCustomerRealtime(event); await flush();
    for (let i = 0; i < 3; i++) { await vi.advanceTimersByTimeAsync(20_000); stream.enqueue(new TextEncoder().encode(': heartbeat\n\n')); await flush(); }
    expect(fetch).toHaveBeenCalledOnce(); expect(event).not.toHaveBeenCalled(); stop(); await flush(); expect(vi.getTimerCount()).toBe(0);
  });
  it("drops queued reader chunks after session change and cleans the stream on stop", async () => {
    let stream!: ReadableStreamDefaultController<Uint8Array>; let current = true;
    vi.stubGlobal("fetch", vi.fn(async () => new Response(new ReadableStream<Uint8Array>({ start(c) { stream = c; } }), { headers: { "content-type": "text/event-stream" } })));
    const event = vi.fn(); const stop = connectCustomerRealtime(event, { isCurrent: () => current }); await flush();
    current = false;
    stream.enqueue(new TextEncoder().encode('id:old-private\ndata:{"type":"rider.location_updated","payload":{"publicCode":"old-order"}}\n\n'));
    await flush(); stop(); await flush();
    expect(event).not.toHaveBeenCalled(); expect(sessionStorage.setItem).not.toHaveBeenCalled(); expect(vi.getTimerCount()).toBe(0);
  });
});


describe("canonical guest own-order POST SSE", () => {
  const guestOrder = { publicCode: "guest-order-fixture", guestToken: "opaque-offline-guest-token-0123456789" };
  it("puts the scoped guest credential only in POST body, never URL/header/storage", async () => {
    const request = vi.fn(async () => new Response('event:ready\ndata:{"channel":"customer"}\n\nid:guest-next\ndata:{"type":"rider.location_updated","payload":{"publicCode":"guest-order-fixture"}}\n\n', { headers: { "content-type": "text/event-stream" } })); vi.stubGlobal("fetch", request);
    const event = vi.fn(); const stop = connectCustomerRealtime(event, { guestOrder, isCurrent: () => true }); await flush();
    expect(request.mock.calls[0][0]).toBe("/api/v1/realtime/events");
    const options = request.mock.calls[0][1];
    expect(options).toMatchObject({ method: "POST", cache: "no-store", credentials: "include", headers: { Accept: "text/event-stream", "Content-Type": "application/json", "X-PIKI-Surface": "customer" } });
    expect(JSON.parse(options.body)).toEqual({ surface: "customer", ...guestOrder });
    expect(JSON.stringify(options.headers)).not.toContain(guestOrder.guestToken);
    expect(sessionStorage.setItem).not.toHaveBeenCalled(); expect(event).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(1_500);
    expect(request.mock.calls[1][1].headers["Last-Event-ID"]).toBe("guest-next");
    stop(); await flush();
    const stopNew = connectCustomerRealtime(vi.fn(), { guestOrder: { ...guestOrder, guestToken: "different-opaque-offline-token-012345" } }); await flush(); stopNew();
    expect(request.mock.calls[2][1].headers).not.toHaveProperty("Last-Event-ID");
  });
  it.each([401, 403])("closes denied guest tracking on %i without prompting global account login or retry", async status => {
    const denied = vi.fn(); const accountLogin = vi.fn(); window.addEventListener(CUSTOMER_PRIVATE_AUTH_REQUIRED, accountLogin);
    const request = vi.fn(async () => new Response('{}', { status })); vi.stubGlobal("fetch", request);
    const stop = connectCustomerRealtime(vi.fn(), { guestOrder, onDenied: denied }); await flush();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(denied).toHaveBeenCalledExactlyOnceWith(status); expect(accountLogin).not.toHaveBeenCalled();
    expect(request).toHaveBeenCalledOnce(); stop(); expect(vi.getTimerCount()).toBe(0);
  });
  it("preserves snapshot fallback on an unavailable SSE endpoint without persisting credentials", async () => {
    const denied = vi.fn(); vi.stubGlobal("fetch", vi.fn(async () => new Response('{}', { status: 404 })));
    const stop = connectCustomerRealtime(vi.fn(), { guestOrder, onDenied: denied }); await flush();
    expect(denied).not.toHaveBeenCalled(); expect(sessionStorage.setItem).not.toHaveBeenCalled();
    stop(); await flush(); expect(vi.getTimerCount()).toBe(0);
  });
});
