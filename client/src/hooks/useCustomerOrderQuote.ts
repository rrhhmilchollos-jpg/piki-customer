import { useSyncExternalStore } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getQueryKey } from "@trpc/react-query";
import { trpc } from "../lib/trpc";
import { customerQuoteSession } from "../lib/customerQuoteSession";
import { customerPollingInterval } from "../lib/polling";
import type { basketQuoteInput } from "../lib/customerBasket";

const CUSTOMER_QUOTE_TIMEOUT_MS = 12_000;

function quoteTimeout(signal: AbortSignal) {
  return new Promise<never>((_, reject) => {
    const timer = window.setTimeout(() => reject(new Error("No se pudo actualizar el importe. Reinténtalo.")), CUSTOMER_QUOTE_TIMEOUT_MS);
    signal.addEventListener("abort", () => { window.clearTimeout(timer); reject(new DOMException("Aborted", "AbortError")); }, { once: true });
  });
}

export function useCustomerOrderQuote(input: ReturnType<typeof basketQuoteInput>, basketValid: boolean) {
  const client = useQueryClient();
  const utils = trpc.useUtils();
  const session = customerQuoteSession(client, getQueryKey(trpc.auth.me, undefined, "query"));
  const scope = useSyncExternalStore(session.subscribe, session.snapshot, session.snapshot);
  const isCurrent = () => session.current(scope);
  const query = useQuery({
    // Retain the real tRPC prefix/input for existing restaurant-specific SSE invalidations.
    queryKey: [...getQueryKey(trpc.order.quote, input, "query"), { customerQuoteScope: scope }],
    queryFn: async ({ signal }) => {
      if (!isCurrent()) throw new Error("Recotiza con la sesión actual.");
      if (!input.paymentMethod) throw new Error("El comercio todavía no ha publicado sus métodos de pago.");
      const quote = await Promise.race([utils.client.order.quote.query(input, { signal }), quoteTimeout(signal)]);
      if (!isCurrent()) throw new Error("La sesión ha cambiado. Recotiza antes de pagar.");
      return { quote, scope };
    },
    enabled: basketValid && Boolean(input.paymentMethod) && scope.endsWith(":ready"),
    retry: false,
    staleTime: 30_000,
    refetchInterval: customerPollingInterval(15_000),
    refetchOnWindowFocus: true,
  });
  return { ...query, data: query.data?.scope === scope && isCurrent() ? query.data.quote : undefined, isCurrent };
}
