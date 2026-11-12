import { describe, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { createCustomerQuoteSession, isOrderQuoteKey, isSessionMutationKey } from "./customerQuoteSession";
import { matchesCatalogUpdateQuery } from "./catalogRealtime";
const meKey = [["auth", "me"]];
const quoteKey = (scope: string) => [["order", "quote"], { input: { restaurantId: "r" }, type: "query" }, { customerQuoteScope: scope }];
function harness() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  client.setQueryData(meKey, { id: "A" });
  let token = "A-token";
  const session = createCustomerQuoteSession(client, meKey, () => token);
  return { client, session, token(value: string) { token = value; } };
}
describe("identity-isolated quote cache (no application/auth network)", () => {
  it("invalidates A cache on logout/login B, rejects A callbacks and does not reuse A after B -> A", () => {
    const h = harness(); const a = h.session.snapshot(); h.client.setQueryData(quoteKey(a), { totalCents: 100, scope: a });
    expect(h.session.current(a)).toBe(true);
    h.client.setQueryData(meKey, null);
    expect(h.client.getQueryData(quoteKey(a))).toBeUndefined(); expect(h.session.current(a)).toBe(false);
    const anon = h.session.snapshot(); h.client.setQueryData(quoteKey(anon), { totalCents: 300 });
    h.client.setQueryData(meKey, { id: "B" }); const b = h.session.snapshot();
    expect(h.session.current(anon)).toBe(false); expect(h.client.getQueryData(quoteKey(anon))).toBeUndefined(); expect(h.session.current(b)).toBe(true);
    h.client.setQueryData(meKey, { id: "A" }); expect(h.session.snapshot()).not.toBe(a); h.session.dispose(); h.client.clear();
  });
  it("cancels in-flight A so its late quote cannot populate the B cache", async () => {
    const h = harness(); const a = h.session.snapshot(); let resolve!: (value: unknown) => void;
    const pending = h.client.fetchQuery({ queryKey: quoteKey(a), queryFn: () => new Promise(r => { resolve = r; }) }).catch(error => error);
    h.client.setQueryData(meKey, { id: "B" }); resolve({ totalCents: 100, scope: a }); await pending;
    expect(h.client.getQueryData(quoteKey(a))).toBeUndefined(); expect(h.session.current(a)).toBe(false); h.session.dispose(); h.client.clear();
  });
  it("checks changed header credentials before callback even without a React render", () => {
    const h = harness(); const a = h.session.snapshot(); h.token("B-token"); expect(h.session.current(a)).toBe(false);
    expect(h.session.snapshot()).toContain("blocked"); h.client.setQueryData(meKey, { id: "B" }); expect(h.session.current(h.session.snapshot())).toBe(true); h.session.dispose(); h.client.clear();
  });
  it.each(["login", "logout", "register", "resetPassword"])("blocks immediately while %s is pending and requires me confirmation", async method => {
    const h = harness(); const a = h.session.snapshot(); let resolve!: (value: unknown) => void;
    const mutation = h.client.getMutationCache().build(h.client, { mutationKey: [["auth", method]], mutationFn: () => new Promise(r => { resolve = r; }) });
    const running = mutation.execute(undefined); await Promise.resolve(); await Promise.resolve();
    expect(h.session.current(a)).toBe(false); expect(h.session.snapshot()).toContain("blocked");
    resolve({ ok: true }); await running;
    expect(h.session.snapshot()).toContain("blocked"); h.client.setQueryData(meKey, { id: "B" }); expect(h.session.current(h.session.snapshot())).toBe(true); h.session.dispose(); h.client.clear();
  });
  it("blocks auth.me errors and initial unverified auth rather than borrowing a quote", async () => {
    const h = harness(); const a = h.session.snapshot();
    await h.client.fetchQuery({ queryKey: meKey, queryFn: async () => { throw new Error("401 mock"); } }).catch(() => undefined);
    expect(h.session.current(a)).toBe(false); h.session.dispose(); h.client.clear();
    const blank = new QueryClient(); const session = createCustomerQuoteSession(blank, meKey); expect(session.snapshot()).toContain("blocked"); session.dispose(); blank.clear();
  });
  it("retains quote prefix for SSE but never invalidates accounts/orders/checkouts", () => {
    expect(matchesCatalogUpdateQuery(quoteKey("3:ready"), { restaurantId: "r" })).toBe(true);
    expect(matchesCatalogUpdateQuery(quoteKey("3:ready"), { restaurantId: "other" })).toBe(false);
    expect(isOrderQuoteKey([["order", "checkout"]])).toBe(false); expect(isOrderQuoteKey([["customer", "orders", "list"]])).toBe(false);
    expect(isSessionMutationKey([["auth", "markReferralShared"]])).toBe(false);
  });
});
