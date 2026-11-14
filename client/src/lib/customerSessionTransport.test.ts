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
