import { trpc } from "@/lib/trpc";
import { COOKIE_NAME, UNAUTHED_ERR_MSG } from '@shared/const';
import { Capacitor } from "@capacitor/core";
import { CapacitorUpdater } from "@capgo/capacitor-updater";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { httpBatchLink, TRPCClientError } from "@trpc/client";
import { createRoot } from "react-dom/client";
import superjson from "superjson";
import { getQueryKey } from "@trpc/react-query";
import { customerIdentitySession, identitySafeFetch } from "./lib/customerIdentitySession";
import App from "./App";
import { AppErrorBoundary } from "./components/AppErrorBoundary";
import { startLogin } from "./const";
import { ThemeProvider } from "./contexts/ThemeContext";
import { PikiReleaseGate, installPikiReleaseHeaders } from "./pikiRelease";
import { PIKI_RELEASE } from "./release-meta";
import "./index.css";

installPikiReleaseHeaders();
const queryClient = new QueryClient();
const meKey = getQueryKey(trpc.auth.me, undefined, "query");
const identitySession = customerIdentitySession(queryClient, meKey);
window.addEventListener("storage", () => {
  if (identitySession.checkCredentials()) void queryClient.invalidateQueries({ queryKey: meKey, exact: true });
});
const isPublicJoinRoute = window.location.pathname === "/unete";
// Android WebViews use https://localhost, which does not receive the Vercel
// rewrite for /api/trpc. The production API explicitly permits that origin.
function customerApiOrigin(value: unknown) {
  const raw = String(value || "https://api.pikidelivery.com").trim().replace(/\/+$/, "");
  // VITE_API_URL is an origin, not an endpoint. Be tolerant of the two
  // common values pasted into hosting dashboards so native auth never calls
  // /api/api/trpc or /api/trpc/api/trpc.
  return raw.replace(/\/api(?:\/trpc)?$/i, "");
}
const trpcApiOrigin = Capacitor.isNativePlatform()
  ? customerApiOrigin(import.meta.env.VITE_API_URL)
  : "";
const redirectToLoginIfUnauthorized = (error: unknown) => {
  if (!(error instanceof TRPCClientError) || typeof window === "undefined") return;
  if (error.message === UNAUTHED_ERR_MSG) startLogin();
};
queryClient.getQueryCache().subscribe((event) => {
  if (event.type === "updated" && event.action.type === "error") {
    redirectToLoginIfUnauthorized(event.query.state.error);
    console.error("[API Query Error]", event.query.state.error);
  }
});
queryClient.getMutationCache().subscribe((event) => {
  if (event.type === "updated" && event.action.type === "error") {
    redirectToLoginIfUnauthorized(event.mutation.state.error);
    console.error("[API Mutation Error]", event.mutation.state.error);
  }
});
const trpcClient = trpc.createClient({ links: [httpBatchLink({
  url: `${trpcApiOrigin}/api/trpc`, transformer: superjson,
  // Guest order credentials must stay in the request body, never in a GET URL.
  methodOverride: "POST",
  headers() {
    identitySession.checkCredentials();
    const headers: Record<string, string> = { "X-PIKI-Surface": PIKI_RELEASE.surface, "X-PIKI-Client-Version": PIKI_RELEASE.version, "X-PIKI-Client-Build": PIKI_RELEASE.buildId };
    try {
      const customerSession = localStorage.getItem("piki-customer-session");
      if (customerSession) headers["X-PIKI-Session"] = customerSession;
      const raw = sessionStorage.getItem("manus-cookie");
      if (raw) {
        const prefix = `${COOKIE_NAME}=`;
        const pair = raw.split(";").find((item) => item.trim().startsWith(prefix));
        const token = pair?.trim().slice(prefix.length);
        if (token) headers.Authorization = `Bearer ${token}`;
      }
    } catch { /* sessionStorage unavailable */ }
    return headers;
  },
  fetch(input, init) { return identitySafeFetch(identitySession, input, init); },
})] });
const app = <trpc.Provider client={trpcClient} queryClient={queryClient}><QueryClientProvider client={queryClient}><ThemeProvider defaultTheme="light" switchable><AppErrorBoundary><App /></AppErrorBoundary></ThemeProvider></QueryClientProvider></trpc.Provider>;
const guardedApp = isPublicJoinRoute ? app : <PikiReleaseGate>{app}</PikiReleaseGate>;

createRoot(document.getElementById("root")!).render(guardedApp);

// La comprobación PWA sigue siendo exclusiva del navegador. En Capacitor,
// Capgo controla los bundles nativos y esta confirmación permite rollback
// automático si un bundle remoto no llega a inicializar correctamente.
if (Capacitor.isNativePlatform()) {
  void CapacitorUpdater.notifyAppReady().catch((error: unknown) => {
    console.warn("[CapacitorUpdater] No se pudo confirmar el bundle", error);
  });
}
