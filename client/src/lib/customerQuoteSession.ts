import type { QueryClient, QueryKey } from "@tanstack/react-query";

export function isOrderQuoteKey(key: QueryKey): boolean {
  return Array.isArray(key[0]) && key[0][0] === "order" && key[0][1] === "quote";
}
const sessionMethods = new Set(["login", "logout", "register", "resetPassword"]);
export function isSessionMutationKey(key: QueryKey | undefined): boolean {
  return Boolean(key && Array.isArray(key[0]) && key[0][0] === "auth" && sessionMethods.has(key[0][1]));
}
/** Only local epochs enter query keys. Credentials and customer IDs are never sent in quote input. */
export function createCustomerQuoteSession(client: QueryClient, meKey: QueryKey, readCredentials: () => string = () => "") {
  let epoch = 0;
  let credentials = readCredentials();
  const me = () => client.getQueryState<{ id: string | number } | null>(meKey);
  let identity = me()?.data?.id ?? null;
  let verified = me()?.status === "success";
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach(listener => listener());
  const invalidate = () => {
    epoch += 1;
    // cancel prevents late A data being stored; remove also prevents A -> B -> A cache reuse.
    void client.cancelQueries({ predicate: query => isOrderQuoteKey(query.queryKey) });
    client.removeQueries({ predicate: query => isOrderQuoteKey(query.queryKey) });
    emit();
  };
  const checkCredentials = () => {
    const next = readCredentials();
    if (credentials !== next) { credentials = next; verified = false; invalidate(); }
  };
  const unsubQuery = client.getQueryCache().subscribe(event => {
    if (event.query.queryHash !== client.getQueryCache().find({ queryKey: meKey, exact: true })?.queryHash) return;
    checkCredentials();
    const state = me();
    const nextIdentity = state?.data?.id ?? null;
    if (identity !== nextIdentity) { identity = nextIdentity; invalidate(); }
    if (event.type === "updated" && event.action.type === "success") { verified = true; emit(); }
    if (state?.status === "error" && verified) { verified = false; invalidate(); }
  });
  const unsubMutation = client.getMutationCache().subscribe(event => {
    if (event.type !== "updated" || !isSessionMutationKey(event.mutation.options.mutationKey)) return;
    if (event.action.type === "pending") { verified = false; invalidate(); }
    if (event.action.type === "success" || event.action.type === "error") {
      checkCredentials();
      // Auth verifies /me once after persisting the new token. Quote observers
      // must not race that verification with the previous credentials.
      emit();
    }
  });
  const allowed = () => verified && me()?.status === "success" && !client.isMutating({ predicate: mutation => isSessionMutationKey(mutation.options.mutationKey) });
  return {
    snapshot: () => `${epoch}:${allowed() ? "ready" : "blocked"}`,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    current(scope: string) { checkCredentials(); return allowed() && scope === `${epoch}:ready`; },
    dispose() { unsubQuery(); unsubMutation(); listeners.clear(); },
  };
}
export type CustomerQuoteSession = ReturnType<typeof createCustomerQuoteSession>;
const sessions = new WeakMap<QueryClient, CustomerQuoteSession>();
export function customerQuoteSession(client: QueryClient, meKey: QueryKey): CustomerQuoteSession {
  let session = sessions.get(client);
  if (!session) {
    session = createCustomerQuoteSession(client, meKey, () => {
      try { return JSON.stringify([localStorage.getItem("piki-customer-session"), sessionStorage.getItem("manus-cookie")]); }
      catch { return ""; }
    });
    sessions.set(client, session);
  }
  return session;
}
