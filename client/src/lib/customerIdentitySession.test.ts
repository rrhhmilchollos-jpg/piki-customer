import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { createCustomerIdentitySession, customerIdentitySession, identitySafeFetch } from "./customerIdentitySession";
const meKey = [["auth", "me"], { type: "query" }];
const trackingKey = [["order", "customerTracking"], { input: { id: "order-a" }, type: "query" }];
function harness() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  client.setQueryData(meKey, { id: "A", name: "Ana Apellido Real", photoUrl: "https://photos.example/a.jpg" });
  let token = "A-token";
  const store = createCustomerIdentitySession(client, meKey, () => token);
  return { client, store, token(next: string) { token = next; }, dispose() { store.dispose(); client.clear(); } };
}
describe("customer account identity isolation without auth network", () => {
  it("private HTTP 401 latches the rejected session until login/new credentials, never background me", () => {
    const h = harness(); const oldScope = h.store.scope();
    const removeItem = vi.fn(); vi.stubGlobal("localStorage", { removeItem });
    h.store.requireSignIn(); const rejected = h.store.snapshot(); h.store.requireSignIn();
    expect(h.store.snapshot()).toBe(rejected); expect(h.store.current(oldScope)).toBe(false);
    h.client.setQueryData(meKey, { id: "A", name: "Background me" });
    expect(h.store.snapshot()).toContain("blocked");
    expect(removeItem.mock.calls.every(([key]) => key === "manus-runtime-user-info")).toBe(true);
    h.token("fresh-login-token"); h.store.checkCredentials();
    h.client.setQueryData(meKey, { id: "A", name: "Verified login" });
    expect(h.store.current(h.store.scope())).toBe(true);
    vi.unstubAllGlobals(); h.dispose();
  });
  it("shares one store for multiple headers without fetching /me", () => {
    const client = new QueryClient();
    const fetch = vi.spyOn(client, "fetchQuery");
    const a = customerIdentitySession(client, meKey);
    expect(customerIdentitySession(client, meKey)).toBe(a);
    expect(fetch).not.toHaveBeenCalled(); a.dispose(); client.clear();
  });
  it("erases name, photo and tracking immediately on token change", () => {
    const h = harness(); const scope = h.store.scope();
    h.client.setQueryData(trackingKey, { riderName: "Rider A", riderId: "A" });
    h.token("B-token"); h.store.checkCredentials();
    expect(h.client.getQueryData(meKey)).toBeNull();
    expect(h.client.getQueryData(trackingKey)).toBeUndefined();
    expect(h.store.current(scope)).toBe(false);
    expect(h.store.snapshot()).toContain("blocked");
    h.client.setQueryData(meKey, { id: "B", name: "Bea Nombre Completo", photoUrl: null });
    expect(h.store.current(h.store.scope())).toBe(true); h.dispose();
  });
  it.each(["login", "logout", "register", "resetPassword"])("erases account while %s is pending and waits for a fresh me ACK", async method => {
    const h = harness(); let resolve!: (value: unknown) => void;
    const mutation = h.client.getMutationCache().build(h.client, { mutationKey: [["auth", method]], mutationFn: () => new Promise(r => { resolve = r; }) });
    const running = mutation.execute(undefined); await Promise.resolve(); await Promise.resolve();
    expect(h.client.getQueryData(meKey)).toBeNull();
    expect(h.store.snapshot()).toContain("blocked");
    resolve({ ok: true }); await running;
    expect(h.store.snapshot()).toContain("blocked");
    h.client.setQueryData(meKey, { id: "B" }); expect(h.store.snapshot()).toContain("ready"); h.dispose();
  });
  it("does not allow a late A me query to populate B", async () => {
    const h = harness(); let resolve!: (value: unknown) => void;
    const pending = h.client.fetchQuery({ queryKey: meKey, queryFn: () => new Promise(r => { resolve = r; }) }).catch(error => error);
    h.token("B-token"); h.store.checkCredentials();
    h.client.setQueryData(meKey, { id: "B" });
    resolve({ id: "A", name: "Late A", photoUrl: "https://photos.example/a.jpg" }); await pending;
    expect(h.client.getQueryData(meKey)).toEqual({ id: "B" }); h.dispose();
  });
  it("rejects a late HTTP batch before tRPC can parse its old account", async () => {
    const h = harness(); let resolve!: (value: Response) => void;
    const pending = identitySafeFetch(h.store, "/api/trpc/auth.me", undefined, vi.fn(() => new Promise(r => { resolve = r; })) as typeof fetch);
    h.token("B-token"); h.store.checkCredentials(); resolve(new Response(JSON.stringify({ name: "Old A" })));
    await expect(pending).rejects.toThrow("sesión ha cambiado"); h.dispose();
  });
  it("blocks me errors and unauthorized tracking errors without keeping stale identity", async () => {
    const h = harness();
    await h.client.fetchQuery({ queryKey: trackingKey, queryFn: async () => { throw { data: { code: "UNAUTHORIZED" } }; } }).catch(() => undefined);
    expect(h.client.getQueryData(meKey)).toBeNull(); expect(h.store.snapshot()).toContain("blocked");
    h.client.setQueryData(meKey, { id: "B" });
    await h.client.fetchQuery({ queryKey: meKey, queryFn: async () => { throw new Error("auth failed"); } }).catch(() => undefined);
    expect(h.client.getQueryData(meKey)).toBeNull(); expect(h.store.snapshot()).toContain("blocked"); h.dispose();
  });
  it("account A -> B -> A retires every previous photo ACK scope", () => {
    const h = harness(); const a = h.store.scope(); h.client.setQueryData(meKey, { id: "B" });
    expect(h.store.current(a)).toBe(false); const b = h.store.scope();
    h.client.setQueryData(meKey, { id: "A" }); expect(h.store.current(b)).toBe(false); expect(h.store.current(a)).toBe(false); h.dispose();
  });
});

const expiredAuthErrors = [
  { data: { code: "AUTH_REQUIRED", httpStatus: 401 } },
  { data: { code: "AUTH_REQUIRED" } },
  { data: { httpStatus: 401 } },
  { httpStatus: 401 },
  { data: { code: "UNAUTHORIZED" } },
  { message: "Please login (10001)" },
];
describe("canonical customer auth errors", () => {
  it.each(expiredAuthErrors)("clears account and private tracking synchronously on query auth error %#", async error => {
    const h = harness(); const scope = h.store.scope();
    h.client.setQueryData(trackingKey, { riderId: "rider-a", latitude: 38.9, longitude: -0.5 });
    let observed = false;
    const unsubscribe = h.client.getQueryCache().subscribe(event => {
      if (event.type !== "updated" || event.action.type !== "error") return;
      observed = true;
      // This runs in the same cache error notification, before fetchQuery settles.
      expect(h.client.getQueryData(meKey)).toBeNull();
      expect(h.client.getQueryData(trackingKey)).toBeUndefined();
      expect(h.store.current(scope)).toBe(false);
    });
    await h.client.fetchQuery({ queryKey: trackingKey, queryFn: async () => { throw error; } }).catch(() => undefined);
    expect(observed).toBe(true); expect(h.store.snapshot()).toContain("blocked");
    unsubscribe(); h.dispose();
  });
  it.each(expiredAuthErrors)("clears account and tracking synchronously on profile mutation auth error %#", async error => {
    const h = harness(); const scope = h.store.scope();
    h.client.setQueryData(trackingKey, { riderId: "rider-a" });
    let observed = false;
    const unsubscribe = h.client.getMutationCache().subscribe(event => {
      if (event.type !== "updated" || event.action.type !== "error") return;
      observed = true;
      expect(h.client.getQueryData(meKey)).toBeNull();
      expect(h.client.getQueryData(trackingKey)).toBeUndefined();
      expect(h.store.current(scope)).toBe(false);
    });
    const mutation = h.client.getMutationCache().build(h.client, { mutationKey: [["customer", "profile", "update"]], mutationFn: async () => { throw error; } });
    await mutation.execute(undefined).catch(() => undefined);
    expect(observed).toBe(true); expect(h.store.snapshot()).toContain("blocked");
    unsubscribe(); h.dispose();
  });
  it("removes persisted runtime identity in the auth error notification, not a later render", async () => {
    const h = harness(); const removeItem = vi.fn();
    vi.stubGlobal("localStorage", { removeItem });
    try {
      await h.client.fetchQuery({ queryKey: trackingKey, queryFn: async () => { throw { data: { code: "AUTH_REQUIRED", httpStatus: 401 } }; } }).catch(() => undefined);
      expect(removeItem).toHaveBeenCalledWith("manus-runtime-user-info");
      expect(h.client.getQueryData(meKey)).toBeNull();
    } finally { vi.unstubAllGlobals(); h.dispose(); }
  });
  it.each(["query", "mutation"])("preserves the verified account on order ACL FORBIDDEN from a %s", async kind => {
    const h = harness(); const scope = h.store.scope(); const account = h.client.getQueryData(meKey);
    const error = { data: { code: "FORBIDDEN", httpStatus: 403 }, message: "No formas parte de este pedido." };
    if (kind === "query") {
      await h.client.fetchQuery({ queryKey: trackingKey, queryFn: async () => { throw error; } }).catch(() => undefined);
    } else {
      const mutation = h.client.getMutationCache().build(h.client, { mutationKey: [["order", "sendMessage"]], mutationFn: async () => { throw error; } });
      await mutation.execute(undefined).catch(() => undefined);
    }
    expect(h.client.getQueryData(meKey)).toBe(account);
    expect(h.store.current(scope)).toBe(true); expect(h.store.snapshot()).toContain("ready");
    h.dispose();
  });
});
