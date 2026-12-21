import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getQueryKey } from "@trpc/react-query";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "./trpc";
import { customerIdentitySession, identitySafeFetch } from "./customerIdentitySession";
import { customerSessionHeaders } from "./customerSessionHeaders";

export type RaffleParticipation = {
  total: number;
  orderEntries: number;
  referralEntries: number;
  shareUrl: string | null;
};

export function normalizeRaffleParticipation(value: unknown): RaffleParticipation {
  if (!value || typeof value !== "object") throw new Error("Respuesta de sorteo no disponible");
  const data = value as Record<string, unknown>;
  const count = (value: unknown): number => {
    if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) throw new Error("Participaciones no disponibles");
    return value;
  };
  const total = count(data.total ?? data.totalEntries);
  const orderEntries = count(data.orderEntries ?? data.orderParticipations);
  const referralEntries = count(data.referralEntries ?? data.referralParticipations);
  const code = typeof data.referralCode === "string" && /^[A-Za-z0-9_-]{4,32}$/.test(data.referralCode) ? data.referralCode.toUpperCase() : null;
  return { total, orderEntries, referralEntries, shareUrl: code ? `https://pikidelivery.com/?ref=${encodeURIComponent(code)}` : null };
}

export function useRaffleParticipation() {
  const { user, isAuthenticated } = useAuth();
  const client = useQueryClient();
  const session = customerIdentitySession(client, getQueryKey(trpc.auth.me, undefined, "query"));
  const scope = session.scope();
  const query = useQuery({
    queryKey: [["customer", "raffle"], { accountId: user?.id, scope }],
    enabled: isAuthenticated,
    retry: false,
    staleTime: 30_000,
    queryFn: async ({ signal }) => {
      const apiOrigin = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");
      const response = await identitySafeFetch(session, `${apiOrigin}/api/v1/customer/raffle/me`, {
        signal, credentials: "include", headers: customerSessionHeaders({ Accept: "application/json" }),
      });
      if (!response.ok) throw new Error("No podemos consultar tus participaciones ahora");
      const data = normalizeRaffleParticipation(await response.json());
      if (!session.current(scope)) throw new Error("La sesión ha cambiado");
      return data;
    },
  });
  return { ...query, data: isAuthenticated && session.current(scope) && !query.isError ? query.data : undefined, isAuthenticated };
}

export function raffleWhatsAppUrl(shareUrl: string): string {
  const text = "¡Pide comida a domicilio en PIKI Delivery y entramos en el sorteo de un iPhone Pro Max y una PlayStation 5! Pide desde mi enlace y suma participaciones: " + shareUrl;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
