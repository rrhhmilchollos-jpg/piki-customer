import { startLogin } from "@/const";
import { trpc } from "@/lib/trpc";
import { customerIdentitySession } from "@/lib/customerIdentitySession";
import { useQueryClient } from "@tanstack/react-query";
import { getQueryKey } from "@trpc/react-query";
import { TRPCClientError } from "@trpc/client";
import { useCallback, useEffect, useSyncExternalStore } from "react";

type UseAuthOptions = { redirectOnUnauthenticated?: boolean; redirectPath?: string };

export function useAuth(options?: UseAuthOptions) {
  const { redirectOnUnauthenticated = false, redirectPath } = options ?? {};
  const client = useQueryClient();
  const session = customerIdentitySession(client, getQueryKey(trpc.auth.me, undefined, "query"));
  const snapshot = useSyncExternalStore(session.subscribe, session.snapshot, session.snapshot);
  const meQuery = trpc.auth.me.useQuery(undefined, {
    retry: false,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });
  const logoutMutation = trpc.auth.logout.useMutation();
  const logout = useCallback(async () => {
    session.block();
    try { await logoutMutation.mutateAsync(); }
    catch (error: unknown) {
      if (!(error instanceof TRPCClientError && error.data?.code === "UNAUTHORIZED")) throw error;
    } finally {
      try { sessionStorage.removeItem("manus-cookie"); localStorage.removeItem("piki-customer-session"); } catch {}
      session.checkCredentials();
      session.block();
    }
  }, [logoutMutation, session]);
  // Never display retained query data after an auth failure or epoch change.
  const user = snapshot.endsWith(":ready") && !meQuery.isError ? meQuery.data ?? null : null;
  const loading = meQuery.isLoading || logoutMutation.isPending;
  useEffect(() => {
    try {
      if (user) localStorage.setItem("manus-runtime-user-info", JSON.stringify(user));
      else localStorage.removeItem("manus-runtime-user-info");
    } catch {}
  }, [user]);
  useEffect(() => {
    if (!redirectOnUnauthenticated || loading || user || typeof window === "undefined") return;
    if (redirectPath && window.location.pathname === redirectPath) return;
    if (redirectPath) window.location.href = redirectPath;
    else startLogin();
  }, [redirectOnUnauthenticated, redirectPath, loading, user]);
  return { user, loading, error: meQuery.error ?? logoutMutation.error ?? null, isAuthenticated: Boolean(user), refresh: () => meQuery.refetch(), logout };
}
