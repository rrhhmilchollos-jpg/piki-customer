import { useSyncExternalStore } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getQueryKey } from "@trpc/react-query";
import { trpc } from "@/lib/trpc";
import { customerIdentitySession } from "@/lib/customerIdentitySession";
import { hasVerifiedCustomerOrder } from "@/lib/customerCheckout";
import { customerPollingInterval } from "@/lib/polling";

/** No local order count, registration flag or membership claim can unlock this. */
export function useVerifiedCustomerOrders(isAuthenticated: boolean) {
  const client = useQueryClient();
  const utils = trpc.useUtils();
  const session = customerIdentitySession(client, getQueryKey(trpc.auth.me, undefined, "query"));
  const snapshot = useSyncExternalStore(session.subscribe, session.snapshot, session.snapshot);
  const scope = session.scope();
  const current = () => isAuthenticated && snapshot.endsWith(":ready") && session.current(scope);
  const query = useQuery({
    queryKey: [...getQueryKey(trpc.customer.orders.list, undefined, "query"), { customerOrdersScope: scope }],
    queryFn: async ({ signal }) => {
      if (!current()) throw new Error("La sesión no está verificada.");
      const orders = await utils.client.customer.orders.list.query(undefined, { signal });
      if (!current()) throw new Error("La sesión ha cambiado.");
      return { orders, scope };
    },
    enabled: current(),
    refetchInterval: customerPollingInterval(10_000),
    refetchIntervalInBackground: false,
    retry: false,
  });
  const verified = current() && query.isSuccess && !query.isError && query.data?.scope === scope;
  const orders = verified ? query.data!.orders : [];
  return { ...query, orders, hasOrder: hasVerifiedCustomerOrder(orders, verified) };
}
