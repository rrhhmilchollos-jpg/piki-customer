import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { lazy, Suspense } from "react";
import { Route, Switch, useLocation } from "wouter";
import { useEffect, useRef, useState } from "react";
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
import { COOKIE_CONSENT_EVENT, optionalCookiesAccepted } from "./lib/cookiePreferences";
import { anonymizeAnalyticsUrl } from "./lib/customerAnalyticsPrivacy";
import CustomerReviewPrompt from "./components/CustomerReviewPrompt";

import { captureReferralFromUrl } from "./lib/referral";
const BasesSorteo = lazy(() => import("./pages/BasesSorteo"));
const ComoFunciona = lazy(() => import("./pages/ComoFunciona"));
const WelcomeConditions = lazy(() => import("./pages/WelcomeConditions"));
const JoinPiki = lazy(() => import("./pages/JoinPiki"));
const RestaurantRecruitmentLanding = lazy(() => import("./pages/RecruitmentLanding").then(module => ({ default: module.RestaurantRecruitmentLanding })));
const RiderRecruitmentLanding = lazy(() => import("./pages/RecruitmentLanding").then(module => ({ default: module.RiderRecruitmentLanding })));
const LocalSeoPage = lazy(() => import("./pages/LocalSeoPage").then((module) => ({ default: module.LocalSeoPage })));
const LiveLocalSeoPage = lazy(() => import("./pages/LocalSeoPage").then((module) => ({ default: module.LiveLocalSeoPage })));
const PrlCoursePage = lazy(() => import("./pages/PrlCoursePage"));
const PikiClub = lazy(() => import("./pages/PikiClub"));
const NoticiasIndex = lazy(() => import("./pages/Noticias").then((module) => ({ default: module.NoticiasIndex })));
const NoticiasArticle = lazy(() => import("./pages/Noticias").then((module) => ({ default: module.NoticiasArticle })));
const PoliticaEditorial = lazy(() => import("./pages/Noticias").then((module) => ({ default: module.PoliticaEditorial })));
const AutoriaYTransparencia = lazy(() => import("./pages/Noticias").then((module) => ({ default: module.AutoriaYTransparencia })));
const RiderDocumentationPage = lazy(() => import("./pages/RiderDocumentationPage"));

function Router() {
  return (
    <Suspense fallback={<main className="grid min-h-screen place-items-center bg-[#fffdf5] text-sm font-bold text-[#47564b]">Cargando PIKI…</main>}>
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/pedido/:id" component={Home} />
        <Route path="/como-funciona" component={ComoFunciona} />
        <Route path="/bases-sorteo" component={BasesSorteo} />
        <Route path="/condiciones-bienvenida" component={WelcomeConditions} />
        <Route path="/unete" component={JoinPiki} />
        <Route path="/unete-como-restaurante" component={RestaurantRecruitmentLanding} />
        <Route path="/repartidores" component={RiderRecruitmentLanding} />
        <Route path="/repartidores/documentacion/:token" component={RiderDocumentationPage} />
        <Route path="/piki-club" component={PikiClub} />
        <Route path="/piki-pass" component={PikiClub} />
        <Route path="/formacion-prl" component={PrlCoursePage} />
        {/* Expansion capture pages are static server documents (vercel.json
            rewrites), never catalogue SSR: keep them ahead of the wildcard. */}
        <Route path="/comida-a-domicilio-alzira"><ExpansionSeoPage page="alzira" /></Route>
        <Route path="/comida-a-domicilio-valencia"><ExpansionSeoPage page="valencia" /></Route>
        <Route path="/comida-a-domicilio-albalat-de-la-ribera"><ExpansionSeoPage page="albalat" /></Route>
        <Route path="/comida-a-domicilio-guadassuar"><ExpansionSeoPage page="guadassuar" /></Route>
        <Route path="/comida-a-domicilio-polinya-de-xuquer"><ExpansionSeoPage page="polinya" /></Route>
        <Route path="/hazte-partner-alzira"><ExpansionSeoPage page="partner-alzira" /></Route>
        <Route path="/hazte-partner-valencia"><ExpansionSeoPage page="partner-valencia" /></Route>
        <Route path="/trabajo-rider-alzira"><ExpansionSeoPage page="rider-alzira" /></Route>
        <Route path="/trabajo-rider-valencia"><ExpansionSeoPage page="rider-valencia" /></Route>
        <Route path={/^\/(?:zonas(?:\/|$)|comida-a-domicilio(?:-|\/)|restaurantes-a-domicilio-xativa(?:\/|$)|restaurantes?(?:\/|$)|pizza-a-domicilio(?:-|\/)|hamburguesas(?:-a-domicilio-|\/)|sushi-a-domicilio-|kebab-a-domicilio(?:-|\/)|comida-china-a-domicilio-|cocina\/)/} component={LiveLocalSeoPage} />
        <Route path="/comida-para-recoger-xativa"><LocalSeoPage page="pickup" /></Route>
        <Route path="/hazte-partner-xativa"><LocalSeoPage page="partners" /></Route>
        <Route path="/hazte-partner-ontinyent"><LocalSeoPage page="partners" /></Route>
        <Route path="/hazte-partner-gandia"><LocalSeoPage page="partners" /></Route>
        <Route path="/hazte-partner-onteniente"><LocalSeoPage page="partners" /></Route>
        <Route path="/trabajo-rider-xativa"><LocalSeoPage page="riders" /></Route>
        <Route path="/cobertura"><LocalSeoPage page="coverage" /></Route>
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
    // from a previous cliente session must never cover its forms.
    if (["/unete", "/unete-como-restaurante", "/repartidores"].includes(window.location.pathname)) return;
    const scope = session.scope();
    return connectCustomerRealtime((event) => {
      // Home revalidates only the visible own order on GPS events. Do not
      // refetch the catalogue or unrelated private orders for every rider fix.
      if (event.type !== "rider.location_updated") void queryClient.invalidateQueries();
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
    // Only the anonymous/public customer catalogue needs the public event stream.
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
  useEffect(() => {
    const path = window.location.pathname;
    const manifest = path.startsWith("/partners") ? "/manifest-partners.json" : path.startsWith("/riders") ? "/manifest-riders.json" : path.startsWith("/admin") ? "/manifest-admin.json" : "/manifest.json";
    let link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    if (!link) { link = document.createElement("link"); link.rel = "manifest"; document.head.appendChild(link); }
    link.href = manifest;
    const themeColor = "#0b0d12";
    document.documentElement.style.backgroundColor = themeColor;
    const themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (themeMeta) themeMeta.content = themeColor;
  }, []);
  return null;
}

function GoogleAnalyticsPageviews() {
  const [location] = useLocation();
  const lastPage = useRef("");
  const [accepted, setAccepted] = useState(optionalCookiesAccepted);
  useEffect(() => {
    const update = () => setAccepted(optionalCookiesAccepted());
    window.addEventListener(COOKIE_CONSENT_EVENT, update);
    window.addEventListener("storage", update);
    return () => { window.removeEventListener(COOKIE_CONSENT_EVENT, update); window.removeEventListener("storage", update); };
  }, []);
  useEffect(() => {
    if (!accepted || !optionalCookiesAccepted()) return;
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (lastPage.current === currentUrl) return;
    const googleTag = (window as Window & {
      gtag?: (command: string, eventName: string, parameters?: Record<string, string>) => void;
    }).gtag;
    if (!googleTag) return;
    googleTag("event", "page_view", {
      page_title: document.title,
      page_location: anonymizeAnalyticsUrl(window.location.href),
      page_path: anonymizeAnalyticsUrl(location),
      page_referrer: anonymizeAnalyticsUrl(lastPage.current ? `${window.location.origin}${lastPage.current}` : document.referrer),
    });
    lastPage.current = currentUrl;
  }, [location, accepted]);
  return null;
}

export default function App() {
  useEffect(() => {
    captureReferralFromUrl();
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
          <CustomerCatalogRealtimeBridge />
          <CustomerRealtimeBridge />
          <RouteAppManifest />
          <GoogleAnalyticsPageviews />
          <CustomerReviewPrompt />
          <Router />
          <CookieConsent />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
const ExpansionSeoPage = lazy(() => import("./pages/LocalSeoPage").then((module) => ({ default: module.ExpansionSeoPage })));
