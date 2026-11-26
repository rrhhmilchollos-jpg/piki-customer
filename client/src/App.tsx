import { useState } from "react";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { lazy, Suspense } from "react";
import { Route, Switch, useLocation } from "wouter";
import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import { useAuth } from "./_core/hooks/useAuth";
import { connectPublicCatalogRealtime, invalidateCatalogQueries } from "./lib/catalogRealtime";
import { connectCustomerRealtime } from "./lib/realtime";
import Home from "./pages/Home";
import { getQueryKey } from "@trpc/react-query";
import { trpc } from "./lib/trpc";
import { customerIdentitySession } from "./lib/customerIdentitySession";
import { CUSTOMER_PRIVATE_AUTH_REQUIRED } from "./lib/customerSessionHeaders";
import CookieConsent from "./components/CookieConsent";
import { applyPikiLanguage, getPikiLanguage } from "./lib/localization";
import { SeasonTheme, usePikiSeason } from "./components/SeasonBanner";
import SplashNavidad from "@/components/SplashNavidad";

const Partners = lazy(() => import("./pages/Partners"));
const Riders = lazy(() => import("./pages/Riders"));
const Admin = lazy(() => import("./pages/Admin"));
const JoinPiki = lazy(() => import("./pages/JoinPiki"));
const LocalSeoPage = lazy(() => import("./pages/LocalSeoPage").then((module) => ({ default: module.LocalSeoPage })));
const PrlCoursePage = lazy(() => import("./pages/PrlCoursePage"));
const PikiClub = lazy(() => import("./pages/PikiClub"));
const NoticiasIndex = lazy(() => import("./pages/Noticias").then((module) => ({ default: module.NoticiasIndex })));
const NoticiasArticle = lazy(() => import("./pages/Noticias").then((module) => ({ default: module.NoticiasArticle })));
const PoliticaEditorial = lazy(() => import("./pages/Noticias").then((module) => ({ default: module.PoliticaEditorial })));
const AutoriaYTransparencia = lazy(() => import("./pages/Noticias").then((module) => ({ default: module.AutoriaYTransparencia })));

function Router() {
  return (
    <Suspense fallback={<main className="grid min-h-screen place-items-center bg-[#fffdf5] text-sm font-bold text-[#47564b]">Cargando PIKI…</main>}>
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/partners" component={Partners} />
        <Route path="/riders" component={Riders} />
        <Route path="/admin" component={Admin} />
        <Route path="/unete" component={JoinPiki} />
        <Route path="/piki-club" component={PikiClub} />
        <Route path="/piki-pass" component={PikiClub} />
        <Route path="/formacion-prl" component={PrlCoursePage} />
        <Route path="/comida-a-domicilio-xativa"><LocalSeoPage page="food" /></Route>
        <Route path="/pizza-a-domicilio-xativa"><LocalSeoPage page="pizza" /></Route>
        <Route path="/comida-para-recoger-xativa"><LocalSeoPage page="pickup" /></Route>
        <Route path="/restaurantes-a-domicilio-xativa"><LocalSeoPage page="restaurants" /></Route>
        <Route path="/hazte-partner-xativa"><LocalSeoPage page="partners" /></Route>
        <Route path="/hazte-partner-ontinyent"><LocalSeoPage page="partners" /></Route>
        <Route path="/hazte-partner-gandia"><LocalSeoPage page="partners" /></Route>
        <Route path="/hazte-partner-onteniente"><LocalSeoPage page="partners" /></Route>
        <Route path="/trabajo-rider-xativa"><LocalSeoPage page="riders" /></Route>
        <Route path="/cobertura"><LocalSeoPage page="coverage" /></Route>
        <Route path="/comida-a-domicilio-canals"><LocalSeoPage page="canals" /></Route>
        <Route path="/comida-a-domicilio-alberic"><LocalSeoPage page="alberic" /></Route>
        <Route path="/comida-a-domicilio-algemesi"><LocalSeoPage page="algemesi" /></Route>
        <Route path="/noticias" component={NoticiasIndex} />
        <Route path="/noticias/politica-editorial" component={PoliticaEditorial} />
        <Route path="/noticias/autoria-y-transparencia" component={AutoriaYTransparencia} />
        <Route path="/noticias/:slug">{({ slug }) => <NoticiasArticle slug={slug ?? ""} />}</Route>
        <Route path="/404" component={NotFound} />
        <Route component={NotFound} />
      </Switch>
    </Suspense>
  );
}

function CustomerRealtimeBridge() {
  const { user, isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const session = customerIdentitySession(queryClient, getQueryKey(trpc.auth.me, undefined, "query"));
  useEffect(() => {
    const authRequired = (event: Event) => {
      const status = (event as CustomEvent<{ status?: number }>).detail?.status ?? 401;
      if (status === 403) {
        toast.error("No tienes acceso a estos avisos o eventos.", { description: "La conexión se ha detenido; no se han cambiado tus permisos." });
        return;
      }
      if (status !== 401) return;
      session.requireSignIn();
      toast.error("Vuelve a iniciar sesión", {
        description: "No se pudo validar tu sesión. Tu cesta y tus datos de contacto se conservan.",
        action: { label: "Acceder", onClick: () => window.dispatchEvent(new CustomEvent("piki:open-customer-auth")) },
      });
    };
    window.addEventListener(CUSTOMER_PRIVATE_AUTH_REQUIRED, authRequired);
    return () => window.removeEventListener(CUSTOMER_PRIVATE_AUTH_REQUIRED, authRequired);
  }, [session]);
  useEffect(() => {
    if (!isAuthenticated) return;
    // /unete is a public recruitment/onboarding page. Order lifecycle toasts
    // from a previous customer session must never cover its forms.
    if (window.location.pathname === "/unete") return;
    const scope = session.scope();
    return connectCustomerRealtime((event) => {
      void queryClient.invalidateQueries();
      if (event.type === "order.processing") toast.success("Pago confirmado: tu pedido está siendo procesado por el restaurante.");
      if (event.type === "order.status_changed" && typeof event.payload.message === "string") toast.info(event.payload.message);
      if (event.type === "order.tip_added") toast.success(typeof event.payload.message === "string" ? event.payload.message : "Propina enviada a tu Rider.", { duration: 4500 });
    }, { isCurrent: () => session.current(scope), accountKey: String(user?.id) });
  }, [isAuthenticated, user?.id, queryClient, session]);
  return null;
}

function CustomerCatalogRealtimeBridge() {
  const queryClient = useQueryClient();
  useEffect(() => {
    // This bundle also serves operational surfaces. Only the anonymous/public
    // customer catalogue needs the public event stream.
    if (window.location.pathname !== "/") return;

    const revalidateCatalogue = () => {
      void invalidateCatalogQueries(queryClient);
    };
    const stop = connectPublicCatalogRealtime({
      onReady: revalidateCatalogue,
      onCatalogUpdated: (payload) => {
        void invalidateCatalogQueries(queryClient, payload);
      },
    });
    const revalidateWhenVisible = () => {
      if (document.visibilityState === "visible") revalidateCatalogue();
    };

    window.addEventListener("focus", revalidateWhenVisible);
    document.addEventListener("visibilitychange", revalidateWhenVisible);
    return () => {
      stop();
      window.removeEventListener("focus", revalidateWhenVisible);
      document.removeEventListener("visibilitychange", revalidateWhenVisible);
    };
  }, [queryClient]);
  return null;
}

function RouteAppManifest() {
  const season = usePikiSeason();
  useEffect(() => {
    const path = window.location.pathname;
    const manifest = path.startsWith("/partners") ? "/manifest-partners.json" : path.startsWith("/riders") ? "/manifest-riders.json" : path.startsWith("/admin") ? "/manifest-admin.json" : "/manifest.json";
    let link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    if (!link) { link = document.createElement("link"); link.rel = "manifest"; document.head.appendChild(link); }
    link.href = manifest;
    const themeColor = season === "none" ? "#FFD72E" : season === "three_kings" ? "#176244" : "#B82934";
    document.documentElement.style.backgroundColor = themeColor;
    const themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (themeMeta) themeMeta.content = themeColor;
  }, [season]);
  return null;
}

function GoogleAnalyticsPageviews() {
  const [location] = useLocation();
  const lastPage = useRef("");
  useEffect(() => {
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (lastPage.current === currentUrl) return;
    const googleTag = (window as Window & {
      gtag?: (command: string, eventName: string, parameters?: Record<string, string>) => void;
    }).gtag;
    if (!googleTag) return;
    googleTag("event", "page_view", {
      page_title: document.title,
      page_location: window.location.href,
      page_path: location,
      page_referrer: lastPage.current || document.referrer,
    });
    lastPage.current = window.location.href;
  }, [location]);
  return null;
}

export default function App() {
  const [splashDone, setSplashDone] = useState(() => {
    try {
      return sessionStorage.getItem("piki-splash") === "done";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    const manifest = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    if (!manifest) return;
    manifest.href = window.location.pathname.startsWith("/partners") ? "/manifest-partners.json" : "/manifest.json";
  }, []);
  useEffect(() => {
    applyPikiLanguage(getPikiLanguage());
  }, []);
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <TooltipProvider>
          <Toaster position="top-center" richColors />
          <SeasonTheme />
          {!splashDone && (
            <SplashNavidad
              onDone={() => {
                try {
                  sessionStorage.setItem("piki-splash", "done");
                } catch {
                  // Almacenamiento bloqueado: el splash se cierra igualmente.
                }
                setSplashDone(true);
              }}
            />
          )}
          <CustomerCatalogRealtimeBridge />
          <CustomerRealtimeBridge />
          <RouteAppManifest />
          <GoogleAnalyticsPageviews />
          <Router />
          <CookieConsent />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
