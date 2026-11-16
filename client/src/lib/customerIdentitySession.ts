import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { isSessionMutationKey } from "./customerQuoteSession";

export function readCustomerCredentials() {
  try { return JSON.stringify([localStorage.getItem("piki-customer-session"), sessionStorage.getItem("manus-cookie")]); }
  catch { return ""; }
}
const privateKey = (key: QueryKey) => Array.isArray(key[0]) && ["auth", "customer", "order"].includes(String(key[0][0]));
const authError = (error: unknown) => {
  const value = error as { data?: { code?: string; httpStatus?: number }; httpStatus?: number; message?: string } | null;
  if (value?.data?.code === "FORBIDDEN") return false;
  return value?.data?.code === "UNAUTHORIZED" || value?.data?.code === "AUTH_REQUIRED" || value?.data?.httpStatus === 401 || value?.httpStatus === 401 || value?.message === "Please login (10001)";
};

/** One store per QueryClient; no extra /me request per mounted header. */
export function createCustomerIdentitySession(client: QueryClient, meKey: QueryKey, read = readCustomerCredentials) {
  let credentials = read();
  let epoch = 0;
  let ready = client.getQueryState(meKey)?.status === "success";
  let clearing = false;
  let rejectedCredentials: string | null = null;
  let acceptedId = client.getQueryData<{ id: number | string } | null>(meKey)?.id ?? null;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach(listener => listener());
  const block = () => {
    if (clearing) return;
    clearing = true;
    epoch += 1;
    ready = false;
    acceptedId = null;
    // Cancel, then erase private data before the new credentials can render.
    // Revert synchronously before erasing. With revert:false, React Query's
    // asynchronous cancellation error can clobber a newer B-account ACK.
    void client.cancelQueries({ predicate: query => privateKey(query.queryKey) }, { revert: true });
    client.getQueryCache().findAll({ predicate: query => privateKey(query.queryKey) && query.queryHash !== client.getQueryCache().find({ queryKey: meKey, exact: true })?.queryHash }).forEach(query => query.setState({ data: undefined, dataUpdatedAt: 0, error: null, status: "pending" }));
    client.setQueryData(meKey, null);
    client.getQueryCache().find({ queryKey: meKey, exact: true })?.setState({ status: "pending", dataUpdatedAt: 0 });
    try { localStorage.removeItem("manus-runtime-user-info"); } catch {}
    clearing = false;
    emit();
  };
  const checkCredentials = () => {
    const next = read();
    if (next !== credentials) { credentials = next; rejectedCredentials = null; block(); return true; }
    return false;
  };
  const requireSignIn = () => {
    checkCredentials();
    if (rejectedCredentials === credentials) return;
    rejectedCredentials = credentials;
    block();
  };
  const unsubQuery = client.getQueryCache().subscribe(event => {
    if (clearing) return;
    if (checkCredentials()) return;
    if (event.type === "updated" && event.action.type === "error" && (authError(event.query.state.error) || event.query.queryHash === client.getQueryCache().find({ queryKey: meKey, exact: true })?.queryHash)) { block(); return; }
    if (event.query.queryHash !== client.getQueryCache().find({ queryKey: meKey, exact: true })?.queryHash) return;
    if (event.type === "updated" && event.action.type === "success") {
      if (client.isMutating({ predicate: mutation => isSessionMutationKey(mutation.options.mutationKey) })) return;
      if (rejectedCredentials === credentials) return;
      const id = client.getQueryData<{ id: number | string } | null>(meKey)?.id ?? null;
      if (acceptedId !== null && acceptedId !== id) {
        // New verified account: retire every earlier callback, preserve this ACK.
        const user = client.getQueryData(meKey);
        block();
        client.setQueryData(meKey, user);
      }
      acceptedId = id;
      ready = true;
      emit();
    }
  });
  const unsubMutation = client.getMutationCache().subscribe(event => {
    if (event.type !== "updated") return;
    if (isSessionMutationKey(event.mutation.options.mutationKey) && event.action.type === "pending") { rejectedCredentials = null; block(); }
    if (event.action.type === "error" && authError(event.mutation.state.error)) block();
  });
  return {
    block,
    requireSignIn,
    checkCredentials,
    scope() { checkCredentials(); return epoch; },
    current(scope: number) { checkCredentials(); return epoch === scope && ready; },
    sameRequest(scope: number) { checkCredentials(); return epoch === scope; },
    snapshot: () => `${epoch}:${ready ? "ready" : "blocked"}`,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    dispose() { unsubQuery(); unsubMutation(); listeners.clear(); },
  };
}
export type CustomerIdentitySession = ReturnType<typeof createCustomerIdentitySession>;
const stores = new WeakMap<QueryClient, CustomerIdentitySession>();
export function customerIdentitySession(client: QueryClient, meKey: QueryKey) {
  let store = stores.get(client);
  if (!store) { store = createCustomerIdentitySession(client, meKey); stores.set(client, store); }
  return store;
}

/** Consume the body within the request epoch, not after tRPC resolves a stale batch. */
export async function identitySafeFetch(store: CustomerIdentitySession, input: RequestInfo | URL, init?: RequestInit, request = globalThis.fetch) {
  const scope = store.scope();
  const response = await request(input, { ...init, credentials: "include" });
  const body = await response.arrayBuffer();
  if (!store.sameRequest(scope)) throw new Error("La sesión ha cambiado. Se ha ignorado la respuesta anterior.");
  return new Response(body, { status: response.status, statusText: response.statusText, headers: response.headers });
}
