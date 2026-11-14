import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { QueryClient } from "@tanstack/react-query";
import { createCustomerIdentitySession, identitySafeFetch } from "./customerIdentitySession";
import { customerSessionHeaders } from "./customerSessionHeaders";

const source = readFileSync(new URL("../components/CustomerNotificationCenter.tsx", import.meta.url), "utf8");
const body = source.slice(source.indexOf('  const [open, setOpen]'), source.indexOf('  if (!authenticated) return null;'));
const js = ts.transpileModule(body, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
const meKey = [["auth", "me"], { type: "query" }];
const flush = async () => { for (let i = 0; i < 15; i += 1) await Promise.resolve(); };
const active: Array<() => void> = [];
function harness(authenticated = true, initialItems: any[] = [], unread = 0) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  client.setQueryData(meKey, { id: "A" }); let token = "A-token";
  const session = createCustomerIdentitySession(client, meKey, () => token);
  const states: any[] = [], setters: any[] = [], effects: any[] = [];
  const useState = (initial: any) => {
    const index = states.length; states.push(index === 1 ? initialItems : index === 2 ? unread : initial);
    const setter = vi.fn(value => { states[index] = typeof value === "function" ? value(states[index]) : value; }); setters.push(setter);
    return [states[index], setter];
  };
  const notify = vi.fn(status => { if (status === 401) session.requireSignIn(); });
  const context = { authenticated, useState, useRef: (value: any) => ({ current: value }), useCallback: (fn: any) => fn,
    useEffect: (fn: any) => { effects.push(fn); }, useQueryClient: () => client, getQueryKey: () => meKey, trpc: { auth: { me: {} } },
    customerIdentitySession: () => session, identitySafeFetch, customerSessionHeaders, notifyCustomerAuthRequired: notify,
    isPageVisible: () => true, isAbortError: (cause: any) => cause?.name === "AbortError", nextPollingDelay: () => 30_000 };
  const component = new Function(...Object.keys(context), `${js}\nreturn {load, markAllRead, openNotification, deniedRef};`)(...Object.values(context));
  active.push(() => { session.dispose(); client.clear(); });
  return { ...component, session, client, states, setters, effects, notify, token(next: string) { token = next; session.checkCredentials(); } };
}
beforeEach(() => {
  vi.useFakeTimers(); const windowMock = Object.assign(new EventTarget(), { setTimeout, clearTimeout, location: { assign: vi.fn() } });
  vi.stubGlobal("window", windowMock); vi.stubGlobal("document", new EventTarget());
  vi.stubGlobal("localStorage", { getItem: (key: string) => key === "piki-customer-session" ? "existing-token" : null, removeItem: vi.fn() });
  vi.stubGlobal("sessionStorage", { getItem: () => null });
});
afterEach(() => { for (const dispose of active.splice(0)) dispose(); vi.useRealTimers(); vi.unstubAllGlobals(); });
describe("real notification callbacks, offline AST harness (not DOM/E2E)", () => {
  it.each([401, 403])("cuts polling/focus/realtime retries after %i and erases only private UI items", async status => {
    const request = vi.fn(async () => new Response('{}', { status })); vi.stubGlobal("fetch", request);
    const h = harness(true, [{ id: "old-private" }], 1); const cleanup = h.effects[0](); await flush();
    expect(h.deniedRef.current).toBe(true); expect(h.states[1]).toEqual([]); expect(h.states[2]).toBe(0);
    await h.load(true); window.dispatchEvent(new Event("focus")); window.dispatchEvent(new Event("piki:realtime"));
    await vi.advanceTimersByTimeAsync(90_000);
    expect(request).toHaveBeenCalledOnce(); expect(h.notify).toHaveBeenCalledWith(status);
    expect(h.session.snapshot()).toContain(status === 401 ? "blocked" : "ready");
    expect(request.mock.calls[0][1]).toMatchObject({ credentials: "include", headers: { "X-PIKI-Session": "existing-token" } });
    expect(localStorage.removeItem).not.toHaveBeenCalledWith("piki-customer-session"); cleanup();
  });
  it("does not call private notifications without verified auth", async () => {
    const request = vi.fn(); vi.stubGlobal("fetch", request); const h = harness(false); await h.load(true);
    const rejected = harness(); rejected.session.requireSignIn(); await rejected.load(true);
    expect(request).not.toHaveBeenCalled();
  });
  it("does not display a late A inbox after credentials switch to B", async () => {
    let resolve!: (response: Response) => void;
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(r => { resolve = r; })));
    const h = harness(); const pending = h.load(true); h.token("B-token"); h.client.setQueryData(meKey, { id: "B" });
    resolve(new Response(JSON.stringify({ notifications: [{ id: "A-private", body: "A secret" }], unreadCount: 1 })));
    await pending; expect(h.states[1]).toEqual([]); expect(h.states[2]).toBe(0);
  });
  it("renders only authorized payloads", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ notifications: [{ id: "A-inbox" }], unreadCount: 2 }))));
    const h = harness(); await h.load(true); expect(h.states[1]).toEqual([{ id: "A-inbox" }]); expect(h.states[2]).toBe(2);
  });
  it("does not mark receipts locally or navigate after a denied PATCH", async () => {
    const request = vi.fn(async () => new Response('{}', { status: 401 })); vi.stubGlobal("fetch", request);
    const h = harness(true, [{ id: "n", readAt: null }], 1);
    await h.openNotification({ id: "n", readAt: null, url: "/?order_id=mock" });
    expect(h.deniedRef.current).toBe(true); expect(window.location.assign).not.toHaveBeenCalled(); expect(h.states[2]).toBe(0);
    await h.markAllRead(); expect(request).toHaveBeenCalledOnce();
  });
});
