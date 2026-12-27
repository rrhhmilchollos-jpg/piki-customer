import { trpc } from "@/lib/trpc";
import AccountHub from "@/components/AccountHub";
import { GooglePlayBadge, HomeWhyPiki, HomeApp } from "@/components/HomeConversion";
import { BasketRestaurantChangeDialog } from "@/components/BasketRestaurantChangeDialog";
import { catalogueWithLinkedRestaurant, GO_TACOS_CANALS, restaurantMatchesIdentifier } from "@/lib/restaurantLinks";
import { useRestaurantLink } from "@/hooks/useRestaurantLink";
import { CustomerMarketingFooter, PostOrderAttributionSurvey } from "@/components/CustomerMarketing";
import { CUSTOMER_HOME_TITLE, CUSTOMER_HOME_DESCRIPTION, HOME_FOOD_CATEGORIES, matchesHomeFoodCategory } from "@shared/customerHomeContent";
import { checkoutEmail } from "@/lib/checkoutEmail";
import { customerAuthErrorMessage, customerPaymentErrorMessage, geolocationErrorMessage } from "@/lib/customerUxErrors";
import { CustomerImage } from "@/components/CustomerImage";
import { replaceUnsubmittedCustomerCheckoutAttempt, customerCheckoutAttemptScope, prepareCustomerCheckoutAttempt, preserveCustomerCheckoutAttempt, resumeCustomerCheckoutAttempt, completeCustomerCheckoutAttempt, customerCheckoutAttemptForOrder, rejectUncreatedCustomerCheckoutAttempt, hasPendingCustomerCheckoutAttempt } from "@/lib/customerCheckoutAttempt";
import { effectivePaymentAvailability, canSelectPaymentForQuote, paymentAvailabilityMessage } from "@shared/customerPaymentAvailability";
import { CustomerAccountIdentity } from "@/components/CustomerAccountIdentity";
import { CustomerLiveTracking, liveTrackingEtaLabel, type CustomerTrackingView } from "@/components/CustomerLiveTracking";
import { CustomerTrackingCard } from "@/components/CustomerTrackingCard";
import { latestRiderTracking } from "@shared/customerRiderIdentity";
import { ProductCustomizer } from "@/components/ProductCustomizer";
import { ProductAllergens } from "@/components/ProductAllergens";
import { AnnouncementDetail } from "@/components/KazokuPartners";
import { AddressPinMap } from "@/components/AddressPinMap";
import { GoogleDeliveryAddressFlow } from "@/components/GoogleDeliveryAddressFlow";
import { ExpansionSearch } from "@/components/ExpansionSearch";
import { expansionAddressCandidate, expansionMunicipality, type ExpansionResolution } from "@/lib/expansion";
import { canScheduleCustomerRestaurant, customerCatalogueUnavailableLabel, municipalCustomerCatalogue, visibleCustomerCatalogue } from "@/lib/customerCatalogueView";
import { belongsToMunicipality, expansionLocality, loadOfficialMunicipalities, resolveMunicipality, restaurantMunicipality, structuredMunicipality, type LocationSuggestion, type Municipality } from "@/lib/municipalities";
import { addressConfirmationMatches, addressHasStreetNumber, addressSearchQuery, addressWithGeography, canSearchDeliveryAddress, composeDeliveryAddress, composeDeliveryInstructions, confirmAddressSuggestion, confirmMapPoint, confirmReverseAddress, hasEmbeddedPostalCode, isValidAddressLocality, isValidDeliveryPoint, isSpecificUnnumberedStreet, isValidSpanishPostalCode, splitDeliveryInstructions, splitSavedDeliveryAddress, type AddressCandidate, type AddressConfirmation } from "@/lib/deliveryAddress";
import { loadPartnerInformation, visibleAnnouncements } from "@/lib/customerAnnouncements";
import { readLastDeliveryAddress, writeLastDeliveryAddress } from "@/lib/lastDeliveryAddress";
import { toggleFavoriteId, useFavoriteIds } from "@/lib/favorites";
import { coverageCopy, coverageState, type CoverageState } from "@/lib/coverageStatus";
import { fetchDeliveryCoverage } from "@/lib/deliveryCoverage";
import { readStoredBasket, restoreStoredBasket, writeStoredBasket } from "@/lib/basketPersistence";
import { addBasketItem, basketQuoteInput, basketSubtotalCents, changeBasketQuantity, emptyBasket, reconcileBasket, selectionsAreValid, type CustomerBasket } from "@/lib/customerBasket";
import { checkoutMatchesQuote, quoteReadyForCheckout, validCanonicalQuote } from "@shared/customerQuote";
import { useCustomerOrderQuote } from "@/hooks/useCustomerOrderQuote";
import { useVerifiedCustomerOrders } from "@/hooks/useVerifiedCustomerOrders";
import { customerTrackingEnded, watchCustomerOrderTracking } from "@/lib/customerTrackingRealtime";
import { connectCustomerRealtime } from "@/lib/realtime";
import { customerIdentitySession } from "@/lib/customerIdentitySession";
import { checkoutRecipient } from "@/lib/customerCheckout";
import { CheckoutRecipientFields, GuestCheckoutNotice } from "@/components/CheckoutRecipientFields";
import { basketConfirmationKey, canClearSubmittedBasket, clearGuestOrderAccess, guestTokenForOrder, readGuestOrderAccess, saveGuestOrderAccess, validGuestToken, type GuestOrderAccess } from "@/lib/guestOrderAccess";
import { customerChatAvailable, customerChatFinished } from "@shared/customerChat";
import { RestaurantInfoModal } from "@/components/RestaurantInfoModal";
import { resolveRestaurantCoverImage } from "@/lib/restaurantMedia";
import { isMenuItemOrderable, selectedOptionNames } from "@/lib/menu";
import { PENDING_ALLERGEN_INFORMATION } from "../../../shared/menuAllergens";
import { MapView } from "@/components/Map";
import CustomerNotificationCenter from "@/components/CustomerNotificationCenter";
import CodCardGuarantee from "@/components/CodCardGuarantee";
import { PostOrderClub } from "@/components/PostOrderClub";
import { CheckoutBreakdown } from "@/components/CheckoutBreakdown";
import { CheckoutReferralCode } from "@/components/CheckoutReferralCode";
import { withReferralPromoCode } from "@/lib/referralCoupons";
import { useCheckoutJingle } from "@/hooks/useCheckoutJingle";
import { useIsMutating, useQuery, useQueryClient } from "@tanstack/react-query";
import { getMutationKey, getQueryKey } from "@trpc/react-query";
import { LanguageSelector } from "@/components/LanguageSelector";
import { promotionCampaigns } from "@/lib/promotions";
import { hasPublishedOrderAvailability, publishedDeliveryEstimate } from "@/lib/customerCardSignals";
import { customerPollingInterval, isAbortError } from "@/lib/polling";
import { isRecentActiveCustomerOrder } from "@/lib/orderVisibility";
import { cashUnavailableMessage, checkoutPaymentMessage, checkoutResponseAction, hasApprovedCashWithoutCard, hasPersistedCustomerOrderId, hasVerifiedPayment, isCustomerCheckoutMethodEnabled, isTerminalCustomerCheckout, isTrustedStripeCheckoutUrl, runCustomerCheckoutAction } from "@/lib/checkoutSafety";
import { customerOrderCanTrackFulfillment, customerOrderPayment, customerOrderTrackingMessage, customerOrderTrackingStage, type CustomerOrderPayment, type TrackingStage } from "@/lib/customerOrderTracking";
import { useAuth } from "@/_core/hooks/useAuth";
import { usePikiReleaseCheckoutReady } from "@/pikiReleaseAccess";
import { customerAllowedPaymentMethods, customerCashWithoutCardAvailable, selectCustomerPaymentMethod } from "@/lib/customerPaymentMethods";
import { orderReference } from "@shared/orderReference";
import type { MenuItem, ModifierSelection, Restaurant } from "../../../server/catalog";
// Home actions require affirmative canonical canOrder, not permissive legacy defaults.
import { hasPublishedOrderAvailability as isRestaurantOrderable } from "@/lib/customerCardSignals";
import { catalogueBrowseFilter, catalogueFounderPriority } from "@shared/catalogGeography";
import { isCustomerVisibleRestaurant } from "@/lib/customerCatalogPolicy";
import { Capacitor } from "@capacitor/core";
import { nextOpeningSlots, publishedClosingSoon, publishedHoursLabel, publishedWeeklyHoursLabel } from "@/lib/publishedOpeningHours";
import {
  ArrowLeft,
  Heart,
  UserRound,
  ArrowRight,
  Banknote,
  Boxes,
  BriefcaseBusiness,
  Check,
  ChevronDown,
  ChevronRight,
  Clock3,
  Coffee,
  CreditCard,
  Flame,
  Gift,
  Home as HomeIcon,
  Info,
  Leaf,
  LogIn,
  MapPin,
  Hammer,
  MessageCircle,
  Menu,
  Minus,
  Navigation,
  Pizza,
  Pill,
  PawPrint,
  Plus,
  Salad,
  Search,
  ShoppingBag,
  Sparkles,
  Star,
  Store,
  ShoppingBasket,
  Dumbbell,
  Truck,
  Utensils,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { buildReorderBasket, onReorderEvent } from "@/lib/reorderBasket";

type CustomizingProduct = { restaurant: Restaurant; item: MenuItem };
type TrackingOrder = CustomerOrderPayment & { id: string; orderNumber?: string | null; pickupShortCode?: string | null; shortOrderNumber?: string | null; restaurant: string; eta: string; stage: TrackingStage; totalCents?: number };

const money = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });
function cashPolicySummary(cash: { minOrderCents?: number; maxOrderCents?: number } | null | undefined): string {
  const min = cash?.minOrderCents;
  const max = cash?.maxOrderCents;
  if (typeof min !== "number" || !Number.isSafeInteger(min) || min < 0 || typeof max !== "number" || !Number.isSafeInteger(max) || max < 0) {
    return "El mínimo y el límite de efectivo se verifican según la política vigente del servidor.";
  }
  return `Mínimo para efectivo: ${money.format(min / 100)}. Límite máximo por pedido: ${money.format(max / 100)}.`;
}
const API_URL = (import.meta.env.VITE_API_URL ?? "https://api.pikidelivery.com").replace(/\/$/, "");
const MAX_ACCEPTABLE_GPS_ACCURACY_METERS = 100;
const GPS_RETRY_COUNT = 3;

function restaurantUnavailableMessage(restaurant: Restaurant) {
  return customerCatalogueUnavailableLabel(restaurant);
}

function getFreshPrecisePosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    let attempts = 0;
    let bestAccuracy = Number.POSITIVE_INFINITY;
    let lastPosition: GeolocationPosition | null = null;

    const request = () => {
      attempts += 1;
      navigator.geolocation.getCurrentPosition((position) => {
        lastPosition = position;
        bestAccuracy = Math.min(bestAccuracy, Number(position.coords.accuracy));
        if (Number.isFinite(position.coords.accuracy) && position.coords.accuracy >= 0 && position.coords.accuracy <= MAX_ACCEPTABLE_GPS_ACCURACY_METERS && isValidDeliveryPoint(position.coords)) {
          resolve(position);
          return;
        }
        if (attempts < GPS_RETRY_COUNT) {
          window.setTimeout(request, 900);
          return;
        }
        const error = new Error(`Precisión GPS insuficiente (${Math.round(bestAccuracy)} m)`);
        (error as Error & { position?: GeolocationPosition }).position = lastPosition || undefined;
        reject(error);
      }, reject, { enableHighAccuracy: true, maximumAge: 0, timeout: 12_000 });
    };

    request();
  });
}

function CoverageNotice({ state, onRetry }: { state: CoverageState; onRetry?: () => void }) {
  if (state === "idle") return null;
  const copy = coverageCopy[state];
  const tone = copy.tone === "good" ? "border-[#1f6b4a] bg-[#123528] text-[#7ee2b8]" : copy.tone === "wait" ? "border-[#2c2f36] bg-[#171a20] text-[#a7adb8]" : "border-[#6b2d1d] bg-[#2b1710] text-[#ffb59d]";
  return <div role="status" aria-live="polite" data-coverage-state={state} className={`mt-2 rounded-xl border px-3 py-2 text-sm ${tone}`}><p className="font-extrabold">{copy.title}</p><p className="text-xs opacity-80">{copy.detail}</p>{state === "error" && onRetry && <button type="button" onClick={onRetry} className="mt-2 text-xs font-bold underline">Reintentar cobertura</button>}</div>;
}
function SectionTitle({ eyebrow, title, action }: { eyebrow?: string; title: string; action?: string }) {
  return (
    <div className="mb-5 flex items-end justify-between gap-4">
      <div>
        {eyebrow && <p className="mb-1 text-xs font-bold uppercase tracking-[0.18em] text-[#f5a623]">{eyebrow}</p>}
        <h2 className="font-display text-3xl font-semibold tracking-[-0.04em] text-white sm:text-4xl">{title}</h2>
      </div>
      {action && (
        <button className="group hidden items-center gap-1 text-sm font-bold text-white sm:flex" onClick={() => document.getElementById("restaurantes")?.scrollIntoView({ behavior: "smooth" })}>
          {action} <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
        </button>
      )}
    </div>
  );
}

function QuantityControl({ quantity, onChange }: { quantity: number; onChange: (quantity: number) => void }) {
  return (
    <div className="flex items-center gap-1 rounded-full bg-[#f5a623] p-1 shadow-sm">
      <button aria-label="Restar unidad" onClick={() => onChange(quantity - 1)} className="grid h-7 w-7 place-items-center rounded-full text-[#171a20] transition hover:bg-[#ffb840] active:scale-95">
        <Minus className="h-3.5 w-3.5" />
      </button>
      <span className="min-w-4 text-center text-sm font-bold text-[#171a20]">{quantity}</span>
      <button aria-label="Sumar unidad" onClick={() => onChange(quantity + 1)} className="grid h-7 w-7 place-items-center rounded-full bg-[#f5a623] text-[#171a20] transition hover:bg-[#ffb840] active:scale-95">
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

function RestaurantCard({ restaurant, onOpen, now, hasAddress = true }: { restaurant: Restaurant; onOpen: (restaurant: Restaurant) => void; now: number; hasAddress?: boolean }) {
  const favoriteIds = useFavoriteIds();
  const isFavorite = favoriteIds.includes(restaurant.id);
  const orderable = isRestaurantOrderable(restaurant);
  const localDirectory = restaurant.listingType === "local_directory";
  const locality = restaurant.locality?.trim() || "Localidad por confirmar";
  const titleId = `restaurant-card-${restaurant.id}-title`;
  const statusId = `restaurant-card-${restaurant.id}-status`;
  const unavailableMessage = restaurantUnavailableMessage(restaurant);
  const hasRating = typeof restaurant.reviews === "number" && restaurant.reviews >= 3 && typeof restaurant.rating === "number" && Number.isFinite(restaurant.rating);
  const isNewOnPiki = !hasRating;
  const deliveryEstimate = publishedDeliveryEstimate(restaurant);
  const deliveryFee = hasAddress && typeof restaurant.fee === "number" && Number.isFinite(restaurant.fee) ? money.format(restaurant.fee) : null;
  const minimumOrder = Number.isInteger(restaurant.minimumOrderCents) && restaurant.minimumOrderCents! > 0 ? money.format(restaurant.minimumOrderCents! / 100) : null;
  const schedule = publishedWeeklyHoursLabel(restaurant) || publishedHoursLabel(restaurant, new Date(now));
  const rawImage = restaurant.image?.trim() || "";
  const legacyCover = /ejIfwszsokEgFUXk|CFyAzGJkUFVJdesN|qqnFaSIenuEDMive|PSnZzuCOslUOgNQN|\/catalog\/kazoku\/|placeholder|\/restaurants\/covers\/|\/images\/home\//i.test(rawImage);
  const cuisineKey = `${restaurant.name} ${restaurant.category || ""} ${restaurant.cuisine || ""}`.toLocaleLowerCase("es-ES");
  const editorialCover = /pollo|rooster|chicken/.test(cuisineKey) ? "https://pikidelivery.com/images/home/rooster-card.webp" : /kebab|durum|doner/.test(cuisineKey) ? "https://pikidelivery.com/images/home/kebab-card.webp" : /taco|mexic/.test(cuisineKey) ? "https://pikidelivery.com/images/home/tacos-card.webp" : /sushi|japon|poke/.test(cuisineKey) ? "https://pikidelivery.com/images/home/sushi-card.webp" : /pizza/.test(cuisineKey) ? "https://pikidelivery.com/images/home/pizza-card.webp" : /asiat|ramen|wok|thai/.test(cuisineKey) ? "https://pikidelivery.com/images/home/asian-card.webp" : "https://pikidelivery.com/images/home/burger-card.webp";
  const coverAsset = { src: rawImage && !legacyCover ? rawImage : editorialCover, alt: `Especialidades de ${restaurant.name}`, source: rawImage && !legacyCover ? "custom" : "category_editorial" } as const;
  const closingSoon = publishedClosingSoon(restaurant, new Date(now));
  const available = hasPublishedOrderAvailability(restaurant);

  const content = (
    <>
      <div className={`restaurant-card__media relative h-40 overflow-hidden bg-[#171a20] sm:h-44 ${orderable ? "" : "opacity-90"}`}>
        <CustomerImage src={coverAsset.src} alt={coverAsset.alt} loading="lazy" decoding="async" className={`h-full w-full object-cover transition duration-500 ${orderable ? "group-hover:scale-105" : ""}`} />
        <div className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent" />
        {coverAsset.source !== "custom" && <span className="home-photo-caption">Foto ilustrativa</span>}
        {(restaurant.goldenFounder || restaurant.goldFounder) ? (
          <span className="absolute left-3 top-3 rounded-full bg-[#f5a623] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.13em] text-[#171a20] shadow-sm">Golden Fundador</span>
        ) : localDirectory ? (
          <span className="absolute left-3 top-3 rounded-full bg-[#171a20]/90 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.13em] text-[#c8cdd6] shadow-sm">Comercio local</span>
        ) : orderable && restaurant.promoted ? (
          <span className="absolute left-3 top-3 rounded-full bg-[#f5a623] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.13em] text-[#171a20] shadow-sm">Destacado</span>
        ) : null}
        {orderable && <span className="absolute right-3 top-3 rounded-full bg-[#12b76a] px-2.5 py-1 text-[11px] font-extrabold text-white shadow-sm">Abierto ahora</span>}
        {isNewOnPiki && restaurant.promoted !== true && <span className="absolute left-3 top-3 rounded-full bg-[#f5a623] px-2.5 py-1 text-[11px] font-extrabold text-[#171a20] shadow-sm">Nuevo · {restaurant.category || restaurant.cuisine || "Local"}</span>}
      </div>
      <div className="restaurant-card__body relative p-4">
        <div className="restaurant-card__identity mb-2 min-w-0 w-full">
          <h3 id={titleId} className="restaurant-card__title text-base font-extrabold tracking-[-0.02em] text-white">{restaurant.name}</h3>
          <p className="restaurant-card__locality mt-1 flex items-start gap-1.5 text-sm font-semibold text-[#a7adb8]"><MapPin aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" /><span>{locality}</span></p>
          {(restaurant.goldenFounder || restaurant.goldFounder) && <p className="mt-0.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#f5a623]">Partner Gold fundador de PIKI</p>}
        </div>
        {!orderable && !localDirectory && <span id={statusId} data-restaurant-status className="restaurant-card__status mb-3 inline-flex rounded-full bg-[#2b1710] px-2.5 py-1 text-xs font-extrabold text-[#ffb59d]">{unavailableMessage}</span>}
        <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs font-semibold text-[#a7adb8]">
          <Star aria-hidden="true" className="h-3.5 w-3.5 fill-[#f5a623] text-[#f5a623]" />
          <span className="text-white">{hasRating ? `${restaurant.rating!.toFixed(1)} (${restaurant.reviews})` : "Nuevo"}</span>
          {deliveryEstimate && <><span aria-hidden="true">·</span><span>{deliveryEstimate}</span></>}
          {deliveryFee && <><span aria-hidden="true">·</span><span>Envío {deliveryFee}</span></>}
          {minimumOrder && <><span aria-hidden="true">·</span><span>Pedido mín. {minimumOrder}</span></>}
          {closingSoon && <><span aria-hidden="true">·</span><span className="text-[#ffb59d]">{closingSoon}</span></>}
        </p>
        <p className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-[#7d8593]"><Clock3 className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">{schedule}</span></p>
        {available && <p className="mt-2 text-xs font-semibold text-[#7ee2b8]">Admite pedidos · confirma tu dirección</p>}
        <p className="restaurant-card__action mt-2 flex items-center gap-1 text-xs font-extrabold text-[#f5a623]">{localDirectory ? "Solicitar en PIKI" : orderable ? "Ver carta" : "Consultar carta · programar"}<ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-1" /></p>
      </div>
    </>
  );

  return (
    <article aria-labelledby={titleId} className="restaurant-card card-lift group relative min-w-0 overflow-hidden rounded-2xl border border-[#23262e] bg-[#12141a] shadow-[0_5px_16px_rgba(0,0,0,.35)]">
      {content}
      {/* A separate transparent target preserves heading semantics and full-card navigation. */}
      <button type="button" onClick={() => onOpen(restaurant)} aria-label={`${localDirectory ? "Ver ficha" : "Ver carta"} de ${restaurant.name} · ${locality}`} aria-describedby={!orderable && !localDirectory ? statusId : undefined} className="restaurant-card__open absolute inset-0 z-10 w-full rounded-[inherit] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#f5a623]" />
      <button type="button" onClick={(event) => { event.stopPropagation(); const nowFavorite = toggleFavoriteId(restaurant.id); if (nowFavorite === isFavorite) { toast.error("No se pudo guardar en este dispositivo", { description: "Revisa que el navegador permita guardar datos." }); return; } toast.success(nowFavorite ? "Guardado en favoritos" : "Quitado de favoritos"); }} aria-pressed={isFavorite} aria-label={isFavorite ? `Quitar ${restaurant.name} de favoritos` : `Guardar ${restaurant.name} en favoritos`} className="absolute right-3 top-12 z-20 grid h-9 w-9 place-items-center rounded-full bg-[#171a20]/85 text-[#ff7a59] shadow-sm backdrop-blur transition hover:scale-105 active:scale-95"><Heart className={`h-4 w-4 transition ${isFavorite ? "fill-red-600 text-red-600" : ""}`} /></button>
    </article>
  );
}

export default function Home() {
  const nativeCustomer = Capacitor.isNativePlatform();
  const releaseCheckoutReady = usePikiReleaseCheckoutReady();
  const { user, isAuthenticated, loading: authLoading, error: authError, refresh: refreshAuth } = useAuth();
  const queryClient = useQueryClient();
  const trackingSession = customerIdentitySession(queryClient, getQueryKey(trpc.auth.me, undefined, "query"));
  // A failed session restore is not proof that the customer chose guest checkout.
  const checkoutScope = authLoading || authError ? null : customerCheckoutAttemptScope(isAuthenticated ? String(user!.id) : null);
  const recoveredCheckoutScope = useRef<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const nextBoundary = promotionCampaigns.flatMap((campaign) => [campaign.startsAt, campaign.endsAt])
      .map((value) => value ? Date.parse(value) : NaN).filter((value) => Number.isFinite(value) && value > now)
      .reduce((next, value) => Math.min(next, value), Infinity);
    const timeout = window.setTimeout(() => setNow(Date.now()), Math.max(1, Math.min(30_000, 60_000 - now % 60_000, nextBoundary - now)));
    const refresh = () => setNow(Date.now());
    document.addEventListener("visibilitychange", refresh);
    return () => { window.clearTimeout(timeout); document.removeEventListener("visibilitychange", refresh); };
  }, [now]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [selectedRestaurant, setSelectedRestaurant] = useState<Restaurant | null>(null);
  const [scheduledFor, setScheduledFor] = useState<string | null>(null);
  const { request: restaurantLink, open: openRestaurantLink } = useRestaurantLink();
  const handledRestaurantLink = useRef<string | null>(null);
  const linkedModalRestaurantId = useRef<string | null>(null);
  const failedRestaurantLink = useRef<string | null>(null);
  const hasValidScheduledSlot = (restaurant: Restaurant | null | undefined) => Boolean(
    restaurant && canScheduleCustomerRestaurant(restaurant) && scheduledFor && nextOpeningSlots(restaurant).some(slot => slot.value === scheduledFor)
  );
  const [restaurantInfoOpen, setRestaurantInfoOpen] = useState(false);
  const [basket, setBasket] = useState<CustomerBasket>(emptyBasket);
  const cartRestaurant = basket.restaurant;
  const cart = basket.lines;
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "stripe" | "bizum">("stripe");
  const [globalCashPaymentsEnabled, setGlobalCashPaymentsEnabled] = useState(false);
  const [requestedOrderId, setRequestedOrderId] = useState<string | null>(null);
  const [pendingCheckoutOrderId, setPendingCheckoutOrderId] = useState<string | null>(null);
  const [trackingRealtimeClosedId, setTrackingRealtimeClosedId] = useState<string | null>(null);
  const [trackingRealtimePatch, setTrackingRealtimePatch] = useState<Partial<CustomerTrackingView> | null>(null);
  const [checkoutReturnOrderId, setCheckoutReturnOrderId] = useState<string | null>(null);
  const [guestAccess, setGuestAccess] = useState<GuestOrderAccess | null>(() => readGuestOrderAccess());
  const submittedBasket = useRef<{ id: string; basketKey: string | null } | null>(null);
  const [deliveryNote, setDeliveryNote] = useState("");
  const [referralPromo, setReferralPromo] = useState<{ accountId: string; scope: number; code: string } | null>(null);
  const promoCode = isAuthenticated && referralPromo?.accountId === String(user?.id) && trackingSession.sameRequest(referralPromo.scope) ? referralPromo.code : "";
  const [recipientName, setRecipientName] = useState("");
  const [recipientPhone, setRecipientPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  // Con sesión iniciada, la confirmación se envía al email de la cuenta.
  useEffect(() => {
    const accountEmail = String((user as any)?.email || "");
    if (isAuthenticated && accountEmail) setCustomerEmail(prev => prev || accountEmail);
  }, [isAuthenticated, user]);
  useEffect(() => {
    if (!checkoutScope || recoveredCheckoutScope.current === checkoutScope) return;
    const resumed = resumeCustomerCheckoutAttempt(checkoutScope);
    recoveredCheckoutScope.current = checkoutScope;
    if (resumed.orderId) {
      setPendingCheckoutOrderId(resumed.orderId);
      setRequestedOrderId(current => current || resumed.orderId);
      toast("Recuperando tu pedido anterior", { description: "No abriremos otro pago. Estamos consultando el pedido y su estado con tu cuenta o acceso guardado." });
    }
  }, [checkoutScope]);
  const checkoutRecoveryPending = !checkoutScope || recoveredCheckoutScope.current !== checkoutScope;
  useEffect(() => {
    document.title = CUSTOMER_HOME_TITLE;
    const description = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (description) description.content = CUSTOMER_HOME_DESCRIPTION;
  }, []);
  const [addressOpen, setAddressOpen] = useState(false);
  const [googleAddressMode, setGoogleAddressMode] = useState(false);
  const [googleSeedAddress, setGoogleSeedAddress] = useState("");
  const [address, setAddress] = useState("");
  const [addressDraft, setAddressDraft] = useState(address);
  const [addressPortal, setAddressPortal] = useState("");
  const [addressFloor, setAddressFloor] = useState("");
  const [addressDoor, setAddressDoor] = useState("");
  const [addressWithoutNumber, setAddressWithoutNumber] = useState(false);
  const [addressInstructionsDraft, setAddressInstructionsDraft] = useState("");
  const [ambiguousAddressInstructions, setAmbiguousAddressInstructions] = useState(false);
  const [addressPostalCode, setAddressPostalCode] = useState("");
  const [addressLocality, setAddressLocality] = useState("");
  const [deliveryMunicipality, setDeliveryMunicipality] = useState<Municipality | null>(null);
  const [draftMunicipality, setDraftMunicipality] = useState<Municipality | null>(null);
  const pendingMunicipality = useRef<Municipality | null>(null);
  // Dirección completa (con indicaciones) del pedido actual cuando la guardada en cuenta es la versión sin ellas.
  const pendingFullAddress = useRef<string | null>(null);
  const [officialMunicipalities, setOfficialMunicipalities] = useState<Municipality[]>([]);
  const [localityContextError, setLocalityContextError] = useState("");
  const [deliveryLocation, setDeliveryLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const [draftDeliveryLocation, setDraftDeliveryLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const [draftConfirmation, setDraftConfirmation] = useState<AddressConfirmation | null>(null);
  const [mapCandidate, setMapCandidate] = useState<AddressCandidate | null>(null);
  const [mapSearchLocked, setMapSearchLocked] = useState(false);
  const addressLookupVersion = useRef(0);
  const suggestionsVersion = useRef(-1);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [deviceLocationBusy, setDeviceLocationBusy] = useState(false);
  const [addressResolving, setAddressResolving] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [locationSuggestions, setLocationSuggestions] = useState<LocationSuggestion[]>([]);
  const [locationsLoading, setLocationsLoading] = useState(false);
  const [tracking, setTracking] = useState<TrackingOrder | null>(null);
  const [trackingDismissedOrderId, setTrackingDismissedOrderId] = useState<string | null>(null);
  const [customizing, setCustomizing] = useState<CustomizingProduct | null>(null);
  const [pendingBasketChange, setPendingBasketChange] = useState<(CustomizingProduct & { selections: ModifierSelection[]; quantity: number; silent: boolean; notes?: string; basketKey: string | null }) | null>(null);
  // Sin municipio fijado al abrir: la cabecera no debe afirmar una ciudad.
  // Se resuelve con GPS, con la ciudad elegida o con la dirección confirmada.
  const [browseMunicipality, setBrowseMunicipality] = useState<Municipality | null>(null);
  const [expansionSelection, setExpansionSelection] = useState<ExpansionResolution | null>(null);
  const expansionWaitlist = expansionSelection?.coverage === "not_covered";
  // Only the existing address/pin flow can update deliveryLocation or reviewed state.
  // A new saved/confirmed address ends browse-only context, not a CP selection.
  useEffect(() => { setExpansionSelection(null); }, [address, deliveryLocation]);
  const [selectedAnnouncementSlug, setSelectedAnnouncementSlug] = useState<string | null>(null);
  const browseLocality = browseMunicipality?.name ?? null;
  const currentMunicipality = useMemo(() => {
    const raw = deliveryMunicipality || browseMunicipality;
    return raw ? resolveMunicipality(officialMunicipalities, raw.code || raw.name, raw.province) || raw : null;
  }, [browseMunicipality, deliveryMunicipality, officialMunicipalities]);
  useEffect(() => {
    const controller = new AbortController();
    void fetch(`${API_URL}/api/v1/payments/status`, { signal: controller.signal, headers: { Accept: "application/json" }, cache: "no-store" })
      .then((response) => response.ok ? response.json() : null)
      .then((payload: unknown) => { if (payload && typeof payload === "object" && "cashPaymentsEnabled" in payload) setGlobalCashPaymentsEnabled((payload as { cashPaymentsEnabled?: unknown }).cashPaymentsEnabled === true); })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const context = expansionLocality(params);
    let active = true;
    if (context) void loadOfficialMunicipalities().then(items => {
      if (!active) return;
      const resolved = resolveMunicipality(items, context.value, context.province);
      if (resolved) setBrowseMunicipality(resolved);
      else setLocalityContextError(`No se pudo identificar un municipio único para «${context.value}». Selecciona municipio, provincia o código INE.`);
    });
    setSelectedAnnouncementSlug(params.get("announcement"));
    return () => { active = false; };
  }, []);
  useEffect(() => {
    // Solo el modal literal de Stripe es sensible a una sustitución del worker.
    // Una cesta abierta o el foco de un formulario no deben bloquear el PWA.
    window.dispatchEvent(new CustomEvent("piki-sensitive-activity", { detail: { active: checkoutOpen } }));
    return () => { window.dispatchEvent(new CustomEvent("piki-sensitive-activity", { detail: { active: false } })); };
  }, [checkoutOpen]);
  // AccountHub owns a different useAuth instance. Observe logout globally too.
  const loggingOut = useIsMutating({ mutationKey: getMutationKey(trpc.auth.logout) }) > 0;
  const checkoutJingle = useCheckoutJingle({
    active: checkoutOpen && isAuthenticated && !loggingOut,
    authenticated: isAuthenticated && !loggingOut,
  });

  const catalogInput = useMemo(() => {
    if (expansionSelection && expansionSelection.coverage !== "not_covered") return catalogueBrowseFilter("", expansionSelection.city, null);
    const destination = deliveryLocation || draftDeliveryLocation;
    return destination ? { deliveryLocation: destination } : catalogueBrowseFilter(address, browseLocality, deliveryMunicipality);
  }, [address, browseLocality, deliveryMunicipality, deliveryLocation, draftDeliveryLocation, expansionSelection]);
  // Opening/closing transitions happen even without a catalogue mutation.
  // Revalidate with the server instead of calculating business hours locally.
  // Browsing includes informational/small localities, never inferred coverage.
  const { data: publishedRestaurants, dataUpdatedAt: catalogUpdatedAt, isLoading, isError: catalogError, refetch: refetchCatalogue } = trpc.catalog.list.useQuery(catalogInput, {
    // Canonical public availability stays on a 30-second foreground cadence.
    // React Query coalesces this key with SSE invalidations.
    refetchInterval: customerPollingInterval(30_000),
    refetchOnWindowFocus: true,
    refetchIntervalInBackground: false,
    retry: false,
  });
  const linkedRestaurantQuery = trpc.catalog.byId.useQuery({ id: restaurantLink.identifier || "" }, {
    enabled: Boolean(restaurantLink.identifier), retry: false,
    refetchInterval: customerPollingInterval(30_000), refetchOnWindowFocus: true, refetchIntervalInBackground: false,
  });
  const linkedRestaurant = useMemo(() => !linkedRestaurantQuery.isError && restaurantLink.identifier && restaurantMatchesIdentifier(linkedRestaurantQuery.data, restaurantLink.identifier)
    ? linkedRestaurantQuery.data : null, [linkedRestaurantQuery.data, linkedRestaurantQuery.isError, restaurantLink.identifier]);
  // Keep browse/address context untouched. A canonical location-scoped row wins
  // when present; the linked public menu can also be read outside that filter.
  const menuCatalogue = useMemo(() => catalogueWithLinkedRestaurant(publishedRestaurants, linkedRestaurant), [publishedRestaurants, linkedRestaurant]);
  // "Volver a pedir" from the order history: replace the basket with the rebuilt
  // order, then open the cart so the customer reviews address (saved default) and pays.
  const reorderCatalogue = useRef(menuCatalogue);
  useEffect(() => { reorderCatalogue.current = menuCatalogue; }, [menuCatalogue]);
  useEffect(() => onReorderEvent(({ cart }) => {
    const result = buildReorderBasket(reorderCatalogue.current || [], cart);
    if (!result.added) {
      const description = result.reason === "restaurant_unavailable"
        ? "Este restaurante no reparte en tu zona ahora mismo."
        : result.reason === "restaurant_closed"
          ? "Puedes volver a pedir cuando abra."
          : "Hemos actualizado la carta: elige los productos que quieras.";
      toast.error(result.reason === "restaurant_closed" ? `${cart.restaurant?.name || "El restaurante"} está cerrado ahora` : result.reason === "restaurant_unavailable" ? "Restaurante no disponible" : "Nada de ese pedido está disponible hoy", { description });
      return;
    }
    submittedBasket.current = null;
    setScheduledFor(null);
    setSelectedRestaurant(result.basket.restaurant);
    setBasket(result.basket);
    setCartOpen(true);
    const removed = result.unavailable.length;
    toast(removed ? `${removed} producto${removed === 1 ? " ya no está disponible y se ha quitado" : "s ya no están disponibles y se han quitado"}` : "Pedido cargado en tu cesta",
      { description: removed ? result.unavailable.slice(0, 3).join(", ") + (removed > 3 ? "…" : "") + ". Revisa la cesta y la dirección antes de pagar." : result.priceChanged ? "Hemos aplicado los precios de hoy. Revisa tu dirección y confirma." : "Revisa tu dirección habitual y confirma el pedido." });
  }), []);
  useEffect(() => {
    if (!restaurantLink.identifier || linkedRestaurantQuery.isLoading || linkedRestaurantQuery.isFetching) return;
    const key = `${restaurantLink.version}:${restaurantLink.identifier}`;
    if (handledRestaurantLink.current === key) return;
    if (!linkedRestaurant) {
      if (failedRestaurantLink.current !== key) toast("No hemos podido abrir esta carta", { description: "El restaurante no está publicado o la consulta ha fallado. Puedes volver a intentarlo; tu cesta y dirección se conservan." });
      failedRestaurantLink.current = key;
      return;
    }
    handledRestaurantLink.current = key;
    linkedModalRestaurantId.current = linkedRestaurant.id;
    if (selectedRestaurant?.id !== linkedRestaurant.id) setScheduledFor(null);
    setSelectedRestaurant(linkedRestaurant);
  }, [restaurantLink, linkedRestaurant, linkedRestaurantQuery.isLoading, linkedRestaurantQuery.isFetching, selectedRestaurant?.id]);
  const partnerInformationQuery = useQuery({
    queryKey: ["public-partner-information", API_URL],
    queryFn: ({ signal }) => loadPartnerInformation(API_URL, signal),
    refetchInterval: customerPollingInterval(30_000), refetchOnWindowFocus: true,
    refetchIntervalInBackground: false, retry: false,
  });
  const partnerInformation = partnerInformationQuery.isError ? [] : partnerInformationQuery.data || [];
  // Veredicto de cobertura de la API central para el punto exacto (el catálogo por sí solo no lo prueba).
  const coveragePoint = deliveryLocation || draftDeliveryLocation;
  const coverageQuery = useQuery({
    queryKey: ["delivery-coverage", coveragePoint?.latitude ?? null, coveragePoint?.longitude ?? null],
    queryFn: ({ signal }) => fetchDeliveryCoverage(API_URL, coveragePoint as { latitude: number; longitude: number }, signal),
    enabled: Boolean(coveragePoint),
    retry: 1,
    staleTime: 30_000,
  });
  const coverage = coverageState({ hasPoint: Boolean(coveragePoint), loading: coverageQuery.isLoading, error: coverageQuery.isError, covered: coverageQuery.data ? coverageQuery.data.covered : null });
  const currentInformation = visibleAnnouncements(publishedRestaurants || [], null, "", undefined, partnerInformation);
  const selectedAnnouncement = currentInformation.find(a => a.slug === selectedAnnouncementSlug);
  useEffect(() => {
    let active = true;
    // Legacy API rows lack municipality codes; lazy official data resolves
    // namesakes safely, without ever adding municipality-centre coordinates.
    void loadOfficialMunicipalities().then(items => { if (active) setOfficialMunicipalities(items); });
    return () => { active = false; };
  }, []);

  const announcements = localityContextError ? [] : visibleAnnouncements(publishedRestaurants || [], currentMunicipality, "", undefined, partnerInformation);
  const restaurants = useMemo(() => catalogError || localityContextError ? [] : publishedRestaurants ? municipalCustomerCatalogue(publishedRestaurants, catalogInput, currentMunicipality, officialMunicipalities) : undefined, [publishedRestaurants, catalogInput, catalogError, currentMunicipality, officialMunicipalities, localityContextError]);
  const orderedRestaurants = useMemo(() => {
    if (!restaurants) return restaurants;
    return [...restaurants].sort((a, b) => {
      const aPriority = catalogueFounderPriority(a);
      const bPriority = catalogueFounderPriority(b);
      if (aPriority !== bPriority) return aPriority - bPriority;
      const aCategory = (a.category || a.cuisine || "").toLocaleLowerCase("es-ES");
      const bCategory = (b.category || b.cuisine || "").toLocaleLowerCase("es-ES");
      return aCategory.localeCompare(bCategory, "es-ES") || a.name.localeCompare(b.name, "es-ES");
    });
  }, [restaurants]);
  const [categoryFilter, setCategoryFilter] = useState("");
  const visibleRestaurants = useMemo(() => {
    if (!orderedRestaurants) return orderedRestaurants;
    const homeCategoryKey = categoryFilter.startsWith("home:") ? categoryFilter.slice("home:".length) : categoryFilter;
    const isHomeCategory = HOME_FOOD_CATEGORIES.some(({ key }) => key === homeCategoryKey);
    if (isHomeCategory) return visibleCustomerCatalogue(orderedRestaurants).filter((restaurant) => matchesHomeFoodCategory(restaurant, homeCategoryKey));
    return visibleCustomerCatalogue(orderedRestaurants, "", categoryFilter);
  }, [orderedRestaurants, categoryFilter]);
  const checkoutMutation = trpc.order.checkout.useMutation({
    // Hook-level callbacks also run if per-call callbacks are detached on unmount.
    // Stop BEFORE the per-call success handler can open Stripe or tracking.
    onSuccess: checkoutJingle.stopPending,
    onError: checkoutJingle.stopPending,
    onSettled: checkoutJingle.stopPending,
  });
  const tipCheckoutMutation = trpc.order.tipCheckout.useMutation({
    onSuccess: ({ checkoutUrl }) => {
      if (!isTrustedStripeCheckoutUrl(checkoutUrl)) { toast.error("No se pudo abrir el pago seguro", { description: "La URL de Stripe no es válida. Consulta el pedido o soporte antes de repetir la propina." }); return; }
      window.location.assign(checkoutUrl);
    },
    onError: (error) => toast.error("No se pudo iniciar la propina", { description: customerPaymentErrorMessage(error) }),
  });
  const savedDeliveryAddress = trpc.customer.deliveryAddress.get.useQuery(undefined, { enabled: isAuthenticated, retry: false, refetchOnWindowFocus: false });
  const verifiedOrders = useVerifiedCustomerOrders(isAuthenticated);
  const accountOrders = verifiedOrders.orders;
  const canAccessPlusClub = verifiedOrders.hasOrder;
  const recentActiveOrders = useMemo(() => accountOrders.filter((order) => isRecentActiveCustomerOrder(order)), [accountOrders]);
  const reorderCandidates = useMemo(() => {
    const seen = new Set<string>(); const found: Restaurant[] = [];
    for (const order of [...accountOrders].sort((a, b) => Number(b.createdAt) - Number(a.createdAt))) {
      if (order.status !== "delivered" || seen.has(order.restaurant)) continue;
      seen.add(order.restaurant);
      const match = (publishedRestaurants || []).find((r) => r.name === order.restaurant && isRestaurantOrderable(r));
      if (match) found.push(match);
      if (found.length >= 3) break;
    }
    return found;
  }, [accountOrders, publishedRestaurants]);
  const saveDeliveryAddress = trpc.customer.deliveryAddress.save.useMutation({
    onSuccess: (saved) => {
      const fullAddress = pendingFullAddress.current || saved.address;
      pendingFullAddress.current = null;
      if (fullAddress) { setAddress(fullAddress); setAddressDraft(fullAddress); }
      setDeliveryMunicipality(pendingMunicipality.current);
      setDeliveryLocation(saved.deliveryLocation); setAddressOpen(false);
      void savedDeliveryAddress.refetch();
      toast.success("Dirección guardada", { description: "La usaremos en tus próximos envíos hasta que decidas cambiarla." });
    },
    onError: (error) => { pendingFullAddress.current = null; toast.error("No se pudo guardar la dirección", { description: error.message || "Inténtalo de nuevo." }); },
  });
  const trackingId = requestedOrderId ?? tracking?.id ?? "";
  useEffect(() => {
    setTrackingRealtimePatch(null);
    const applyPatch = (event: Event) => setTrackingRealtimePatch((current) => ({ ...current, ...((event as CustomEvent<Partial<CustomerTrackingView>>).detail || {}) }));
    window.addEventListener("piki:customer-tracking-patch", applyPatch);
    return () => window.removeEventListener("piki:customer-tracking-patch", applyPatch);
  }, [trackingId]);
  const trackingGuestToken = guestTokenForOrder(guestAccess, trackingId);
  const canReadTracking = Boolean(!loggingOut && trackingId && (isAuthenticated || trackingGuestToken));
  const trackingInput = useMemo(() => ({ id: trackingId, ...(trackingGuestToken ? { guestToken: trackingGuestToken } : {}) }), [trackingId, trackingGuestToken]);
  // Delivery state, rider GPS and credentials are critical while an order is
  // active, so they do not pause in a hidden tab; failures still back off.
  const orderTrackingQuery = trpc.order.get.useQuery(trackingInput, { enabled: canReadTracking, refetchInterval: customerPollingInterval(3_000, { pauseWhenHidden: false }), refetchIntervalInBackground: true, retry: false });
  // Si el pedido pendiente de comprobar ya no existe (NOT_FOUND en piki-api), liberamos
  // el bloqueo: una referencia inexistente no puede duplicar pedidos ni cobros.
  useEffect(() => {
    if (!pendingCheckoutOrderId || orderTrackingQuery.error?.data?.code !== "NOT_FOUND") return;
    if (trackingId !== pendingCheckoutOrderId) return;
    if (guestAccess?.id === pendingCheckoutOrderId) { clearGuestOrderAccess(); setGuestAccess(null); }
    setPendingCheckoutOrderId(null);
    setRequestedOrderId(current => current === pendingCheckoutOrderId ? null : current);
    toast("Pedido anterior no encontrado", { description: "No existe ningún pedido con esa referencia en tu acceso. Ya puedes volver a pedir." });
  }, [pendingCheckoutOrderId, orderTrackingQuery.error, trackingId, guestAccess]);
  const customerTracking = trpc.order.customerTracking.useQuery(trackingInput, { enabled: Boolean(tracking) && canReadTracking, refetchInterval: customerPollingInterval(5_000, { pauseWhenHidden: false }), refetchIntervalInBackground: true, retry: false });
  const liveTracking = !orderTrackingQuery.isError && canReadTracking && orderTrackingQuery.data?.id === trackingInput.id ? orderTrackingQuery.data : undefined;
  const trackingRealtimeEnabled = Boolean(tracking && liveTracking && canReadTracking && !customerTrackingEnded(liveTracking.status) && trackingRealtimeClosedId !== trackingId);
  useEffect(() => {
    if (!trackingRealtimeEnabled) return;
    const close = () => setTrackingRealtimeClosedId(trackingId);
    const stopTracking = watchCustomerOrderTracking({
      id: trackingId,
      refetch: () => Promise.all([orderTrackingQuery.refetch({ cancelRefetch: false }), customerTracking.refetch({ cancelRefetch: false })]),
      onEnd: close,
      onPatch: (patch) => window.dispatchEvent(new CustomEvent("piki:customer-tracking-patch", { detail: patch })),
    });
    // App owns the authenticated SSE. Guests only connect the verified own order.
    const scope = trackingSession.scope();
    const stopGuest = !isAuthenticated && trackingGuestToken ? connectCustomerRealtime(() => {}, {
      guestOrder: { publicCode: trackingId, guestToken: trackingGuestToken },
      isCurrent: () => trackingSession.sameRequest(scope),
      onDenied: close,
    }) : undefined;
    return () => { stopTracking(); stopGuest?.(); };
  }, [trackingId, trackingGuestToken, trackingRealtimeEnabled, isAuthenticated, trackingSession, orderTrackingQuery.refetch, customerTracking.refetch]);
  const riderTracking = canReadTracking && liveTracking && trackingRealtimeClosedId !== trackingId && !orderTrackingQuery.isError && !customerTracking.isError
    ? { ...latestRiderTracking<CustomerTrackingView>(liveTracking, orderTrackingQuery.dataUpdatedAt, customerTracking.data, customerTracking.dataUpdatedAt), ...trackingRealtimePatch }
    : null;
  const trackingTotalCents = tracking?.totalCents ?? liveTracking?.totalCents;
  const isCheckoutReturn = Boolean(checkoutReturnOrderId && (tracking?.id === checkoutReturnOrderId || requestedOrderId === checkoutReturnOrderId));
  // Missing canonical paymentState is unknown, not paid.
  const returnPaymentState = liveTracking?.id === checkoutReturnOrderId ? liveTracking.paymentState : undefined;
  const returnPaymentMessage = checkoutPaymentMessage(returnPaymentState);
  const visibleTrackingIdentity = tracking ? orderReference(tracking.id, liveTracking?.orderNumber ?? tracking.orderNumber ?? liveTracking?.shortOrderNumber ?? tracking.shortOrderNumber) : null;
  const visibleTrackingReference = visibleTrackingIdentity ? `#${visibleTrackingIdentity.pickupShortCode}` : null;
  const [selectedTipCents, setSelectedTipCents] = useState<number | null>(null);
  const [menuSearch, setMenuSearch] = useState("");
  const [activeMenuCategory, setActiveMenuCategory] = useState("");
  const menuSections = useMemo(() => {
    const sections = new Map<string, MenuItem[]>();
    const query = menuSearch.trim().toLocaleLowerCase("es-ES");
    for (const item of selectedRestaurant?.menu ?? []) {
      const label = item.category?.trim() || "Carta";
      if (activeMenuCategory && activeMenuCategory !== label) continue;
      if (query && !`${item.name} ${item.description} ${item.category || ""}`.toLocaleLowerCase("es-ES").includes(query)) continue;
      const current = sections.get(label) ?? [];
      current.push(item);
      sections.set(label, current);
    }
    return Array.from(sections.entries()).map(([label, items]) => ({ label, items }));
  }, [selectedRestaurant?.menu, menuSearch, activeMenuCategory]);
  const featuredMenuItems = useMemo(() => {
    const items = selectedRestaurant?.menu ?? [];
    const normalizedRestaurant = `${selectedRestaurant?.name ?? ""} ${selectedRestaurant?.locality ?? ""}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es-ES");
    const kazoku = normalizedRestaurant.includes("kazoku");
    const family = (item: MenuItem) => {
      if (!kazoku) return 0;
      const text = `${item.name} ${item.description} ${item.category || ""}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es-ES");
      if (/bola(?:s)? de arroz|arroz.*queso|queso.*frit/.test(text)) return 3;
      if (/hosomaki|mini rollo/.test(text)) return 2;
      if (/tempura|tempurizado/.test(text)) return 1;
      return 0;
    };
    const orderable = items.filter(item => isMenuItemOrderable(item));
    const ranked = [...orderable].sort((a, b) => family(b) - family(a) || Number(Boolean(b.popular)) - Number(Boolean(a.popular)));
    const selected = kazoku ? [
      ...ranked.filter(item => family(item) === 3).slice(0, 2),
      ...ranked.filter(item => family(item) === 2).slice(0, 3),
      ...ranked.filter(item => family(item) === 1).slice(0, 3),
    ] : [];
    if (selected.length) return selected;
    const popular = orderable.filter(item => item.popular).slice(0, 8);
    return popular.length ? popular : orderable.slice(0, 6);
  }, [selectedRestaurant?.menu]);
  useEffect(() => { if (!selectedRestaurant) { setMenuSearch(""); setActiveMenuCategory(""); } }, [selectedRestaurant]);
  useEffect(() => {
    if (!restaurants) return;

    // Direct cards have their own canonical query. Absence from the default
    // municipality filter is NOT evidence that the public restaurant vanished.
    if (selectedRestaurant) {
      const direct = linkedModalRestaurantId.current === selectedRestaurant.id;
      const refreshed = direct ? linkedRestaurant : restaurants.find((restaurant) => restaurant.id === selectedRestaurant.id);
      if (direct && linkedRestaurantQuery.isFetching && !linkedRestaurantQuery.isError) return;
      if (!refreshed) {
        setSelectedRestaurant(null);
        setRestaurantInfoOpen(false);
      } else if (refreshed !== selectedRestaurant) {
        setSelectedRestaurant(refreshed);
      }
    }
    setCustomizing((current) => {
      if (!current) return current;
      const restaurant = menuCatalogue?.find((candidate) => candidate.id === current.restaurant.id);
      const item = restaurant?.menu.find((candidate) => candidate.id === current.item.id);
      return restaurant && isMenuItemOrderable(item) && isRestaurantOrderable(restaurant)
        ? { restaurant, item }
        : null;
    });
  }, [restaurants, selectedRestaurant, catalogInput, linkedRestaurant, linkedRestaurantQuery.isFetching, linkedRestaurantQuery.isError, menuCatalogue]);
  useEffect(() => {
    if (menuCatalogue) setBasket(current => reconcileBasket(current, menuCatalogue, hasValidScheduledSlot(current.restaurant)));
  }, [menuCatalogue, scheduledFor]);
  // La cesta sobrevive a recargas y al segundo plano: se restaura con el catálogo actual y solo se vacía si el cliente la vacía.
  const basketHydrated = useRef(false);
  const skipBasketWrite = useRef(false);
  useEffect(() => {
    if (basketHydrated.current || !publishedRestaurants) return;
    if (basket.lines.length) { basketHydrated.current = true; return; }
    const stored = readStoredBasket();
    if (!stored) { basketHydrated.current = true; return; }
    const restored = restoreStoredBasket(stored, menuCatalogue || publishedRestaurants);
    if (restored.status === "waiting") return;
    basketHydrated.current = true;
    if (restored.status === "restored") { skipBasketWrite.current = true; setBasket(restored.basket); }
    else writeStoredBasket(emptyBasket);
  }, [publishedRestaurants, menuCatalogue, basket.lines.length]);
  useEffect(() => {
    if (skipBasketWrite.current) { skipBasketWrite.current = false; return; }
    if (basketHydrated.current) writeStoredBasket(basket);
  }, [basket]);
  useEffect(() => {
    if (!isAuthenticated) return;
    const saved = savedDeliveryAddress.data;
    if (!saved?.saved || !saved.address || !saved.deliveryLocation) return;
    setAddress(saved.address); setDeliveryLocation(saved.deliveryLocation);
    // The saved-address contract carries a point/label, not municipality fields.
    // Approximate municipality of the saved point, never exact address verification.
    const controller = new AbortController();
    setDeliveryMunicipality(null);
    void fetch(`${API_URL}/api/v1/locations/reverse?latitude=${saved.deliveryLocation.latitude}&longitude=${saved.deliveryLocation.longitude}`, { signal: controller.signal }).then(response => response.ok ? response.json() : null).then(payload => {
      if (!controller.signal.aborted && payload) setDeliveryMunicipality(structuredMunicipality(payload));
    }).catch(() => undefined);
    return () => controller.abort();
  }, [savedDeliveryAddress.data, isAuthenticated]);
  // Sin cuenta, recordamos la última dirección validada en este dispositivo para que el
  // siguiente pedido no obligue a volver a escribirla (solo si aún no hay ninguna cargada).
  useEffect(() => {
    if (authLoading || isAuthenticated || address) return;
    const remembered = readLastDeliveryAddress();
    if (!remembered) return;
    setAddress(remembered.address); setDeliveryLocation(remembered.point);
    if (remembered.municipality) setDeliveryMunicipality(remembered.municipality);
  }, [authLoading, isAuthenticated, address]);
  useEffect(() => {
    if (!addressOpen) return;
    let active = true;
    void loadOfficialMunicipalities().then(items => { if (active) setOfficialMunicipalities(items); }).catch(() => {
      if (active) toast.error("No se pudo verificar el municipio", { description: "Vuelve a intentarlo antes de guardar la dirección." });
    });
    return () => { active = false; };
  }, [addressOpen]);

  const invalidateAddressLookup = (keepPoint = false) => {
    addressLookupVersion.current += 1;
    setDraftConfirmation(null);
    setDraftMunicipality(null);
    setMapCandidate(null);
    if (!keepPoint) setDraftDeliveryLocation(null);
    setMapSearchLocked(false);
    setLocationSuggestions([]);
    setAddressResolving(false);
    setDeviceLocationBusy(false);
    setGpsAccuracy(null);
  };
  const openAddressDialog = () => {
    invalidateAddressLookup();
    const googleMode = true;
    setGoogleAddressMode(googleMode);
    setGoogleSeedAddress("");
    const savedInstructions = splitDeliveryInstructions(address);
    const details = splitSavedDeliveryAddress(savedInstructions.address);
    setAddressDraft(details.street);
    setDraftDeliveryLocation(deliveryLocation && isValidDeliveryPoint(deliveryLocation) ? deliveryLocation : null);
    setAddressPortal(details.portal); setAddressFloor(details.floor); setAddressDoor(details.door);
    setAddressWithoutNumber(false); setAddressInstructionsDraft(savedInstructions.instructions); setAmbiguousAddressInstructions(savedInstructions.ambiguous);
    setAddressPostalCode(details.postalCode); setAddressLocality(details.locality || deliveryMunicipality?.name || ""); setAddressOpen(true);
    // Recheck the saved point without pretending that it was moved.
    if (!googleMode && deliveryLocation && isValidDeliveryPoint(deliveryLocation)) void adjustAddressPin(deliveryLocation);
  };
  const closeAddressDialog = () => { invalidateAddressLookup(); setGoogleSeedAddress(""); setAddressOpen(false); };
  const chooseAddressCandidate = (candidate: AddressCandidate) => {
    invalidateAddressLookup();
    setDraftDeliveryLocation(candidate.point);
    setMapCandidate(candidate);
    setMapSearchLocked(true);
  };
  const selectExpansionResolution = (result: ExpansionResolution | null) => {
    setExpansionSelection(result);
    if (!result) return;
    setLocalityContextError(""); setCategoryFilter("");
    if (result.coverage === "not_covered") return;
    setBrowseMunicipality(expansionMunicipality(result));
    const candidate = expansionAddressCandidate(result);
    if (candidate) {
      // Dirección precisa: abrir el buscador de Google ya probado en el pago,
      // sembrado con calle/CP/localidad. Nunca guardar sin confirmar pin.
      const seed = addressWithGeography(splitSavedDeliveryAddress(result.label).street, result.postalCode, result.city);
      setGoogleSeedAddress(seed);
      setGoogleAddressMode(true);
      setAddressOpen(true);
    }
  };
  const applyReverseCandidate = (candidate: AddressCandidate) => {
    setDraftDeliveryLocation(candidate.point);
    setMapCandidate(candidate);
    // Reverse results describe a nearby object. Keep any customer-entered values;
    // only fill missing fields and require an explicit comparison/confirmation.
    setAddressLocality(current => current.trim() || candidate.municipality.name);
    setAddressPostalCode(current => current.trim() || candidate.postalCode);
  };
  const adjustAddressPin = async (point: { latitude: number; longitude: number }) => {
    invalidateAddressLookup();
    const version = addressLookupVersion.current;
    if (isValidDeliveryPoint(point)) setDraftDeliveryLocation(point);
    setMapSearchLocked(true); setAddressResolving(true);
    try {
      if (!isValidDeliveryPoint(point)) throw new Error("Punto inválido");
      const [response, items] = await Promise.all([
        fetch(`${API_URL}/api/v1/locations/reverse?latitude=${encodeURIComponent(point.latitude)}&longitude=${encodeURIComponent(point.longitude)}`, { headers: { Accept: "application/json" } }),
        loadOfficialMunicipalities(),
      ]);
      if (!response.ok) throw new Error("REVERSE_LOOKUP_FAILED");
      const candidate = confirmReverseAddress(point, await response.json() as LocationSuggestion, items);
      if (!candidate) throw new Error("Geografía incompleta o ambigua");
      if (version !== addressLookupVersion.current) return;
      applyReverseCandidate(candidate);
    } catch {
      if (version !== addressLookupVersion.current) return;
      toast.error("No se pudo obtener municipio y CP aproximados", { description: "Vuelve a ajustar el punto o selecciona una sugerencia." });
    } finally { if (version === addressLookupVersion.current) setAddressResolving(false); }
  };
  const confirmCurrentMapPoint = () => {
    const confirmation = confirmMapPoint(mapCandidate, draftDeliveryLocation, addressDraft, addressLocality, addressPostalCode, officialMunicipalities, addressPortal);
    if (!confirmation) {
      toast.error("Revisa la dirección y el mapa", { description: "Indica dirección, localidad y CP de cinco cifras; selecciona una sugerencia o coloca el pin de nuevo." });
      return;
    }
    setDraftMunicipality(confirmation.municipality);
    setDraftConfirmation(confirmation);
    setMapSearchLocked(true);
    setLocationSuggestions([]);
  };
  const saveSelectedAddress = async () => {
    const locality = addressLocality.trim();
    const inferredPostalCode = addressPostalCode.trim();
    if (!isValidAddressLocality(locality) || !isValidSpanishPostalCode(inferredPostalCode)) { toast.error("Indica localidad y código postal", { description: "Escribe una sola localidad sin comas y un CP español de cinco cifras." }); return; }
    const street = addressDraft.trim();
    const portal = addressPortal.trim();
    const hasStreetOrPortalNumber = addressHasStreetNumber(street) || /^\d{1,4}[a-z]?$/i.test(portal);
    if (!hasStreetOrPortalNumber && !addressWithoutNumber) { toast.error("Falta el número de la calle", { description: "Añádelo en la calle o en el campo Portal; confirma expresamente si la vía no tiene número." }); return; }
    if (!addressHasStreetNumber(street) && addressWithoutNumber && !isSpecificUnnumberedStreet(street)) { toast.error("Indica la vía sin número", { description: "Escribe el tipo y nombre de la vía, por ejemplo ‘Carrer de la Reina s/n’, y confirma el punto." }); return; }
    if (hasEmbeddedPostalCode(splitSavedDeliveryAddress(street).street)) { toast.error("Revisa el CP anterior en la dirección", { description: "Hay un CP adicional en el campo de calle. Revísalo y elimínalo de ahí antes de guardar." }); return; }
    const query = addressWithGeography(street, inferredPostalCode, locality);
    if (query.length < 5) { toast.error("Escribe una dirección más completa"); return; }
    let verifiedLocation = draftDeliveryLocation;
    const verifiedAddress = query;
    const verifiedMunicipality = draftMunicipality;
    if (addressResolving || deviceLocationBusy || !addressConfirmationMatches(draftConfirmation, verifiedLocation, addressDraft, locality, inferredPostalCode, addressPortal) || !verifiedLocation || verifiedMunicipality?.code !== draftConfirmation?.municipality.code) {
      toast.error("Confirma la ubicación antes de guardar", { description: "Comprueba el punto en el mapa y confirma que es el lugar de entrega." });
      return;
    }
    const floor = addressFloor.trim();
    const door = addressDoor.trim();
    if (ambiguousAddressInstructions || /instrucciones\s*:/i.test(street)) { toast.error("Revisa las instrucciones antiguas", { description: "No podemos separarlas con seguridad. Corrige la dirección antes de guardarla." }); return; }
    const completeAddress = composeDeliveryInstructions(composeDeliveryAddress(verifiedAddress, portal, floor, door), addressInstructionsDraft);
    if (!completeAddress) { toast.error("Revisa las instrucciones", { description: "Usa hasta 100 caracteres, sin comas ni saltos de línea." }); return; }
    if (completeAddress.length > 280) { toast.error("La dirección es demasiado larga", { description: "Reduce el texto de la dirección a 280 caracteres como máximo." }); return; }
    if (!isAuthenticated) {
      setAddress(completeAddress); setDeliveryLocation(verifiedLocation); setDeliveryMunicipality(verifiedMunicipality);
      closeAddressDialog();
      toast("Dirección seleccionada", { description: "La usaremos para este pedido, sin crear una cuenta." });
      return;
    }
    pendingMunicipality.current = verifiedMunicipality;
    saveDeliveryAddress.mutate({
      address: completeAddress,
      deliveryLocation: verifiedLocation,
      deliveryCoordinateSource: "google_geocoding",
    });
  };

  useEffect(() => {
    const query = addressSearchQuery(addressDraft, addressPortal);
    if (googleAddressMode || draftConfirmation || mapSearchLocked || addressResolving || deviceLocationBusy || !canSearchDeliveryAddress(addressOpen, query, addressLocality, addressPostalCode)) { setLocationSuggestions([]); return; }
    const version = addressLookupVersion.current;
    const controller = new AbortController(); const timer = window.setTimeout(async () => {
      setLocationsLoading(true);
      try {
        const params = new URLSearchParams({ q: query, locality: addressLocality.trim(), postalCode: addressPostalCode.trim() });
        const response = await fetch(`${API_URL}/api/v1/locations/search?${params}`, { signal: controller.signal });
        if (!response.ok) throw new Error("No se pudieron cargar las sugerencias de dirección.");
        const payload = await response.json() as { results?: LocationSuggestion[] };
        if (!controller.signal.aborted && version === addressLookupVersion.current) {
          suggestionsVersion.current = version;
          setLocationSuggestions(Array.isArray(payload.results) ? payload.results.filter(result => result && typeof result === "object" && typeof result.label === "string") : []);
        }
      } catch (error) {
        if (!isAbortError(error) && !controller.signal.aborted && version === addressLookupVersion.current) setLocationSuggestions([]);
      } finally {
        if (!controller.signal.aborted && version === addressLookupVersion.current) setLocationsLoading(false);
      }
    }, 300);
    return () => { window.clearTimeout(timer); controller.abort(); setLocationsLoading(false); };
  }, [addressDraft, addressPortal, addressLocality, addressPostalCode, addressOpen, googleAddressMode, draftConfirmation, mapSearchLocked, addressResolving, deviceLocationBusy]);

  const useDeviceLocation = async () => {
    if (!navigator.geolocation) { toast.error("Este dispositivo no permite usar tu GPS."); return; }
    invalidateAddressLookup();
    const version = addressLookupVersion.current;
    setMapSearchLocked(true); setDeviceLocationBusy(true); setGpsAccuracy(null);
    try {
      const position = await getFreshPrecisePosition();
      if (version !== addressLookupVersion.current) return;
      const point = { latitude: position.coords.latitude, longitude: position.coords.longitude };
      const accuracy = Number(position.coords.accuracy);
      const [response, items] = await Promise.all([
        fetch(`${API_URL}/api/v1/locations/reverse?latitude=${encodeURIComponent(point.latitude)}&longitude=${encodeURIComponent(point.longitude)}`, { headers: { Accept: "application/json" } }),
        loadOfficialMunicipalities(),
      ]);
      if (!response.ok) throw new Error("No se pudo convertir la ubicación en dirección.");
      const reverseResult = await response.json() as LocationSuggestion;
      const candidate = confirmReverseAddress(point, reverseResult, items);
      if (!candidate) throw new Error("No se pudo obtener municipio y código postal aproximados para el GPS.");
      if (version !== addressLookupVersion.current) return;
      const reverseRoad = typeof reverseResult.address?.road === "string" ? reverseResult.address.road.trim()
        : typeof reverseResult.address?.street === "string" ? reverseResult.address.street.trim()
          : ["street", "road"].includes(reverseResult.type || "") && typeof reverseResult.address?.name === "string" ? reverseResult.address.name.trim() : "";
      applyReverseCandidate(candidate); setGpsAccuracy(accuracy);
      setAddressDraft(current => current.trim() || reverseRoad.replace(/\s+\d{1,4}[a-z]?$/i, "").trim() || candidate.municipality.name);
      toast.success("Ubicación GPS detectada", { description: `Precisión aproximada: ${Math.round(accuracy)} m. Comprueba el punto y confirma en el mapa.` });
    } catch (error: unknown) {
      if (version !== addressLookupVersion.current) return;
      toast.error("No se pudo verificar tu ubicación", { description: geolocationErrorMessage(error) });
    } finally { if (version === addressLookupVersion.current) setDeviceLocationBusy(false); }
  };

  const detectLocationForBrowsing = async () => {
    if (!navigator.geolocation) { toast.error("Este dispositivo no permite usar tu GPS."); return; }
    setDeviceLocationBusy(true);
    try {
      const position = await getFreshPrecisePosition();
      const { latitude, longitude } = position.coords;
      const response = await fetch(`${API_URL}/api/v1/locations/reverse?latitude=${encodeURIComponent(latitude)}&longitude=${encodeURIComponent(longitude)}`, { headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error("No se pudo identificar la localidad para explorar.");
      const place = structuredMunicipality(await response.json());
      const resolved = place ? resolveMunicipality(officialMunicipalities, place.code || place.name, place.province) || place : null;
      if (resolved) {
        setBrowseMunicipality(resolved);
        setLocalityContextError("");
        toast.success(`Explorando comercios de ${resolved.name}`, { description: "Usamos el GPS solo para mostrarte restaurantes cercanos; no guarda ni confirma una dirección de entrega." });
      } else {
        toast("Ubicación detectada", { description: "No hemos podido situarte en una zona de reparto. Puedes seguir viendo restaurantes; escribe tu calle para comprobar si llegamos." });
      }
    } catch (error) {
      toast.error("No se pudo detectar tu ubicación", { description: geolocationErrorMessage(error) });
    } finally {
      setDeviceLocationBusy(false);
    }
  };

  // GPS is optional and requested only from a customer gesture. Browsing never
  // requires permission; the address flow still verifies the selected point.

  const cartCount = cart.reduce((sum, line) => sum + line.quantity, 0);
  const subtotalCents = basketSubtotalCents(basket);
  const reconciled = menuCatalogue ? reconcileBasket(basket, menuCatalogue, hasValidScheduledSlot(basket.restaurant)) : null;
  const paymentRestaurant = reconciled?.restaurant ?? cartRestaurant;
  const cashPaymentsEnabled = globalCashPaymentsEnabled || paymentRestaurant?.cashPaymentsEnabled === true;
  const cashWithoutCardAvailable = customerCashWithoutCardAvailable(paymentRestaurant, cashPaymentsEnabled);
  const allowedPaymentMethods = customerAllowedPaymentMethods(paymentRestaurant);
  const requiresScheduledSlot = Boolean(paymentRestaurant && !isRestaurantOrderable(paymentRestaurant));
  const hasCheckoutScheduledSlot = !requiresScheduledSlot || hasValidScheduledSlot(paymentRestaurant);
  const guestPaymentAllowed = isAuthenticated || paymentMethod === "stripe" || paymentMethod === "bizum" || (paymentMethod === "cash" && cashWithoutCardAvailable);
  const effectivePaymentMethod = !guestPaymentAllowed || (paymentMethod === "cash" && !cashWithoutCardAvailable) ? null : selectCustomerPaymentMethod(
    paymentRestaurant,
    paymentMethod,
    cashPaymentsEnabled,
  );
  // Derive synchronously: do not send a card quote while the selection effect settles.
  const baseQuoteInput = useMemo(() => basketQuoteInput(basket, deliveryLocation, effectivePaymentMethod), [basket, deliveryLocation, effectivePaymentMethod]);
  const quoteInput = useMemo(() => withReferralPromoCode(hasValidScheduledSlot(paymentRestaurant) ? { ...baseQuoteInput, scheduledFor: scheduledFor! } : baseQuoteInput, promoCode, isAuthenticated), [baseQuoteInput, paymentRestaurant, scheduledFor, promoCode, isAuthenticated]);
  const basketValid = Boolean(effectivePaymentMethod && cartRestaurant && cartRestaurant.availabilityStatus === "available" && cart.length && !catalogError && reconciled && !reconciled.invalidReason && basketSubtotalCents(reconciled) === subtotalCents && (isRestaurantOrderable(cartRestaurant) || hasValidScheduledSlot(cartRestaurant)));
  const quoteQuery = useCustomerOrderQuote(quoteInput, basketValid);
  useEffect(() => { if (basketValid && catalogUpdatedAt > quoteQuery.dataUpdatedAt) void quoteQuery.refetch(); }, [catalogUpdatedAt, basketValid]);
  const quoteReady = quoteReadyForCheckout({ quote: quoteQuery.data, subtotalCents, hasDeliveryLocation: Boolean(deliveryLocation), basketValid, fetching: quoteQuery.isFetching, error: quoteQuery.isError, dataUpdatedAt: quoteQuery.dataUpdatedAt, catalogUpdatedAt, now: Date.now() });
  const total = quoteReady ? quoteQuery.data!.totalCents! / 100 : subtotalCents / 100;
  const checkoutNeedsAddress = !deliveryLocation || !address || coverage !== "covered";
  const paymentMethodsQuery = trpc.order.paymentMethods.useQuery({ restaurantId: paymentRestaurant?.id ?? "", paymentMethod, ...(typeof quoteQuery.data?.totalCents === "number" ? { totalCents: quoteQuery.data.totalCents } : {}) }, { enabled: Boolean(paymentRestaurant && cart.length && hasCheckoutScheduledSlot), staleTime: 0, retry: false, refetchOnWindowFocus: true });
  const paymentPolicy = paymentMethodsQuery.isError ? null : paymentMethodsQuery.data;
  const cashUnavailableCopy = cashUnavailableMessage(paymentPolicy?.cash.maxOrderCents);
  const paymentMethodReady = hasCheckoutScheduledSlot && effectivePaymentAvailability(paymentPolicy, paymentMethod) && !paymentMethodsQuery.isFetching;
  const paymentUnavailableMessage = paymentMethodsQuery.isFetching ? "Comprobando métodos de pago…" : paymentAvailabilityMessage(paymentPolicy?.methods.find(item => item.method === paymentMethod)?.reason, paymentPolicy);

  const quoteMessage = basket.invalidReason || (!effectivePaymentMethod ? paymentMethod === "cash" ? "El efectivo seleccionado ya no está disponible. Elige explícitamente otro método publicado para continuar; conservamos tu cesta." : "Este comercio no tiene un método de pago disponible en este pedido. Actualiza la carta o contacta con PIKI; conservamos tu cesta." : !basketValid ? "No podemos confirmar la disponibilidad de la cesta." : !deliveryLocation ? "Selecciona una dirección verificada para cotizar el reparto." : quoteQuery.isError ? quoteQuery.error.message : quoteQuery.isFetching ? "Actualizando el importe…" : quoteQuery.data && !quoteQuery.data.needsAddress && !quoteQuery.data.minimumOrderMet ? quoteQuery.data.minimumOrderMessage || "El importe de productos no alcanza el mínimo del comercio." : "El importe ha cambiado o ha caducado. Actualízalo antes de pagar.");
  const checkoutQuoteContextRef = useRef({ quoteInput, basketValid, subtotalCents, hasDeliveryLocation: Boolean(deliveryLocation), catalogUpdatedAt });
  checkoutQuoteContextRef.current = { quoteInput, basketValid, subtotalCents, hasDeliveryLocation: Boolean(deliveryLocation), catalogUpdatedAt };

  useEffect(() => {
    if (paymentMethod === "cash") return;
    if (effectivePaymentMethod && effectivePaymentMethod !== paymentMethod) setPaymentMethod(effectivePaymentMethod);
  }, [effectivePaymentMethod, paymentMethod, cashPaymentsEnabled]);

  const closeTracking = () => {
    setChatOpen(false);
    setTrackingDismissedOrderId(tracking?.id ?? null);
    setRequestedOrderId(null);
    setCheckoutReturnOrderId(null);
    setTracking(null);
  };

  useEffect(() => {
    const openOrder = (event: Event) => {
      const detail = (event as CustomEvent<{ id?: string }>).detail;
      if (!hasPersistedCustomerOrderId(detail?.id)) return;
      setTrackingDismissedOrderId(null);
      setTracking(null); setChatOpen(false);
      setRequestedOrderId(detail.id);
    };
    window.addEventListener("piki:open-order", openOrder);
    return () => window.removeEventListener("piki:open-order", openOrder);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const pathOrderMatch = window.location.pathname.match(/^\/pedido\/([^/]+)\/?$/);
    const pathOrderId = pathOrderMatch ? decodeURIComponent(pathOrderMatch[1]) : null;
    const orderId = params.get("order_id") || pathOrderId;
    const urlToken = params.get("token");
    const storedGuest = readGuestOrderAccess();
    if (hasPersistedCustomerOrderId(orderId) && validGuestToken(urlToken)) {
      const saved = saveGuestOrderAccess({ version: 1, id: orderId, guestToken: urlToken, savedAt: Date.now(), basketKey: null });
      if (saved) setGuestAccess(readGuestOrderAccess());
    }
    if (storedGuest) {
      setGuestAccess(storedGuest);
      if (!orderId && !params.get("checkout")) setRequestedOrderId(storedGuest.id);
    }
    if (hasPersistedCustomerOrderId(orderId) && !params.get("checkout")) {
      setRequestedOrderId(orderId);
      window.history.replaceState({}, "", `/?order_id=${encodeURIComponent(orderId)}`);
      toast("Comprobando la referencia del pedido", { description: "La referencia no confirma el pedido ni el pago. Lo comprobaremos con tu acceso guardado o con la cuenta que lo realizó." });
    }
    if (params.get("checkout") === "success" && hasPersistedCustomerOrderId(orderId)) {
      setRequestedOrderId(orderId);
      setCheckoutReturnOrderId(orderId);
      window.history.replaceState({}, "", window.location.pathname);
      const message = checkoutPaymentMessage(undefined);
      // Mensaje neutral: el pedido puede pagarse en efectivo; el estado real se muestra al llegar el seguimiento.
      toast("Pedido registrado · comprobando el pago", { description: message.description });
    }
    if (params.get("checkout") === "cancelled") {
      if (hasPersistedCustomerOrderId(orderId)) { setRequestedOrderId(orderId); setCheckoutReturnOrderId(orderId); }
      else if (storedGuest) setRequestedOrderId(storedGuest.id);
      window.history.replaceState({}, "", window.location.pathname);
      toast("Has salido del pago", { description: "Este retorno no comprueba el estado del pago. Consulta Mis pedidos antes de repetir la compra." });
    }
  }, []);

  const previousDeliveryStatus = useRef<string | null>(null);
  const trackingAccount = useRef(user?.id);
  useEffect(() => {
    if (trackingAccount.current !== user?.id) {
      setTracking(null); setChatOpen(false); setTrackingDismissedOrderId(null);
      previousDeliveryStatus.current = null;
      trackingAccount.current = user?.id;
    }
  }, [user?.id]);
  useEffect(() => {
    if (!requestedOrderId || !canReadTracking || !liveTracking || liveTracking.id !== requestedOrderId) return;
    const payment = customerOrderPayment(liveTracking);
    setTracking({ id: liveTracking.id, orderNumber: liveTracking.orderNumber, pickupShortCode: liveTracking.pickupShortCode, shortOrderNumber: liveTracking.shortOrderNumber, restaurant: liveTracking.restaurant || "Pedido PIKI", eta: "por confirmar", stage: customerOrderTrackingStage(liveTracking.operationalStatus || liveTracking.status, { id: liveTracking.id, ...payment }, liveTracking.assignmentState), ...payment, totalCents: liveTracking.totalCents });
    setRequestedOrderId(null);
  }, [requestedOrderId, canReadTracking, liveTracking]);
  useEffect(() => {
    if (!isAuthenticated || tracking || requestedOrderId) return;
    const active = recentActiveOrders.find((order) => order.active);
    if (!active) return;
    if (trackingDismissedOrderId === active.id) return;
    const payment = customerOrderPayment(active);
    setTracking({ id: active.id, orderNumber: active.orderNumber, pickupShortCode: active.pickupShortCode, shortOrderNumber: active.shortOrderNumber, restaurant: active.restaurant || "Pedido PIKI", eta: "por confirmar", stage: customerOrderTrackingStage(active.status, { id: active.id, ...payment }), ...payment, totalCents: Math.round((active.total || 0) * 100) });
  }, [recentActiveOrders, isAuthenticated, tracking, trackingDismissedOrderId, requestedOrderId]);
  useEffect(() => {
    if (!liveTracking?.status || liveTracking.id !== tracking?.id) return;
    const status = liveTracking.status;
    const payment = customerOrderPayment(liveTracking);
    const serverStage = customerOrderTrackingStage(liveTracking.operationalStatus || status, { id: liveTracking.id, ...payment }, liveTracking.assignmentState);
    // El API pasa de ready_for_pickup a on_the_way directamente, asi que sin
    // "on_the_way" aqui el cliente nunca recibia el aviso de que el rider ya
    // lleva su pedido en ruta.
    const becameAvailable = customerChatAvailable(status) && !customerChatAvailable(previousDeliveryStatus.current || "");
    if (becameAvailable && (isAuthenticated || Boolean(trackingGuestToken))) setChatOpen(true);
    if (!customerChatAvailable(status) || customerChatFinished(status)) setChatOpen(false);
    previousDeliveryStatus.current = status;
    setTracking((current) => {
      if (!current) return current;
      // Payment regression/missing evidence must revoke optimistic confirmation.
      const rank: Record<TrackingStage, number> = { unverified: -1, confirmed: 0, preparing: 1, ready: 2, assigned: 3, picked_up: 4, onway: 5, delivered: 6, cancelled: 6 };
      const terminal = serverStage === "delivered" || serverStage === "cancelled";
      const stage = serverStage === "unverified" ? serverStage : terminal ? serverStage : rank[serverStage] < rank[current.stage] ? current.stage : serverStage;
      return { ...current, paymentMethod: payment.paymentMethod, paymentState: payment.paymentState, cashWithoutCardApproved: payment.cashWithoutCardApproved, orderNumber: liveTracking.orderNumber ?? current.orderNumber, pickupShortCode: liveTracking.pickupShortCode ?? current.pickupShortCode, shortOrderNumber: liveTracking.shortOrderNumber ?? current.shortOrderNumber, restaurant: liveTracking.restaurant, stage };
    });
  }, [isAuthenticated, liveTracking, tracking?.id]);
  const trackingLookupFailed = orderTrackingQuery.isError || (orderTrackingQuery.isSuccess && !liveTracking);
  const trackingPayment = trackingLookupFailed || !canReadTracking ? undefined : liveTracking ? { id: liveTracking.id, ...customerOrderPayment(liveTracking) } : tracking;
  const trackingFulfillmentVerified = customerOrderCanTrackFulfillment(trackingPayment);
  const trackingPaymentMessage = customerOrderTrackingMessage(trackingPayment);
  const cashWithoutCardApproved = hasApprovedCashWithoutCard(trackingPayment);
  const currentOperationalStatus = liveTracking?.operationalStatus || liveTracking?.status || "";
  const riderAssigned = trackingFulfillmentVerified && (liveTracking?.assignmentState === "assigned" || currentOperationalStatus === "assigned");
  const readyForPickup = trackingFulfillmentVerified && !riderAssigned && ["ready", "ready_for_pickup"].includes(currentOperationalStatus);
  const isCashTracking = trackingPayment?.paymentMethod === "cash";
  const cashOrderCancelled = isCashTracking && ["cancelled", "canceled", "failed"].includes(currentOperationalStatus) && !hasVerifiedPayment(trackingPayment?.paymentState);
  const cashNeedsGuaranteeVerification = isCashTracking && !cashWithoutCardApproved && !hasVerifiedPayment(trackingPayment?.paymentState);
  useEffect(() => {
    if (!liveTracking || orderTrackingQuery.isError || !canReadTracking || !isTerminalCustomerCheckout(liveTracking)) return;
    const completedAttempt = customerCheckoutAttemptForOrder(customerCheckoutAttemptScope(isAuthenticated ? String(user!.id) : null), liveTracking.id);
    if (completedAttempt && completeCustomerCheckoutAttempt(completedAttempt, { verified: true, order: { ...liveTracking, ...customerOrderPayment(liveTracking) }, guestAccessSaved: guestAccess?.id === liveTracking.id, guestAccess }).status !== "completed") return;
    const submitted = submittedBasket.current || guestAccess;
    setPendingCheckoutOrderId(current => current === liveTracking.id ? null : current);
    // El acceso invitado solo se retira cuando el cobro online quedó pagado. Un pedido en
    // efectivo (o cancelado) sigue visible con su enlace hasta que caduca (24 h).
    if (guestAccess?.id === liveTracking.id && liveTracking.paymentState === "paid") {
      clearGuestOrderAccess();
      setGuestAccess(null);
    }
    if (!basketHydrated.current) return;
    if (!canClearSubmittedBasket(liveTracking, submitted, basket)) return;
    setBasket(emptyBasket); setDeliveryNote(""); submittedBasket.current = null;
  }, [liveTracking, orderTrackingQuery.isError, canReadTracking, basket, guestAccess]);
  const trackingRiderName = riderTracking?.riderName?.trim() || null;
  const trackingHeadline = trackingLookupFailed ? "Pedido no verificado" : !trackingFulfillmentVerified ? trackingPaymentMessage.title : tracking?.stage === "cancelled" ? "Pedido cancelado" : tracking?.stage === "delivered" ? "Pedido entregado" : tracking?.stage === "onway" ? (trackingRiderName ? `Tu rider ${trackingRiderName} está en camino` : "Va de camino") : tracking?.stage === "picked_up" ? "Pedido recogido" : tracking?.stage === "assigned" ? "Tu Rider ya está asignado" : readyForPickup ? "¡Pedido listo!" : tracking?.stage === "confirmed" ? "Pedido registrado" : tracking?.stage === "preparing" ? "Ya están cocinando" : "Comprobando pedido";

  const addItem = (
    restaurant: Restaurant,
    item: MenuItem,
    selections: ModifierSelection[],
    quantity = 1,
    silent = false,
    notes?: string,
    confirmedBasketKey?: string | null
  ) => {
    const replacingBasket = Boolean(cartRestaurant && cart.length && cartRestaurant.id !== restaurant.id);
    if (replacingBasket && (checkoutRecoveryPending || checkoutMutation.isPending || pendingCheckoutOrderId || !checkoutScope || hasPendingCustomerCheckoutAttempt(checkoutScope))) {
      setPendingBasketChange(null);
      toast.error("Revisa tu pedido anterior antes de cambiar la cesta", { description: "Hay una solicitud pendiente o no podemos comprobarla. Conservamos tu cesta y su acceso; consulta el seguimiento o llama a PIKI antes de empezar otra." });
      return;
    }
    if (confirmedBasketKey !== undefined && confirmedBasketKey !== basketConfirmationKey(basket)) {
      setPendingBasketChange(null);
      toast.error("La cesta ha cambiado", { description: "Conservamos los productos actuales. Vuelve a añadir el producto y confirma el cambio de restaurante." });
      return;
    }
    if (restaurant.availabilityStatus !== "available" || (!isRestaurantOrderable(restaurant) && !hasValidScheduledSlot(restaurant))) {
      setCustomizing(null);
      toast.error("Selecciona una franja de apertura para programar el pedido.");
      return;
    }
    const currentRestaurant = menuCatalogue?.find(r => r.id === restaurant.id);
    const currentItem = currentRestaurant?.menu.find(p => p.id === item.id);
    if (!currentRestaurant || currentRestaurant.availabilityStatus !== "available" || !isMenuItemOrderable(currentItem) || catalogError || (!isRestaurantOrderable(currentRestaurant) && !hasValidScheduledSlot(currentRestaurant))) { toast.error("Actualiza la carta o selecciona una franja antes de añadir productos."); return; }
    if (!selectionsAreValid(currentItem, selections)) { toast.error("Las opciones del producto han cambiado. Revisa la carta antes de añadirlo."); return; }
    const nextBasket = addBasketItem(basket, currentRestaurant, currentItem, selections, quantity, hasValidScheduledSlot(currentRestaurant), notes);
    if (nextBasket === basket) { toast.error("No se pudo añadir el producto", { description: "Revisa la cantidad, las opciones y el precio en la carta." }); return; }
    if (replacingBasket && confirmedBasketKey === undefined) {
      setPendingBasketChange({ restaurant: currentRestaurant, item: currentItem, selections: selections.map(selection => ({ ...selection, optionIds: [...selection.optionIds] })), quantity, silent, notes, basketKey: basketConfirmationKey(basket) });
      setCustomizing(null);
      return;
    }
    setBasket(current => current.restaurant?.id === basket.restaurant?.id && (!replacingBasket || basketConfirmationKey(current) === basketConfirmationKey(basket)) ? addBasketItem(current, currentRestaurant, currentItem, selections, quantity, hasValidScheduledSlot(currentRestaurant), notes) : current);
    setPendingBasketChange(null);
    if (replacingBasket) toast("Hemos iniciado una nueva cesta", { description: `Tu pedido ahora será de ${currentRestaurant.name}.` });
    else if (!silent) toast.success(`${item.name} añadido`);
    setCustomizing(null);
  };

  const changeQuantity = (lineKey: string, quantity: number) => {
    setBasket(current => reconcileBasket(changeBasketQuantity(current, lineKey, quantity), menuCatalogue || [], hasValidScheduledSlot(current.restaurant)));
  };

  // Cantidad directa desde la carta: solo actúa cuando el plato tiene una única
  // línea en la cesta. Si hay variantes (modificadores o notas distintas), el
  // ajuste se hace en el carrito, línea a línea, para no mezclarlas.
  const changeQuantityByItem = (itemId: string, quantity: number) => {
    const lines = cart.filter(entry => entry.item.id === itemId);
    if (lines.length !== 1) return;
    changeQuantity(lines[0].key, quantity);
  };

  const refreshQuoteBeforeCheckout = async (continueToCheckout = false) => {
    if (!basketValid) {
      toast.error("Revisa la cesta y la dirección", { description: quoteMessage });
      return;
    }
    if (quoteQuery.isFetching) return;
    toast("Actualizando el importe", { description: "Comprobamos de nuevo el importe y la disponibilidad antes de pagar." });
    const requestedInput = quoteInput;
    const refreshed = await quoteQuery.refetch();
    if (!continueToCheckout) return;
    const current = checkoutQuoteContextRef.current;
    const refreshedQuote = refreshed.data?.quote;
    const ready = current.quoteInput === requestedInput && quoteQuery.isCurrent() && quoteReadyForCheckout({
      quote: refreshedQuote,
      subtotalCents: current.subtotalCents,
      hasDeliveryLocation: current.hasDeliveryLocation,
      basketValid: current.basketValid,
      fetching: refreshed.isFetching,
      error: refreshed.isError,
      dataUpdatedAt: refreshed.dataUpdatedAt,
      catalogUpdatedAt: current.catalogUpdatedAt,
      now: Date.now(),
    });
    if (!ready) {
      toast.error("No se pudo confirmar el importe actualizado", { description: "Revisa la dirección y la cesta, e inténtalo de nuevo. No se ha iniciado ningún pago." });
      return;
    }
    setCartOpen(false);
    setCheckoutOpen(true);
  };

  const submitOrder = () => {
    if (!releaseCheckoutReady) { toast("Preparando el pago seguro", { description: "Espera a que termine la comprobación o actualiza PIKI si aparece ese aviso antes de pagar." }); return; }
    if (checkoutRecoveryPending || pendingCheckoutOrderId) { toast("Revisa tu pedido anterior", { description: "No abriremos otro pago mientras haya un pedido pendiente de verificar. Consulta su estado o contacta con PIKI; tus datos de tarjeta no se guardan." }); return; }
    // Check before any mutation: only the published no-card policy may bypass legacy COD.
    if (!isCustomerCheckoutMethodEnabled(paymentMethod, cashWithoutCardAvailable)) {
      toast.error("Efectivo no disponible", { description: cashUnavailableCopy });
      return;
    }
    if (paymentMethod === "cash" && !cashWithoutCardAvailable) {
      toast.error("Contrareembolso no disponible", { description: cashUnavailableCopy });
      return;
    }
    if (!cartRestaurant || !cart.length) return;
    if (!isRestaurantOrderable(cartRestaurant) && !hasValidScheduledSlot(cartRestaurant)) {
      toast.error("Selecciona una franja de apertura", { description: "Este comercio está cerrado y el pedido debe programarse." });
      setSelectedRestaurant(cartRestaurant);
      return;
    }
    if (!paymentMethodReady) {
      toast.error("Método de pago no disponible", { description: paymentUnavailableMessage });
      void paymentMethodsQuery.refetch();
      return;
    }
    const submittedPaymentMethod = quoteInput.paymentMethod;
    if (!submittedPaymentMethod || submittedPaymentMethod !== paymentMethod || !allowedPaymentMethods.includes(submittedPaymentMethod)) {
      toast.error("Revisa el método de pago", { description: "Selecciona uno de los métodos de pago disponibles en este restaurante y actualiza el importe." });
      return;
    }
    if (!quoteReady || checkoutMutation.isPending || !quoteReadyForCheckout({ quote: quoteQuery.data, subtotalCents, hasDeliveryLocation: Boolean(deliveryLocation), basketValid, fetching: quoteQuery.isFetching, error: quoteQuery.isError, dataUpdatedAt: quoteQuery.dataUpdatedAt, catalogUpdatedAt, now: Date.now() })) {
      if (basketValid && !quoteQuery.isFetching) {
        toast("Actualizando el importe", { description: "El importe puede haber cambiado. Revisa el nuevo desglose antes de continuar." });
        void quoteQuery.refetch();
      } else {
        toast.error("Revisa el importe antes de pagar", { description: quoteMessage });
      }
      return;
    }
    if (!deliveryLocation) { toast.error("Selecciona una dirección válida", { description: "El pedido necesita coordenadas para poder asignarse a un Rider." }); openAddressDialog(); return; }
    if (coverage !== "covered" || addressOpen) {
      toast.error("Confirma tu dirección de entrega", { description: "Comprueba la calle y el punto en el mapa antes de continuar." });
      return;
    }
    if (!guestPaymentAllowed) { toast.error("Método no disponible", { description: "Como invitado puedes pagar con tarjeta o Bizum; el contrareembolso solo aparece en comercios autorizados por PIKI." }); return; }
    const recipient = checkoutRecipient(recipientName, recipientPhone);
    if (!recipient) {
      toast.error("Completa los datos de quien recibirá el pedido", { description: "Indica un nombre y un teléfono móvil válido para este pedido. Esto no modifica el perfil de la cuenta." });
      return;
    }
    const cleanCustomerEmail = checkoutEmail(customerEmail || String((user as any)?.email || "")) || "";
    if (!cleanCustomerEmail && !isAuthenticated) {
      toast.error("Indica un correo electrónico válido", { description: "Es obligatorio también como invitado para enviarte la confirmación y el enlace de seguimiento." });
      return;
    }
    const cleanRecipientName = recipient.name;
    const cleanRecipientPhone = recipient.phone;
    const submittedBasketKey = basketConfirmationKey(basket);
    const submittedAsGuest = !isAuthenticated;
    const submittedQuote = quoteQuery.data;
    if (!quoteQuery.isCurrent() || !validCanonicalQuote(submittedQuote, subtotalCents)) { toast.error("Recotiza con tu sesión actual antes de pagar."); return; }
    const originalCheckoutInput = { ...quoteInput, address, deliveryLocation, deliveryNote: deliveryNote.trim(), recipientName: cleanRecipientName, recipientPhone: cleanRecipientPhone, customerEmail: cleanCustomerEmail, origin: window.location.origin, total, paymentMethod: submittedPaymentMethod, paymentPreference: submittedPaymentMethod === "stripe" ? "card" as const : undefined, expectation: submittedQuote.expectation };
    const attemptScope = customerCheckoutAttemptScope(submittedAsGuest ? null : String(user!.id));
    let prepared = prepareCustomerCheckoutAttempt(attemptScope, originalCheckoutInput);
    if (prepared.status === "blocked" && prepared.reason === "intent_changed") {
      // Intento anterior nunca enviado con otros datos: se puede reemplazar sin riesgo de duplicar.
      prepared = replaceUnsubmittedCustomerCheckoutAttempt(attemptScope, originalCheckoutInput);
    }
    if (prepared.status === "blocked") {
      toast.error("Revisa el pedido anterior antes de continuar", { description: "Hay una solicitud pendiente o no se puede conservar su acceso seguro. No crearemos otra con datos distintos: revisa el seguimiento o contacta con PIKI." });
      return;
    }
    const attempt = prepared.attempt;
    if (prepared.persistence !== "durable") { toast.error("No se puede guardar el pedido seguro", { description: "Permite el almacenamiento local para evitar duplicados. No se ha iniciado ningún pago ni pedido; contacta con PIKI si tienes una solicitud anterior." }); return; }
    checkoutMutation.mutate(
      attempt.payload,
      {
        onSuccess: (response) => {
          const { checkoutUrl, orderId, orderNumber, pickupShortCode, shortOrderNumber, totalCents } = response;
          if (!quoteQuery.isCurrent() || !checkoutMatchesQuote(response, submittedQuote) || (response.paymentMethod !== undefined && response.paymentMethod !== submittedPaymentMethod)) {
            toast.error("El importe ha cambiado", { description: "No se abrirá el pago con un importe distinto del importe revisado. Conservamos tu cesta; revisa Mis pedidos o contacta con soporte antes de repetir la solicitud." });
            return;
          }
          if (!hasPersistedCustomerOrderId(orderId)) {
            toast.error("Pedido no verificado", { description: "No hemos podido confirmar tu pedido. Conservamos tu cesta; revisa Mis pedidos antes de repetir la solicitud." });
            return;
          }
          submittedBasket.current = { id: orderId, basketKey: submittedBasketKey };
          const preserved = preserveCustomerCheckoutAttempt(attempt, response);
          if (preserved.status !== "preserved" || preserved.persistence !== "durable") {
            toast.error("Pedido pendiente de recuperación", { description: "No se pudo conservar su referencia en este navegador. No abriremos el pago; mantén esta solicitud y contacta con PIKI antes de repetirla. Tus datos de tarjeta no se guardan." });
            return;
          }
          setPendingCheckoutOrderId(orderId);
          let savedGuestAccess: GuestOrderAccess | null = null;
          if (submittedAsGuest) {
            if (!validGuestToken(response.guestToken)) {
              toast.error("No se pudo guardar el acceso al pedido", { description: "Conservamos tu cesta y no abriremos el pago sin un acceso de seguimiento válido. Contacta con PIKI antes de repetir la solicitud; el pedido podría haberse creado." });
              return;
            }
            const access: GuestOrderAccess = { version: 1, id: orderId, guestToken: response.guestToken, savedAt: Date.now(), basketKey: submittedBasketKey };
            setGuestAccess(access);
            if (!saveGuestOrderAccess(access)) {
              toast.error("No se pudo conservar tu acceso invitado", { description: "Permite el almacenamiento en este navegador. No abriremos el pago; contacta con PIKI antes de repetir la solicitud." });
              return;
            }
            savedGuestAccess = access;
          }
          const action = checkoutResponseAction(submittedPaymentMethod, checkoutUrl, response.paymentMethod === submittedPaymentMethod ? response.paymentState : undefined, cashWithoutCardAvailable, response);
          if (action === "blocked" || action === "missing_payment_url") {
            toast.error("Pago no iniciado", { description: "No se recibió una URL de pago válida. No se ha confirmado el pago ni se ha vaciado tu cesta. Revisa Mis pedidos o soporte antes de reintentar; es posible que el pedido sí se haya creado." });
            return;
          }
          setCheckoutOpen(false);
          if (action === "cash_request") {
            const completed = completeCustomerCheckoutAttempt(attempt, { verified: true, order: response, guestAccessSaved: savedGuestAccess !== null, guestAccess: savedGuestAccess });
            if (completed.status === "completed") setPendingCheckoutOrderId(null);
            else toast.error("Pedido pendiente de comprobación segura", { description: "El pedido está aceptado y puedes consultarlo en seguimiento. No se permitirá otro pago hasta retirar su referencia local. Contacta con PIKI si el aviso persiste; no guardamos datos de tarjeta." });
            setTracking({ id: orderId, orderNumber, pickupShortCode, shortOrderNumber, restaurant: cartRestaurant.name, eta: "por confirmar", stage: "confirmed", ...customerOrderPayment(response), totalCents });
            setBasket(emptyBasket); setDeliveryNote("");
            toast("Pedido registrado · efectivo al recibir", { description: "Hemos aceptado tu pedido sin garantía con tarjeta. El cobro queda pendiente de la entrega y el Rider se confirma por separado." });
            return;
          }
          if (!checkoutUrl) return;
          setRequestedOrderId(orderId); setCheckoutReturnOrderId(orderId);
          const opened = window.open(checkoutUrl, "_blank", "noopener,noreferrer");
          if (!opened) window.location.assign(checkoutUrl);
          toast.success("Abriendo pago seguro", { description: "Tu pedido queda reservado hasta que Stripe confirme el pago." });
        },
        onError: (error) => {
          preserveCustomerCheckoutAttempt(attempt);
          const rejection = rejectUncreatedCustomerCheckoutAttempt(attempt, error.data as { checkoutNotCreated?: unknown } | null);
          if (rejection.status === "completed") {
            toast("Actualiza el importe", { description: "No se ha creado ningún pedido con este importe. Revisa el nuevo desglose antes de continuar." });
            if (basketValid && !quoteQuery.isFetching) void quoteQuery.refetch();
            return;
          }
          const message = error.message || "";
          if (/QUOTE_CHANGED|cotización ha cambiado|cotización.*tarifa/i.test(message)) {
            toast("El importe se ha actualizado", { description: "El importe vigente se ha vuelto a cargar. Conservamos la solicitud anterior: revisa el seguimiento o contacta con PIKI antes de repetirla." });
            if (basketValid && !quoteQuery.isFetching) void quoteQuery.refetch();
            return;
          }
          toast.error("No se pudo iniciar el pago", { description: customerPaymentErrorMessage(error) });
        },
      },
    );
    // Same explicit submit gesture, only AFTER the real request has been invoked.
    // Media failures are swallowed; no await/timer/abort changes the payment.
    checkoutJingle.beginPendingFromGesture();
  };

  return (
    <div className="piki-app conversion-home min-h-screen overflow-x-hidden bg-[#0b0d12] text-white" data-native-customer={nativeCustomer ? "true" : undefined} data-piki-sensitive-activity={cart.length > 0 || checkoutMutation.isPending ? "true" : undefined}>
      {authError && <div role="alert" className="mx-auto max-w-7xl px-4 py-3 text-sm"><p>{customerAuthErrorMessage(authError)}</p><button type="button" disabled={authLoading} className="mt-2 font-bold underline" onClick={() => void refreshAuth()}>Reintentar sesión</button><a href="tel:+34634038662" className="ml-4 font-bold underline">Llamar a PIKI</a></div>}
      {restaurantLink.identifier && linkedRestaurantQuery.isLoading && <p role="status" className="mx-auto max-w-7xl px-4 py-3 text-sm">Consultando la carta del restaurante…</p>}
      {restaurantLink.identifier && !linkedRestaurantQuery.isLoading && !linkedRestaurantQuery.isFetching && !linkedRestaurant && <div role="status" className="mx-auto max-w-7xl px-4 py-3 text-sm"><p>No hemos podido abrir esta carta. Tu cesta y dirección se conservan.</p><button type="button" className="mt-2 font-bold underline" onClick={() => void linkedRestaurantQuery.refetch()}>Reintentar carta</button></div>}
      {pendingCheckoutOrderId && <div role="status" className="mx-auto max-w-7xl px-4 pt-4 sm:px-6"><div className="rounded-2xl border border-[#2c2f36] bg-[#12141a] p-4 text-sm"><p className="font-extrabold">Pedido anterior pendiente de comprobar</p><p className="mt-1 text-xs">No enviaremos otra solicitud ni abriremos un pago nuevo. Consulta Mis pedidos con la cuenta que realizó la compra o tu acceso guardado. Si no puedes recuperarlo, contacta con PIKI. No guardamos datos de tarjeta.</p></div></div>}
      {isAuthenticated && recentActiveOrders.some((order) => order.active) && !tracking && <button onClick={() => { const active = recentActiveOrders.find((order) => order.active); if (active) { setRequestedOrderId(active.id); } }} className="fixed bottom-5 left-5 z-40 rounded-full bg-[#f5a623] px-4 py-3 text-sm font-extrabold text-[#171a20] shadow-lg">Seguir pedido activo</button>}
      <header className="home-header sticky top-0 z-30 border-b border-[#1c1f27] bg-[#0b0d12]/95 backdrop-blur-xl">
        <div className="mx-auto flex h-[68px] max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <button className="flex items-center gap-2" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} aria-label="Inicio de PIKI">
            <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-[#f5a623] p-0.5"><img src="/piki-logo-moto.webp" alt="" className="h-full w-full object-contain" width="44" height="44" /></span>
            <span className="font-display text-2xl font-bold tracking-[-0.06em] text-[#f5a623]">PIKI</span>
          </button>
          <button type="button" onClick={() => void detectLocationForBrowsing()} disabled={deviceLocationBusy} className="native-location-button order-2 inline-flex items-center gap-2 rounded-full border border-[#2c2f36] bg-[#171a20] px-3 py-2 text-xs font-extrabold text-white shadow-sm disabled:opacity-60 sm:order-none" aria-label="Detectar mi ubicación para explorar">
            <Navigation className="h-4 w-4 text-[#f5a623]" /> {deviceLocationBusy ? "Detectando…" : "📍 Detectar mi ubicación"}
          </button>
          <button type="button" onClick={() => document.getElementById("restaurantes")?.scrollIntoView({ behavior: "smooth" })} className="order-1 hidden items-center gap-1.5 text-sm font-semibold text-[#c8cdd6] transition hover:text-white md:inline-flex" aria-label="Cambiar ciudad">
            <MapPin className="h-4 w-4 text-[#f5a623]" /> {currentMunicipality?.name || "Tu zona"} <ChevronDown className="h-3.5 w-3.5" />
          </button>
          <nav aria-label="Navegación PIKI" className="hidden items-center gap-4 text-sm font-bold text-[#c8cdd6] xl:flex">
            
            <a href="/repartidores" className="transition hover:text-white">¿Quieres ser rider?</a>
            <a href="/unete-como-restaurante" className="transition hover:text-white">Hazte rider</a>
            {canAccessPlusClub && <button onClick={() => document.getElementById("piki-plus")?.scrollIntoView({ behavior: "smooth" })} className="transition hover:text-white">PIKI Plus</button>}
          </nav>
          <div className="flex items-center gap-2 sm:gap-3">
            {canAccessPlusClub && <a href="/piki-club" className="inline-flex items-center gap-1.5 rounded-full bg-[#f5a623] px-3 py-2 text-sm font-extrabold text-[#171a20] shadow-sm transition hover:bg-[#ffb840]" aria-label="Abrir PIKI Club"><span aria-hidden>🎡</span><span className="hidden sm:inline">PIKI Club</span></a>}
            
            {isAuthenticated && <CustomerNotificationCenter key={String(user?.id)} authenticated />}
            {isAuthenticated && <button type="button" onClick={() => window.dispatchEvent(new CustomEvent("piki:open-customer-profile"))} className="grid h-10 w-10 place-items-center rounded-full border border-[#2c2f36] bg-[#171a20] text-white shadow-sm transition hover:border-[#f5a623]" aria-label="Abrir mi perfil"><UserRound className="h-4 w-4" /></button>}
            <button onClick={() => setCartOpen(true)} className="inline-flex h-10 items-center gap-2 rounded-full bg-[#f5a623] px-3.5 text-sm font-extrabold text-[#171a20] shadow-sm transition hover:bg-[#ffb840] active:scale-95" aria-label="Abrir cesta"><ShoppingBag className="h-4.5 w-4.5" />{cartCount > 0 ? <span>Carrito ({cartCount}) · {quoteReady ? money.format(total) : money.format(subtotalCents / 100)}</span> : <span className="hidden sm:inline">Carrito</span>}</button>
            <button onClick={() => setMenuOpen(!menuOpen)} className="grid h-10 w-10 place-items-center rounded-full border border-[#2c2f36] bg-[#171a20] text-white xl:hidden" aria-label="Abrir menú" aria-expanded={menuOpen} aria-controls="home-navigation-menu"><Menu className="h-5 w-5" /></button>
          </div>
        </div>
        {menuOpen && <nav id="home-navigation-menu" aria-label="Menú PIKI" className="border-t border-[#1c1f27] bg-[#0b0d12] px-5 py-4 xl:hidden"><div className="flex flex-col gap-3 text-sm font-bold"><button className="text-left" onClick={() => { setMenuOpen(false); document.getElementById("home-lookup")?.scrollIntoView({ behavior: "smooth" }); }}>Buscar mi zona</button><a href="/unete-como-restaurante">Únete como restaurante</a><a href="/repartidores">Repartidores</a>{canAccessPlusClub && <a className="text-left text-[#7ee2b8]" href="/piki-club">PIKI Club · Ruleta y rachas</a>}</div></nav>}
        {user && <div className="mx-auto max-w-7xl border-t border-[#1c1f27] px-4 py-2 sm:px-6 lg:px-8"><CustomerAccountIdentity /></div>}
      </header>
      <section data-home-hero id="home-lookup" className="home-hero home-section mx-auto grid max-w-7xl items-center gap-8 px-4 pb-4 pt-8 sm:px-6 lg:grid-cols-2 lg:px-8 lg:pt-12">
        <div className="home-hero-copy min-w-0">
          <h1 className="text-4xl font-extrabold leading-[1.05] tracking-[-0.03em] text-white sm:text-5xl">¿Qué cenamos hoy en <span className="text-[#f5a623]">Xàtiva, Canals o Algemesí?</span></h1>
          <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-[#a7adb8]">Tus restaurantes locales favoritos, directos a casa en minutos.<br />Sin sobrecostes.</p>
          <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Elige tu ciudad">
            {[{ code: "46081", name: "Canals" }, { code: "46145", name: "Xàtiva" }, { code: "46029", name: "Algemesí" }].map((city) => {
              const active = (currentMunicipality?.code || browseMunicipality?.code) === city.code;
              return <button key={city.code} type="button" aria-pressed={active} onClick={() => { setBrowseMunicipality({ code: city.code, name: city.name, province: "Valencia/València" }); setExpansionSelection(null); setCategoryFilter(""); document.getElementById("restaurantes")?.scrollIntoView({ behavior: "smooth" }); }} className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-bold transition ${active ? "bg-[#f5a623] text-[#171a20]" : "border border-[#2c2f36] bg-[#171a20] text-[#c8cdd6] hover:border-[#f5a623]"}`}>{active && <Check className="h-4 w-4" />}{city.name}</button>;
            })}
          </div>
          {address && deliveryLocation ? <div className="home-saved-address mt-5 rounded-2xl border border-[#2c2f36] bg-[#12141a] p-4" data-home-saved-address>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#f5a623]">Tu dirección seleccionada</p><p className="mt-1 text-sm text-[#c8cdd6]">Entregar en: <strong className="text-white">{address}</strong></p><CoverageNotice state={coverage} onRetry={() => void coverageQuery.refetch()} /><button type="button" onClick={() => void openAddressDialog()} className="mt-2 inline-flex items-center gap-1 text-sm font-extrabold text-[#f5a623]">Cambiar dirección <ArrowRight size={16} /></button>
          </div> : <div className="mt-5"><ExpansionSearch onResolution={selectExpansionResolution} embedded placeholderCity={currentMunicipality?.name || browseMunicipality?.name} onUseLocation={detectLocationForBrowsing} onBrowse={() => requestAnimationFrame(() => document.getElementById("restaurantes")?.scrollIntoView({ behavior: "smooth" }))} /></div>}
        </div>
        <div className="home-hero-visual relative hidden h-[420px] overflow-hidden rounded-3xl lg:block" aria-hidden="true">
          <div className="absolute inset-0 grid grid-cols-4 gap-1.5">
            <div className="relative overflow-hidden"><img src="https://pikidelivery.com/images/home/hero-panel-1.webp" alt="" className="absolute inset-x-0 -top-10 h-[calc(100%+5rem)] w-full -skew-x-6 object-cover" loading="eager" decoding="async" /></div>
            <div className="relative overflow-hidden"><img src="https://pikidelivery.com/images/home/burger-hero.webp" alt="Hamburguesa con queso, verduras y patatas. Fotografía gastronómica ilustrativa." fetchPriority="high" className="absolute inset-x-0 -top-10 h-[calc(100%+5rem)] w-full -skew-x-6 object-cover object-[82%_center]" loading="eager" decoding="async" /></div>
            <div className="relative overflow-hidden"><img src="https://pikidelivery.com/images/home/hero-panel-3.webp" alt="" className="absolute inset-x-0 -top-10 h-[calc(100%+5rem)] w-full -skew-x-6 object-cover" loading="eager" decoding="async" /></div>
            <div className="relative overflow-hidden"><img src="https://pikidelivery.com/images/home/hero-panel-4.webp" alt="" className="absolute inset-x-0 -top-10 h-[calc(100%+5rem)] w-full -skew-x-6 object-cover" loading="eager" decoding="async" /></div>
          </div>
          <span className="absolute bottom-3 right-3 rounded-full bg-black/55 px-2.5 py-1 text-[10px] font-semibold text-white/85">Fotografía ilustrativa</span>
        </div>
      </section>
      {!expansionWaitlist && !(address && deliveryLocation) && !addressOpen && (!expansionSelection || expansionSelection.precision === "address") && <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8"><CoverageNotice state={coverage} onRetry={() => void coverageQuery.refetch()} /></div>}
      {!expansionWaitlist && <section className="home-section home-categories mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8" aria-labelledby="home-categories-title">
        <div className="mb-3 flex items-end justify-between gap-4"><h2 id="home-categories-title" className="sr-only">¿Qué te apetece?</h2><button type="button" onClick={() => { setCategoryFilter(""); document.getElementById("restaurantes")?.scrollIntoView({ behavior: "smooth" }); }} className="ml-auto inline-flex items-center gap-1 text-sm font-bold text-[#f5a623]">Ver todo <ArrowRight size={16} /></button></div>
        <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 lg:grid-cols-7" role="group" aria-label="Tipos de comida">{HOME_FOOD_CATEGORIES.map(({ key, label, emoji }) => <button key={key} type="button" aria-pressed={categoryFilter === `home:${key}` || categoryFilter === key} onClick={() => { setCategoryFilter(categoryFilter === `home:${key}` || categoryFilter === key ? "" : `home:${key}`); document.getElementById("restaurantes")?.scrollIntoView({ behavior: "smooth" }); }} className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-3 text-left text-sm font-bold transition ${categoryFilter === `home:${key}` || categoryFilter === key ? "border-[#f5a623] bg-[#f5a623] text-[#171a20]" : "border-[#23262e] bg-[#12141a] text-white hover:border-[#f5a623]"}`}><span aria-hidden="true" className="text-xl leading-none">{emoji}</span><strong>{label}</strong></button>)}</div>
      </section>}
      {!expansionWaitlist && isAuthenticated && reorderCandidates.length > 0 && <div className="mx-auto max-w-7xl px-4 pb-2 sm:px-6 lg:px-8"><div className="flex flex-wrap items-center gap-2" data-home-reorder><span className="text-xs font-extrabold text-[#a7adb8]">Volver a pedir:</span>{reorderCandidates.map((r) => <button key={r.id} type="button" onClick={() => { setScheduledFor(null); setSelectedRestaurant(r); }} className="rounded-full bg-[#f5a623] px-3 py-1.5 text-xs font-extrabold text-[#171a20]">{r.name}</button>)}</div></div>}
      {isCheckoutReturn && <div role="status" aria-live="polite" className="mx-auto max-w-7xl px-4 py-3 text-sm text-[#c8cdd6]"><strong>{returnPaymentMessage.title}</strong><p>{returnPaymentMessage.description}</p></div>}
      {requestedOrderId && <div role="status" aria-live="polite" className="mx-auto max-w-7xl px-4 py-3 text-sm text-[#c8cdd6]"><strong>{!canReadTracking ? "No se puede verificar este pedido en este dispositivo" : trackingLookupFailed ? "Pedido no verificado" : "Comprobando pedido…"}</strong><p>{trackingLookupFailed ? "No hemos podido verificar este pedido con tu acceso. La referencia no confirma el pedido ni el pago. Contacta con PIKI antes de repetir la compra." : "Comprobaremos el pedido con el acceso guardado en este dispositivo o con su cuenta. Sin ese acceso, contacta con PIKI; una referencia o un retorno de pago no confirman nada."}</p><button type="button" onClick={() => setRequestedOrderId(null)} className="mt-2 font-bold underline">Cerrar comprobación</button></div>}

      <main>
        {!expansionWaitlist && <section id="restaurantes" className="mx-auto max-w-7xl scroll-mt-20 px-4 pb-28 pt-2 sm:px-6 lg:px-8">
          <div className="mb-5 flex items-center justify-between gap-4"><h2 className="flex items-center gap-2 text-base font-extrabold text-white"><span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-[#12b76a]" />{currentMunicipality ? `Abierto ahora en ${currentMunicipality.name}` : "Abierto ahora cerca de ti"}</h2><button type="button" onClick={() => { setCategoryFilter(""); void refetchCatalogue(); }} className="hidden items-center gap-1 text-sm font-bold text-[#f5a623] sm:inline-flex">Ver más restaurantes ({visibleRestaurants?.length ?? 0}) <ArrowRight className="h-4 w-4" /></button></div>
          {expansionSelection && <p className="mb-4 text-sm text-[#a7adb8]">Restaurantes de {expansionSelection.city}: los que admiten pedidos aparecen primero. También puedes consultar las cartas y los horarios de los cerrados. La entrega se comprobará con tu dirección completa antes de pedir.</p>}
          {localityContextError && <p role="alert" className="mb-4 rounded-xl border border-[#6b2d1d] bg-[#2b1710] p-3 text-sm text-[#ffb59d]">{localityContextError}</p>}
          {catalogError && <div role="alert" className="mb-4 rounded-2xl border border-[#2c2f36] bg-[#12141a] p-4 text-sm"><p>No hemos podido actualizar los restaurantes. Reintenta para ver qué está abierto ahora.</p><button type="button" onClick={() => void refetchCatalogue()} className="mt-2 font-bold underline">Reintentar</button></div>}
          {isLoading ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{[1, 2, 3, 4, 5, 6].map((index) => <div key={index} className="h-[280px] animate-pulse rounded-2xl bg-[#171a20]" />)}</div>
          ) : catalogError ? null : visibleRestaurants?.length ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{visibleRestaurants!.map((restaurant) => <RestaurantCard key={restaurant.id} restaurant={restaurant} now={now} onOpen={(nextRestaurant) => { if (selectedRestaurant?.id !== nextRestaurant.id) setScheduledFor(null); setSelectedRestaurant(nextRestaurant); }} />)}</div>
          ) : (
            <div className="rounded-3xl border border-dashed border-[#2c2f36] bg-[#12141a] px-6 py-16 text-center">
              <Search className="mx-auto h-8 w-8 text-[#7d8593]" />
              <h3 className="mt-4 text-lg font-extrabold">No hay restaurantes publicados para esta búsqueda</h3>
              <p className="mt-1 text-sm text-[#a7adb8]">Prueba otra categoría o ciudad, o actualiza los restaurantes. Una lista vacía no confirma una falta de cobertura de entrega.</p>
              <button type="button" onClick={() => void refetchCatalogue()} className="mt-4 font-bold underline">Actualizar restaurantes</button>
            </div>
          )}
        </section>}



        <HomeWhyPiki />
        <HomeApp />
      </main>

      {nativeCustomer && <nav aria-label="Navegación principal" className="native-bottom-navigation fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-[#23262e] bg-[#0b0d12]/97 px-2 pt-2 shadow-[0_-8px_24px_rgba(0,0,0,.45)] backdrop-blur" style={{ paddingBottom: "max(.5rem, env(safe-area-inset-bottom))" }}>
        <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-extrabold text-white"><HomeIcon className="h-5 w-5" />Inicio</button>
        <button type="button" onClick={() => document.getElementById("restaurantes")?.scrollIntoView({ behavior: "smooth" })} className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-extrabold text-[#a7adb8]"><Store className="h-5 w-5" />Comercios</button>
        <button type="button" onClick={() => setCartOpen(true)} className="relative flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-extrabold text-[#a7adb8]"><ShoppingBag className="h-5 w-5" />Cesta{cartCount > 0 && <span className="absolute right-5 top-0 grid h-4 min-w-4 place-items-center rounded-full bg-[#f5a623] px-1 text-[9px] text-[#171a20]">{cartCount}</span>}</button>
        <button type="button" onClick={() => isAuthenticated ? window.dispatchEvent(new CustomEvent("piki:open-customer-profile")) : window.dispatchEvent(new CustomEvent("piki:open-customer-auth"))} className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-extrabold text-[#a7adb8]"><LogIn className="h-5 w-5" />Cuenta</button>
      </nav>}
      {cartCount > 0 && <div className="native-cart-dock fixed bottom-0 left-0 right-0 z-20 bg-[#0b0d12]/95 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur lg:hidden"><button onClick={() => setCartOpen(true)} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#f5a623] px-4 py-3.5 text-base font-extrabold text-[#171a20] shadow-lg transition hover:bg-[#ffb840]"><ShoppingBag className="h-5 w-5 shrink-0" /><span className="truncate">Ver carrito ({cartCount}) · {quoteReady ? money.format(total) : "Importe por confirmar"}</span><ArrowRight className="h-4 w-4 shrink-0" /></button></div>}

      {selectedAnnouncement && <AnnouncementDetail announcement={selectedAnnouncement} onClose={() => setSelectedAnnouncementSlug(null)} />}
      {selectedRestaurant && isCustomerVisibleRestaurant(selectedRestaurant) && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onMouseDown={() => setSelectedRestaurant(null)}
        >
          <div
            className="relative flex max-h-[96vh] w-full max-w-[770px] flex-col overflow-hidden rounded-t-[1.8rem] bg-[#0b0d12] shadow-2xl sm:rounded-[1.8rem]"
            onMouseDown={event => event.stopPropagation()}
          >
            <div className="relative h-[260px] shrink-0 overflow-hidden sm:h-[290px]">
              {(() => {
                const modalCover = resolveRestaurantCoverImage({
                  name: selectedRestaurant.name,
                  slug: selectedRestaurant.slug,
                  cuisine: selectedRestaurant.cuisine,
                  category: selectedRestaurant.category,
                  image: selectedRestaurant.image,
                });
                return (
                  <>
                    <CustomerImage
                      src={modalCover.src}
                      alt={modalCover.alt}
                      className="h-full w-full object-cover"
                    />
                    {modalCover.source !== "custom" && <span className="home-photo-caption">Foto ilustrativa</span>}
                  </>
                );
              })()}
              <div className="absolute inset-0 bg-gradient-to-t from-[#171715]/80 via-[#171715]/10 to-black/10" />
              <button
                onClick={() => setSelectedRestaurant(null)}
                className="absolute left-4 top-4 grid h-10 w-10 place-items-center rounded-full bg-[#171a20]/85 text-white shadow-lg backdrop-blur"
                aria-label="Cerrar carta"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <div className="absolute right-4 top-4 flex gap-2">
                <button
                  onClick={() => setMenuSearch(menuSearch ? "" : menuSearch)}
                  className="grid h-10 w-10 place-items-center rounded-full bg-[#171a20]/85 text-white shadow-lg backdrop-blur"
                  aria-label="Buscar en la carta"
                >
                  <Search className="h-5 w-5" />
                </button>
                <button
                  onClick={() => setRestaurantInfoOpen(true)}
                  className="grid h-10 w-10 place-items-center rounded-full bg-[#171a20]/85 text-white shadow-lg backdrop-blur"
                  aria-label={`Información de ${selectedRestaurant.name}`}
                >
                  <Info className="h-5 w-5" />
                </button>
              </div>
              <div className="restaurant-hero-card absolute bottom-5 left-4 right-4 rounded-2xl border border-[#23262e] bg-[#12141a] p-4 text-white sm:left-8 sm:right-8 sm:p-5">
                <h1 className="text-2xl font-extrabold leading-tight tracking-[-0.02em] sm:text-3xl">
                  {selectedRestaurant.name}
                </h1>
                <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
                  <span className={`inline-flex rounded-full px-2.5 py-1 font-extrabold ${isRestaurantOrderable(selectedRestaurant) ? "bg-[#12b76a] text-white" : "bg-[#2b1710] text-[#ffb59d]"}`}>● {isRestaurantOrderable(selectedRestaurant) ? "Abierto ahora" : restaurantUnavailableMessage(selectedRestaurant)}</span>
                  {(selectedRestaurant.cuisine || selectedRestaurant.category) && <span className="inline-flex rounded-full bg-[#1d3a2f] px-2.5 py-1 font-bold text-[#7ee2b8]">{[selectedRestaurant.cuisine, selectedRestaurant.category].filter(Boolean).join(" · ")}</span>}
                </div>
                <p className="mt-2.5 flex flex-wrap items-center gap-x-1.5 text-sm text-[#a7adb8]">
                  <Star aria-hidden="true" className="h-4 w-4 fill-[#f5a623] text-[#f5a623]" />
                  <span className="font-bold text-white">{typeof selectedRestaurant.reviews === "number" && selectedRestaurant.reviews >= 3 && typeof selectedRestaurant.rating === "number" ? `${selectedRestaurant.rating.toFixed(1)} (${selectedRestaurant.reviews})` : "Nuevo"}</span>
                  {publishedDeliveryEstimate(selectedRestaurant) && <><span aria-hidden="true">·</span><span>{publishedDeliveryEstimate(selectedRestaurant)}</span></>}
                  <span aria-hidden="true">·</span><span>Envío {typeof selectedRestaurant.fee === "number" ? money.format(selectedRestaurant.fee) : "según tu dirección"}</span>
                  {Number.isInteger(selectedRestaurant.minimumOrderCents) && selectedRestaurant.minimumOrderCents! > 0 && <><span aria-hidden="true">·</span><span>Pedido mín. {money.format(selectedRestaurant.minimumOrderCents! / 100)}</span></>}
                </p>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto bg-[#0b0d12] px-4 py-5 sm:px-6 sm:py-6">
              {!isRestaurantOrderable(selectedRestaurant) && <div role="status" className="mb-5 rounded-2xl border border-[#6b2d1d] bg-[#2b1710] p-4 text-[#ffb59d]">
                <p className="text-sm font-extrabold">{restaurantUnavailableMessage(selectedRestaurant)} · consulta la carta completa</p>
                <p className="mt-1 text-sm text-[#c8a08f]">{publishedHoursLabel(selectedRestaurant, new Date(now))}</p>
                {canScheduleCustomerRestaurant(selectedRestaurant) ? <>
                  <p className="mt-1 text-sm text-[#c8a08f]">No admite pedidos inmediatos. Puedes elegir una franja publicada para programar el pedido; la API comprobará su disponibilidad antes del pago.</p>
                  <label className="mt-3 block text-sm font-bold">Programar pedido<select value={scheduledFor ?? ""} onChange={event => setScheduledFor(event.target.value || null)} className="mt-2 w-full rounded-xl border border-[#2c2f36] bg-[#171a20] px-3 py-3 text-sm font-bold text-white"><option value="">Selecciona una franja</option>{nextOpeningSlots(selectedRestaurant).length ? nextOpeningSlots(selectedRestaurant).map(slot => <option key={slot.value} value={slot.value}>{slot.label}</option>) : <option value="" disabled>No hay franjas publicadas futuras</option>}</select></label>
                  {!nextOpeningSlots(selectedRestaurant).length && <p className="mt-2 text-xs text-[#ffb59d]">No hay franjas publicadas futuras. No se inventan horas ni se habilitan pedidos cerrados.</p>}
                </> : <p className="mt-1 text-sm text-[#c8a08f]">No admite pedidos hasta que el comercio confirme su disponibilidad.</p>}
              </div>}
              <div className="flex items-start justify-between gap-4">
                {selectedRestaurant.tagline && (
                  <p className="max-w-2xl text-sm leading-relaxed text-[#a7adb8]">
                    {selectedRestaurant.tagline}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => setRestaurantInfoOpen(true)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#2c2f36] bg-[#171a20] px-3 py-1.5 text-xs font-bold text-white"
                >
                  <Info className="h-3.5 w-3.5 text-[#f5a623]" /> Información
                </button>
              </div>
              <div className="sticky top-0 z-20 -mx-4 mt-4 bg-[#0b0d12]/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
                <label className="flex items-center gap-2 rounded-xl border border-[#2c2f36] bg-[#171a20] px-3 py-2.5">
                  <Search className="h-4 w-4 shrink-0 text-[#f5a623]" aria-hidden="true" />
                  <input value={menuSearch} onChange={event => setMenuSearch(event.target.value)} placeholder="Buscar plato o ingrediente en este local..." aria-label="Buscar en la carta" className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-[#7d8593]" />
                </label>
                <nav aria-label="Categorías de la carta" className="mt-3 flex gap-2 overflow-x-auto pb-1">
                  <button type="button" onClick={() => setActiveMenuCategory("")} className={`shrink-0 rounded-full px-3.5 py-2 text-sm font-bold ${!activeMenuCategory ? "bg-[#f5a623] text-[#171a20]" : "border border-[#2c2f36] bg-[#171a20] text-[#c8cdd6]"}`}>Más pedidos</button>
                  {Array.from(new Set((selectedRestaurant.menu ?? []).map(item => item.category?.trim() || "Carta"))).map(category => <button type="button" key={category} onClick={() => setActiveMenuCategory(category)} className={`shrink-0 rounded-full px-3.5 py-2 text-sm font-bold ${activeMenuCategory === category ? "bg-[#f5a623] text-[#171a20]" : "border border-[#2c2f36] bg-[#171a20] text-[#c8cdd6]"}`}>{category}</button>)}
                </nav>
              </div>
              {!menuSearch && !activeMenuCategory && featuredMenuItems.length > 0 && <section aria-labelledby="most-ordered-title" className="mt-2">
                <h3 id="most-ordered-title" className="mb-3 text-lg font-extrabold text-white">Los más pedidos 🔥</h3>
                <div className="grid gap-2.5">{featuredMenuItems.map(item => <button type="button" key={item.id} onClick={() => setCustomizing({ restaurant: selectedRestaurant, item })} className="flex min-w-0 items-center gap-3 rounded-2xl border border-[#23262e] bg-[#12141a] p-3 text-left transition hover:border-[#f5a623]"><span className="min-w-0 flex-1"><strong className="block truncate text-[15px] font-bold text-white">{item.name}</strong>{item.description && <span className="mt-0.5 line-clamp-2 block text-[13px] leading-snug text-[#a7adb8]">{item.description}</span>}<span className="mt-1.5 block text-[15px] font-extrabold text-white">{money.format(item.price)}</span></span><span className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-[#171a20]">{item.image ? <img src={item.image} alt="" className="h-full w-full object-cover" loading="lazy" /> : <span className="grid h-full place-items-center text-lg">🍽️</span>}<span className="absolute bottom-1.5 right-1.5 grid h-8 w-8 place-items-center rounded-full bg-[#f5a623] text-[#171a20] shadow"><Plus className="h-4 w-4" /></span></span></button>)}</div>
              </section>}
              <div className="mt-7 space-y-8">
                {menuSections.map(section => (
                  <section key={section.label} aria-labelledby={`menu-section-${section.label}`}>
                    <div className="mb-3 flex items-center gap-3">
                      <h3 id={`menu-section-${section.label}`} className="text-lg font-extrabold text-white">
                        {section.label}
                      </h3>
                      <span className="rounded-full bg-[#171a20] px-2.5 py-1 text-[11px] font-bold text-[#a7adb8]">
                        {section.items.length}
                      </span>
                    </div>
                    <div className="space-y-3">
                      {section.items.map((item: MenuItem) => {
                        const itemLines = (cartRestaurant?.id === selectedRestaurant.id ? cart : [])
                          .filter(line => line.item.id === item.id);
                        const quantity = itemLines.reduce((sum, line) => sum + line.quantity, 0);
                        const hasMultipleLines = itemLines.length > 1;
                        const hasCustomisation = Boolean(item.modifierGroups?.length);
                        return (
                          <article
                            key={item.id}
                            className="flex gap-3 rounded-2xl border border-[#23262e] bg-[#12141a] p-3.5 transition hover:border-[#3a3f4a]"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <h4 className="text-[15px] font-bold text-white">{item.name}</h4>
                                {item.vegetarian && <Leaf className="h-3.5 w-3.5 text-[#7ee2b8]" />}
                              </div>
                              <p className="mt-1 line-clamp-2 text-[13px] leading-snug text-[#a7adb8]">{item.description || "Preparado al momento con ingredientes seleccionados."}</p>
                              <ProductAllergens allergens={item.allergens} showPending={false} />
                              <p className="mt-1.5 text-[15px] font-extrabold text-white">{money.format(item.price)}</p>
                              {hasCustomisation && <p className="mt-1 text-xs font-semibold text-[#7d8593]">Personalizable · elige tus complementos</p>}
                              {quantity > 0 && hasMultipleLines ? (
                                <button type="button" onClick={() => { setSelectedRestaurant(null); setCartOpen(true); }} className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-[#171a20] px-3 py-1.5 text-xs font-bold text-[#f5a623]" aria-label={`${quantity} unidades de ${item.name} en tu cesta con opciones distintas. Revisar en el carrito`}>
                                  {quantity} en tu cesta · ajustar en el carrito
                                </button>
                              ) : quantity > 0 ? <div className="mt-2.5 inline-flex"><QuantityControl quantity={quantity} onChange={(next) => changeQuantityByItem(item.id, next)} /></div> : <p className="mt-1 text-xs font-bold text-[#7ee2b8] sr-only">{quantity} en tu cesta</p>}
                            </div>
                            <div className="relative shrink-0">
                              {item.image ? (
                                <img src={item.image} alt="" className="h-20 w-20 rounded-xl object-cover" loading="lazy" />
                              ) : <span className="grid h-20 w-20 place-items-center rounded-xl bg-[#171a20] text-lg">🍽️</span>}
                              <button
                                disabled={!isMenuItemOrderable(item) || (!isRestaurantOrderable(selectedRestaurant) && !hasValidScheduledSlot(selectedRestaurant))}
                                onClick={() => { if (isMenuItemOrderable(item) && (isRestaurantOrderable(selectedRestaurant) || hasValidScheduledSlot(selectedRestaurant))) setCustomizing({ restaurant: selectedRestaurant, item }); }}
                                className="absolute -bottom-2 -right-2 grid h-9 w-9 place-items-center rounded-full bg-[#f5a623] text-[#171a20] shadow-lg transition hover:bg-[#ffb840] active:scale-95 disabled:opacity-40"
                                aria-label={`Personalizar y añadir ${item.name}`}
                              >
                                <Plus className="h-5 w-5" />
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </section>
                ))}
                <p className="border-t border-[#23262e] pt-4 text-xs leading-relaxed text-[#7d8593]">
                  {PENDING_ALLERGEN_INFORMATION}
                </p>
              </div>
            </div>
            {cartCount > 0 && (
              <div className="shrink-0 border-t border-[#23262e] bg-[#0b0d12] p-4">
                <button
                  onClick={() => {
                    setSelectedRestaurant(null);
                    setCartOpen(true);
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#f5a623] px-5 py-3.5 text-base font-extrabold text-[#171a20] shadow-lg transition hover:bg-[#ffb840]"
                >
                  <ShoppingBag className="h-5 w-5" /> <span>{cartCount} {cartCount === 1 ? "producto" : "productos"} en la cesta</span> · {quoteReady ? money.format(total) : money.format(subtotalCents / 100)} <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {customizing && (
        <ProductCustomizer
          key={`${customizing.restaurant.id}:${customizing.item.id}`}
          item={customizing.item}
          restaurant={customizing.restaurant}
          onClose={() => setCustomizing(null)}
          onAdd={(selections, quantity, notes) =>
            addItem(customizing.restaurant, customizing.item, selections, quantity, false, notes)
          }
          />
      )}

      {pendingBasketChange && cartRestaurant && <BasketRestaurantChangeDialog
        previousRestaurant={cartRestaurant.name}
        nextRestaurant={pendingBasketChange.restaurant.name}
        productName={pendingBasketChange.item.name}
        onCancel={() => setPendingBasketChange(null)}
        onConfirm={() => {
          const pending = pendingBasketChange;
          setPendingBasketChange(null);
          addItem(pending.restaurant, pending.item, pending.selections, pending.quantity, pending.silent, pending.notes, pending.basketKey);
        }}
      />}

      {restaurantInfoOpen && selectedRestaurant && (
        <RestaurantInfoModal
          restaurant={selectedRestaurant}
          onClose={() => setRestaurantInfoOpen(false)}
        />
      )}

      {cartOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm"
          onMouseDown={() => setCartOpen(false)}
        >
          <aside
            onMouseDown={event => event.stopPropagation()}
            className="ml-auto flex h-full w-full max-w-md flex-col bg-[#0b0d12] text-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#23262e] p-5">
              <div>
                <p className="text-xs font-bold uppercase tracking-[.16em] text-[#f5a623]">
                  Tu selección
                </p>
                <h2 className="text-2xl font-extrabold tracking-[-0.02em] text-white">
                  La cesta
                </h2>
              </div>
              <button
                onClick={() => setCartOpen(false)}
                className="grid h-10 w-10 place-items-center rounded-full border border-[#2c2f36] bg-[#171a20] text-white"
                aria-label="Cerrar cesta"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {cartRestaurant && cart.length ? (
              <>
                <div className="flex-1 overflow-y-auto p-5">
                  <div className="mb-5 flex items-center gap-3 rounded-2xl border border-[#23262e] bg-[#12141a] p-3">
                    <div className="grid h-9 w-9 place-items-center rounded-xl bg-[#f5a623] text-[#171a20]">
                      <Store className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-[#a7adb8]">
                        Pedido de
                      </p>
                      <p className="text-sm font-extrabold text-white">
                        {cartRestaurant.name}
                      </p>
                    </div>
                  </div>
                  <div className="space-y-4">
                    {cart.map(line => {
                      const options = selectedOptionNames(
                        line.item,
                        line.selections
                      );
                      return (
                        <div key={line.key} className="flex gap-3">
                          <div className="min-w-0 flex-1">
                            <p className="font-bold">{line.item.name}</p>
                            {options.length > 0 && (
                              <p className="mt-0.5 text-xs leading-relaxed text-[#a7adb8]">
                                {options.join(" · ")}
                              </p>
                            )}
                            {line.notes && <p className="mt-1 text-xs leading-relaxed text-[#f5a623]">Para el restaurante: {line.notes}</p>}
                            <p className="mt-1 text-sm text-[#a7adb8]">
                              {money.format(line.unitPrice)} · unidad
                            </p>
                          </div>
                          <div className="flex flex-col items-end gap-2">
                            <p className="text-sm font-extrabold">
                              {money.format(line.unitPrice * line.quantity)}
                            </p>
                            <QuantityControl
                              quantity={line.quantity}
                              onChange={next => changeQuantity(line.key, next)}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div className="border-t border-[#23262e] bg-[#0b0d12] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
                  <div className="mb-4">
                    <CheckoutBreakdown
                      quote={quoteQuery.data}
                      ready={quoteReady}
                      subtotalCents={subtotalCents}
                      message={quoteMessage}
                    />
                    {!quoteReady && <div className="mt-3 flex gap-3 text-xs font-bold"><button type="button" onClick={() => { setCartOpen(false); openAddressDialog(); }} className="underline">Revisar dirección</button><button type="button" onClick={() => void quoteQuery.refetch()} disabled={!basketValid || quoteQuery.isFetching} className="underline">Actualizar importe</button></div>}
                    {basket.invalidReason && <button type="button" onClick={() => { setBasket(emptyBasket); setScheduledFor(null); }} className="mt-3 text-xs font-bold underline">Vaciar cesta no disponible</button>}
                  </div>
                  <button
                    onClick={() => {
                      setCartOpen(false);
                      setSelectedRestaurant(cartRestaurant);
                    }}
                    className="mb-3 flex w-full items-center justify-center gap-2 rounded-xl border border-[#2c2f36] bg-[#171a20] py-3 text-sm font-extrabold text-white transition hover:border-[#f5a623] active:scale-[.98]"
                  >
                    <Plus className="h-4 w-4" /> Seguir añadiendo productos
                  </button>
                  <button
                    disabled={!cart.length || quoteQuery.isFetching}
                    onClick={() => {
                      setCartOpen(false);
                      setCheckoutOpen(true);
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#f5a623] py-3.5 text-base font-extrabold text-[#171a20] shadow-lg transition hover:bg-[#ffb840] active:scale-[.98] disabled:opacity-50"
                  >
                    Pedir ahora <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center px-9 text-center">
                <div className="relative grid h-16 w-16 place-items-center rounded-[1.4rem] bg-[#171a20] text-[#f5a623]">
                  <ShoppingBag className="h-7 w-7" />
                </div>
                <h3 className="mt-5 text-2xl font-extrabold tracking-[-0.02em] text-white">
                  Aún no hay nada
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#a7adb8]">
                  Explora los restaurantes de tu barrio y guarda algo rico para
                  luego.
                </p>
                <button
                  onClick={() => {
                    setCartOpen(false);
                    document
                      .getElementById("restaurantes")
                      ?.scrollIntoView({ behavior: "smooth" });
                  }}
                  className="mt-6 rounded-full bg-[#f5a623] px-5 py-2.5 text-sm font-extrabold text-[#171a20]"
                >
                  Explorar restaurantes
                </button>
              </div>
            )}
          </aside>
        </div>
      )}

      {checkoutOpen && <div onInputCapture={checkoutJingle.interrupt} className="fixed inset-0 z-[60] grid place-items-end bg-black/65 p-0 backdrop-blur-sm sm:place-items-center sm:p-6" data-piki-sensitive-activity="true"><div className="relative flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden overscroll-contain rounded-t-[2rem] bg-[#0b0d12] text-white shadow-2xl sm:max-h-[88dvh] sm:rounded-[2rem]"><div className="flex shrink-0 items-center gap-3 border-b border-[#23262e] px-5 py-4 sm:px-6"><button type="button" aria-label="Cerrar pago" onClick={() => { checkoutJingle.stopPending(); setCheckoutOpen(false); }} className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-[#2c2f36] bg-[#171a20] text-white"><ArrowLeft className="h-5 w-5" /></button><h2 className="text-xl font-extrabold tracking-[-0.02em] text-white sm:text-2xl">Finalizar pedido</h2></div><div className="min-h-0 flex-1 overflow-y-auto px-6 pb-10 sm:px-8 sm:pb-12"><div className="mt-6 space-y-4">{!isAuthenticated && <GuestCheckoutNotice />}{requiresScheduledSlot && !hasCheckoutScheduledSlot && <div role="status" className="rounded-2xl border border-[#6b2d1d] bg-[#2b1710] p-4 text-[#ffb59d]"><p className="text-sm font-extrabold">Selecciona una franja publicada para programar el pedido.</p>{canScheduleCustomerRestaurant(paymentRestaurant!) && <label className="mt-2 block text-sm font-bold">Franja de apertura<select aria-label="Franja de apertura" value={scheduledFor ?? ""} onChange={event => setScheduledFor(event.target.value || null)} className="mt-2 w-full rounded-xl border border-[#2c2f36] bg-[#171a20] px-3 py-3 text-sm font-bold text-white"><option value="">Selecciona una franja</option>{nextOpeningSlots(paymentRestaurant!).map(slot => <option key={slot.value} value={slot.value}>{slot.label}</option>)}</select></label>}{!canScheduleCustomerRestaurant(paymentRestaurant!) && <p className="mt-1 text-xs">Este comercio no tiene horarios publicados para programar.</p>}{canScheduleCustomerRestaurant(paymentRestaurant!) && !nextOpeningSlots(paymentRestaurant!).length && <p className="mt-1 text-xs">No hay franjas publicadas futuras.</p>}</div>}<section aria-label="Dirección de entrega"><p className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-[#a7adb8]">Dirección de entrega</p><div className="rounded-2xl border border-[#23262e] bg-[#12141a] p-4"><div className="flex items-center gap-3"><MapPin className="h-5 w-5 shrink-0 text-[#f5a623]" /><p className="min-w-0 flex-1 break-words text-sm font-extrabold text-white">{address || "Selecciona la dirección de entrega"}</p><button onClick={() => { openAddressDialog(); }} className="shrink-0 text-xs font-extrabold text-[#f5a623]">Cambiar</button></div><CoverageNotice state={coverage} onRetry={() => void coverageQuery.refetch()} /><label className="mt-3 block"><span className="block text-xs font-bold text-[#a7adb8]">Indicaciones para el rider: <span className="font-semibold text-[#7d8593]">(opcional)</span></span><textarea value={deliveryNote} onChange={(event) => setDeliveryNote(event.target.value)} maxLength={500} rows={2} placeholder="Portal 2, puerta B, llamar al telefonillo…" className="mt-1.5 w-full resize-none rounded-xl border border-[#2c2f36] bg-[#0b0d12] px-3 py-2.5 text-sm text-white outline-none placeholder:text-[#7d8593] focus:border-[#f5a623]" /></label></div></section><CheckoutRecipientFields name={recipientName} phone={recipientPhone} email={customerEmail} emailRequired={!isAuthenticated} onName={setRecipientName} onPhone={setRecipientPhone} onEmail={setCustomerEmail} /><section aria-label="Resumen del pedido"><p className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-[#a7adb8]">Tu pedido en {paymentRestaurant?.name || cartRestaurant?.name}</p><div className="divide-y divide-[#23262e] rounded-2xl border border-[#23262e] bg-[#12141a] p-4">{cart.map(line => { const options = selectedOptionNames(line.item, line.selections); return <div key={line.key} className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0"><div className="min-w-0"><p className="text-sm font-bold text-white"><span className="mr-1.5 font-extrabold text-[#f5a623]">{line.quantity}x</span>{line.item.name}</p>{options.length > 0 && <p className="mt-0.5 text-xs leading-relaxed text-[#a7adb8]">{options.join(", ")}</p>}{line.notes && <p className="mt-0.5 text-xs leading-relaxed text-[#f5a623]">Para el restaurante: {line.notes}</p>}</div><p className="shrink-0 text-sm font-extrabold text-white">{money.format(line.unitPrice * line.quantity)}</p></div>; })}</div></section><section aria-label="Método de pago"><p className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-[#a7adb8]">Método de pago</p><div className="rounded-2xl border border-[#23262e] bg-[#12141a] p-4"><div className="grid gap-2 sm:grid-cols-2">{([
  ["stripe", "Tarjeta", effectivePaymentAvailability(paymentPolicy, "stripe") ? "Pago online seguro mediante Stripe." : paymentAvailabilityMessage(paymentPolicy?.methods.find(item => item.method === "stripe")?.reason, paymentPolicy), CreditCard, canSelectPaymentForQuote(paymentPolicy, "stripe") && !paymentMethodsQuery.isFetching],
  ["bizum", "Bizum", effectivePaymentAvailability(paymentPolicy, "bizum") ? "Pago con Bizum en tu banco mediante Stripe Checkout. Se confirma cuando el proveedor verifica el cobro." : paymentAvailabilityMessage(paymentPolicy?.methods.find(item => item.method === "bizum")?.reason, paymentPolicy), CreditCard, canSelectPaymentForQuote(paymentPolicy, "bizum") && !paymentMethodsQuery.isFetching],
  ["cash", "Contrarreembolso · efectivo al Rider", effectivePaymentAvailability(paymentPolicy, "cash") ? `Pagas al recibir, sin garantía con tarjeta. ${cashPolicySummary(paymentPolicy?.cash)}` : paymentAvailabilityMessage(paymentPolicy?.methods.find(item => item.method === "cash")?.reason, paymentPolicy), Banknote, canSelectPaymentForQuote(paymentPolicy, "cash") && !paymentMethodsQuery.isFetching && cashWithoutCardAvailable],
  ] as const).filter(([method]) => allowedPaymentMethods.includes(method) && (isAuthenticated || method === "stripe" || method === "bizum" || (method === "cash" && cashWithoutCardAvailable))).map(([method, title, note, Icon, enabled]) => <button type="button" key={method} disabled={!enabled} onClick={() => enabled && setPaymentMethod(method)} className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition ${effectivePaymentMethod === method ? "border-[#f5a623] bg-[#2a2110] shadow-sm" : "border-[#2c2f36] bg-[#171a20]"} ${enabled ? "hover:border-[#f5a623]" : "cursor-not-allowed opacity-55"}`}><span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 ${effectivePaymentMethod === method ? "border-[#f5a623] bg-[#f5a623]" : "border-[#4a505c] bg-transparent"}`}>{effectivePaymentMethod === method && <Check className="h-3 w-3 text-[#171a20]" />}</span><Icon className="mt-0.5 h-4 w-4 shrink-0 text-[#f5a623]" /><span><span className="block text-sm font-extrabold text-white">{title}{!enabled && <span className="ml-2 text-[10px] uppercase tracking-wide text-[#ffb59d]">No disponible</span>}</span><span className="mt-0.5 block text-xs leading-relaxed text-[#a7adb8]">{note}</span></span></button>)}</div>{!paymentMethodReady && hasCheckoutScheduledSlot && <p role="status" className="mt-3 text-xs text-[#ff7a59]">{paymentUnavailableMessage} <button type="button" className="font-bold underline" onClick={() => void paymentMethodsQuery.refetch()}>Actualizar métodos</button></p>}{!effectivePaymentMethod && hasCheckoutScheduledSlot && <p role="status" className="mt-3 text-xs text-[#ff7a59]">Elige uno de los métodos disponibles para continuar.</p>}</div></section>
  {isAuthenticated && <CheckoutReferralCode code={promoCode} onChange={code => setReferralPromo({ accountId: String(user!.id), scope: trackingSession.scope(), code })} />}
  <CheckoutBreakdown quote={quoteQuery.data} ready={quoteReady} subtotalCents={subtotalCents} message={quoteMessage} /></div></div><div className="shrink-0 border-t border-[#23262e] bg-[#0b0d12] px-6 py-4 shadow-[0_-8px_24px_rgba(0,0,0,.45)] sm:px-8 sm:py-5"><button
  type="button"
  disabled={checkoutRecoveryPending || Boolean(pendingCheckoutOrderId) || !releaseCheckoutReady || (quoteQuery.isFetching && !checkoutNeedsAddress) || checkoutMutation.isPending || !basketValid || (quoteReady && ((!isAuthenticated && !checkoutEmail(customerEmail)) || !paymentMethodReady || !checkoutRecipient(recipientName, recipientPhone) || coverage !== "covered" || addressOpen || !isCustomerCheckoutMethodEnabled(paymentMethod, cashWithoutCardAvailable) || (paymentMethod === "cash" && !cashWithoutCardAvailable) || !effectivePaymentMethod))}
  onClick={() => {
    if (!quoteReady && checkoutNeedsAddress) {
      setCheckoutOpen(false);
      openAddressDialog();
      return;
    }
    runCustomerCheckoutAction(quoteReady, () => { void refreshQuoteBeforeCheckout(); }, submitOrder);
  }}
  aria-label={quoteReady ? "Pedir ahora" : checkoutNeedsAddress ? "Añadir dirección para continuar" : "Actualizar total para continuar"}
  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#f5a623] px-6 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] text-sm font-extrabold text-[#171a20] shadow-sm transition hover:bg-[#ffb840] disabled:opacity-60"
>
  {pendingCheckoutOrderId ? "Pedido anterior pendiente de comprobar" : checkoutRecoveryPending ? "Recuperando pedido seguro…" : !releaseCheckoutReady ? "Preparando el pago seguro…" : checkoutMutation.isPending ? "Iniciando el pago…" : quoteQuery.isFetching ? "Verificando total…" : !quoteReady ? checkoutNeedsAddress ? "Añadir dirección para continuar" : "Actualizar total para continuar" : !effectivePaymentMethod ? "Elige un método de pago" : `Confirmar y pedir · ${money.format(total)}`}
  <ArrowRight className="h-4 w-4" />
</button>
<p className="mt-3 text-center text-xs leading-relaxed text-[#7d8593]">{!quoteReady ? checkoutNeedsAddress ? "Añade y confirma la dirección de entrega para calcular el total final. No se iniciará ningún pago hasta que lo revises. " : "Estamos verificando el total y la disponibilidad antes de abrir el pago. " : effectivePaymentMethod === "cash" && cashWithoutCardAvailable ? `Pagarás en efectivo al recibir, sin garantía con tarjeta. ${cashPolicySummary(paymentPolicy?.cash)} ` : "El importe se verifica automáticamente antes de confirmar. "}Sólo se ofrecen métodos publicados para este comercio y su modalidad de entrega.</p></div></div></div>}

      {addressOpen && googleAddressMode && <GoogleDeliveryAddressFlow initialAddress={googleSeedAddress || address} saving={saveDeliveryAddress.isPending} guest={!isAuthenticated} savedDefaultAddress={savedDeliveryAddress.data?.saved ? savedDeliveryAddress.data.address ?? null : null} initialPoint={!googleSeedAddress && deliveryLocation && isValidDeliveryPoint(deliveryLocation) ? deliveryLocation : null} initialMunicipality={!googleSeedAddress && deliveryLocation ? deliveryMunicipality : null} getPosition={getFreshPrecisePosition} onClose={closeAddressDialog} onSave={(nextAddress, point, municipality, coordinateSource, options) => {
        // Las indicaciones para el rider valen solo para este pedido: la dirección que se
        // guarda como habitual nunca las incluye para no mezclarlas con el domicilio.
        const split = splitDeliveryInstructions(nextAddress);
        const plainAddress = split.ambiguous ? nextAddress : split.address;
        setAddress(nextAddress); setDeliveryLocation(point); setDeliveryMunicipality(municipality);
        if (!isAuthenticated) {
          writeLastDeliveryAddress({ address: plainAddress, point, municipality });
          closeAddressDialog(); toast("Dirección seleccionada", { description: "La recordaremos en este dispositivo para tu próximo pedido." }); return;
        }
        if (!options?.rememberAsDefault) {
          closeAddressDialog(); toast("Usaremos esta dirección solo en este pedido", { description: "Tu dirección habitual no cambia." }); return;
        }
        pendingMunicipality.current = municipality;
        pendingFullAddress.current = nextAddress;
        saveDeliveryAddress.mutate({ address: plainAddress, deliveryLocation: point, deliveryCoordinateSource: coordinateSource });
      }} />}
      {addressOpen && !googleAddressMode && <div className="fixed inset-0 z-[70] grid place-items-center bg-[#171715]/45 p-5 backdrop-blur-sm" data-piki-sensitive-activity="true"><div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-[2rem] border border-[#23262e] bg-[#0b0d12] p-6 text-white shadow-2xl"><div className="flex items-start justify-between"><div><p className="text-xs font-bold uppercase tracking-[.16em] text-[#dc5c35]">Zona de entrega</p><h2 className="font-display text-3xl font-semibold tracking-[-.05em]">¿Dónde estás?</h2><p className="mt-1 text-xs text-[#a7adb8]">Indica tu dirección y te confirmamos la entrega antes de pagar.</p></div><button onClick={closeAddressDialog} aria-label="Cerrar dirección" disabled={saveDeliveryAddress.isPending} className="grid h-9 w-9 place-items-center rounded-full border border-[#2c2f36] bg-[#171a20] text-white"><X className="h-4 w-4" /></button></div>{draftDeliveryLocation && <CoverageNotice state={coverage} onRetry={() => void coverageQuery.refetch()} />}<fieldset disabled={saveDeliveryAddress.isPending}><div className="mt-5 flex items-center justify-between gap-3 rounded-2xl border border-[#23262e] bg-[#12141a] p-3"><div><p className="text-sm font-extrabold text-[#c8cdd6]">Usar mi ubicación actual</p><p className="text-xs text-[#a7adb8]">Con tu permiso, usaremos tu posición para ubicar la dirección; el punto se guardará si lo confirmas.</p></div><button type="button" onClick={useDeviceLocation} disabled={deviceLocationBusy} className="rounded-xl bg-[#f5a623] px-3 py-2 text-xs font-extrabold text-[#171a20] disabled:opacity-60">{deviceLocationBusy ? "Localizando…" : "Usar GPS"}</button></div><div className="mt-3 rounded-2xl border border-[#23262e] bg-[#12141a] p-3"><label className="flex items-center gap-3"><MapPin className="h-5 w-5 text-[#f5a623]" /><input autoFocus value={addressDraft} onChange={(event) => { setAddressDraft(event.target.value); setAmbiguousAddressInstructions(false); invalidateAddressLookup(true); }} className="min-w-0 flex-1 bg-transparent text-sm font-semibold outline-none" aria-label="Calle, número, localidad o código postal" placeholder="Calle, número, localidad o CP" /></label></div><div className="mt-3 grid grid-cols-2 gap-2"><label className="block"><span className="mb-1 block text-[11px] font-bold text-[#a7adb8]">Código postal</span><input value={addressPostalCode} onChange={(event) => { setAddressPostalCode(event.target.value); invalidateAddressLookup(true); }} inputMode="numeric" placeholder="46819" className="w-full rounded-xl border border-[#2c2f36] bg-[#171a20] px-3 py-2.5 text-white placeholder:text-[#7d8593] text-sm outline-none focus:border-[#FFD72E]" /></label><label className="block"><span className="mb-1 block text-[11px] font-bold text-[#a7adb8]">Localidad</span><input value={addressLocality} onChange={(event) => { setAddressLocality(event.target.value); invalidateAddressLookup(true); }} placeholder="Novetlè" className="w-full rounded-xl border border-[#2c2f36] bg-[#171a20] px-3 py-2.5 text-white placeholder:text-[#7d8593] text-sm outline-none focus:border-[#FFD72E]" /></label></div><p className="mt-2 text-[11px] text-[#a7adb8]">Indica localidad y CP para buscar. Si falta número en la calle, el portal numérico se usa solo como pista, no necesariamente como número de calle.</p><label className="mt-2 flex items-start gap-2 text-xs text-[#a7adb8]"><input type="checkbox" checked={addressWithoutNumber} onChange={(event) => { setAddressWithoutNumber(event.target.checked); invalidateAddressLookup(true); }} />Mi dirección no tiene número de calle</label><div className="mt-2 grid grid-cols-3 gap-2"><label className="block"><span className="mb-1 block text-[11px] font-bold text-[#a7adb8]">Portal</span><input value={addressPortal} onChange={(event) => { setAddressPortal(event.target.value); invalidateAddressLookup(true); }} inputMode="numeric" placeholder="12" className="w-full rounded-xl border border-[#2c2f36] bg-[#171a20] px-3 py-2.5 text-white placeholder:text-[#7d8593] text-sm outline-none focus:border-[#FFD72E]" /></label><label className="block"><span className="mb-1 block text-[11px] font-bold text-[#a7adb8]">Planta</span><input value={addressFloor} onChange={(event) => setAddressFloor(event.target.value)} placeholder="2ª" className="w-full rounded-xl border border-[#2c2f36] bg-[#171a20] px-3 py-2.5 text-white placeholder:text-[#7d8593] text-sm outline-none focus:border-[#FFD72E]" /></label><label className="block"><span className="mb-1 block text-[11px] font-bold text-[#a7adb8]">Puerta</span><input value={addressDoor} onChange={(event) => setAddressDoor(event.target.value)} placeholder="B" className="w-full rounded-xl border border-[#2c2f36] bg-[#171a20] px-3 py-2.5 text-white placeholder:text-[#7d8593] text-sm outline-none focus:border-[#FFD72E]" /></label></div><label className="mt-3 block text-xs font-bold text-[#a7adb8]">Instrucciones de entrega <span className="font-normal">(opcionales; se guardan con tu dirección para futuros pedidos y se muestran junto a ella)</span><textarea value={addressInstructionsDraft} onChange={(event) => setAddressInstructionsDraft(event.target.value)} maxLength={100} rows={2} placeholder="Ej.: llamar al timbre" className="mt-1 w-full rounded-xl border border-[#2c2f36] bg-[#171a20] px-3 py-2.5 text-white placeholder:text-[#7d8593] text-sm outline-none focus:border-[#FFD72E]" /></label>{locationsLoading && <p className="mt-3 text-xs font-semibold text-[#a7adb8]">Buscando calles y localidades…</p>}{locationSuggestions.length > 0 && <div className="mt-2 max-h-52 overflow-y-auto rounded-2xl border border-[#23262e] bg-[#12141a] p-1">{locationSuggestions.map((suggestion) => { const candidate = confirmAddressSuggestion(suggestion, officialMunicipalities, addressLocality, addressPostalCode, addressSearchQuery(addressDraft, addressPortal)); if (!candidate) return null; return <button type="button" key={`${suggestion.latitude}-${suggestion.longitude}-${suggestion.label}`} onClick={() => { if (suggestionsVersion.current !== addressLookupVersion.current) return; chooseAddressCandidate(candidate); }} className="flex w-full items-start gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-[#c8cdd6] hover:bg-[#2a2110]"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#dc5c35]" /><span>{candidate.description} <span className="font-normal">— {candidate.precision === "building" ? "resultado con número indicado, ubicación aproximada" : candidate.precision === "street" ? "tramo aproximado, número no localizado" : "zona aproximada"}; comprueba el mapa</span></span></button>; })}</div>}{draftDeliveryLocation && <div className="mt-3"><AddressPinMap latitude={draftDeliveryLocation.latitude} longitude={draftDeliveryLocation.longitude} onChange={(point) => { if (!saveDeliveryAddress.isPending) void adjustAddressPin(point); }} /><p className="mt-2 text-xs leading-relaxed text-[#a7adb8]">{mapCandidate ? `Municipio y CP aproximados según el buscador: ${mapCandidate.municipality.name}, ${mapCandidate.postalCode}. No confirman la calle ni el número del punto.` : "Este punto anterior ya no está asociado a los datos editados. Elige otra sugerencia o coloca el pin de nuevo en el mapa."} {gpsAccuracy !== null ? `Precisión GPS aproximada: ${Math.round(gpsAccuracy)} m.` : ""} La estimación puede diferir de tus datos y no verifica localidad ni CP. Revisa la dirección escrita y coloca el pin en el lugar de entrega.</p>{draftConfirmation ? <p className="mt-2 text-xs font-bold text-[#c8cdd6]" role="status">Dirección y punto revisados por ti. Cambiar la calle, portal, localidad, CP o pin exige una nueva confirmación.</p> : <button type="button" onClick={confirmCurrentMapPoint} disabled={!mapCandidate || addressResolving || deviceLocationBusy} className="mt-2 rounded-xl border border-[#171715] px-3 py-2 text-xs font-extrabold disabled:opacity-50">Confirmo la dirección y este punto en el mapa</button>}</div>}<div className="mt-3 flex items-start gap-2 rounded-xl bg-[#2a2110] p-3 text-xs leading-relaxed text-[#c8cdd6]"><Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#f5a623]" />La selección y los tiempos se ajustan a tu zona. Los resultados proceden del buscador geográfico de PIKI.</div><button onClick={() => void saveSelectedAddress()} disabled={saveDeliveryAddress.isPending || addressResolving || deviceLocationBusy || !draftConfirmation} className="mt-6 w-full rounded-xl bg-[#171715] py-3.5 text-sm font-extrabold text-white transition hover:bg-[#050505] disabled:opacity-60">{addressResolving ? "Consultando municipio y CP aproximados…" : saveDeliveryAddress.isPending ? "Guardando dirección…" : isAuthenticated ? "Guardar esta dirección" : "Usar esta dirección"}</button><p className="mt-3 text-center text-xs leading-relaxed text-[#7d8593]">{isAuthenticated ? "La guardaremos para tus próximos envíos. Puedes modificarla cuando quieras." : "La usaremos solo para este pedido, sin crear una cuenta."}</p></fieldset></div></div>}


      {tracking && <CustomerTrackingCard
        reference={visibleTrackingReference}
        orderNumber={visibleTrackingIdentity?.orderNumber}
        headline={trackingHeadline}
        restaurant={liveTracking?.restaurant ?? tracking.restaurant}
        statusLabel={trackingLookupFailed || !trackingFulfillmentVerified ? "estado no verificado" : riderAssigned && !["picked_up", "delivering", "on_the_way", "delivered", "cancelled"].includes(currentOperationalStatus) ? "rider asignado" : readyForPickup ? "pendiente de recogida" : ({
          pending: "pedido registrado", placed: "pedido registrado", accepted: "pedido confirmado", preparing: "en cocina",
          ready: "pendiente de recogida", ready_for_pickup: "pendiente de recogida", assigned: "rider asignado",
          picked_up: "pedido recogido", delivering: "en ruta", on_the_way: "en ruta", delivered: "entregado", cancelled: "cancelado",
        } as Record<string, string>)[liveTracking?.operationalStatus || liveTracking?.status || ""] || "estado actualizado"}
        stage={tracking.stage}
        fulfillmentVerified={trackingFulfillmentVerified}
        paymentTitle={trackingLookupFailed ? "Pedido no verificado" : trackingPaymentMessage.title}
        paymentDescription={trackingLookupFailed
          ? "No se pudo verificar este pedido con tu acceso. La referencia no confirma su existencia ni el pago; contacta con PIKI antes de repetir la compra."
          : cashOrderCancelled
            ? trackingPaymentMessage.description
            : cashWithoutCardApproved && trackingPayment?.paymentState !== "paid"
            ? "Pagas en efectivo al recibir. Todavía no hemos registrado el cobro."
            : trackingPaymentMessage.description}
        paymentLabel={cashOrderCancelled
          ? "No se ha cobrado nada"
          : cashWithoutCardApproved && trackingPayment?.paymentState !== "paid"
          ? "Pagas en efectivo al rider"
          : trackingPayment?.paymentState === "paid"
            ? "Pago confirmado"
            : trackingPayment?.paymentState === "authorized"
              ? "Tarjeta autorizada"
              : !trackingFulfillmentVerified
                ? "Importe del pedido · pago no confirmado"
                : "Total del pedido"}
        receiptPaymentLabel={cashOrderCancelled
          ? "Pedido cancelado · efectivo no cobrado"
          : cashWithoutCardApproved && trackingPayment?.paymentState !== "paid"
          ? "Pago en efectivo al recibir"
          : trackingPayment?.paymentState === "paid"
            ? "Pago confirmado"
            : trackingPayment?.paymentState === "authorized"
              ? "Tarjeta autorizada; cargo definitivo pendiente"
              : isCashTracking
                ? "Efectivo al recibir"
                : trackingPaymentMessage.title}
        totalCents={trackingTotalCents}
        cashDue={!cashOrderCancelled && cashWithoutCardApproved && trackingPayment?.paymentState !== "paid"}
        receipt={liveTracking?.receipt ?? null}
        pickupReady={readyForPickup}
        lookupFailed={trackingLookupFailed}
        etaLabel={liveTrackingEtaLabel(riderTracking?.etaMinutes)}
        riderName={trackingRiderName}
        onClose={() => closeTracking()}
      >
        {cashNeedsGuaranteeVerification && <div className="mt-4"><CodCardGuarantee orderId={tracking.id} orderCode={tracking.shortOrderNumber ?? liveTracking?.shortOrderNumber ?? null} totalCents={trackingTotalCents ?? 0} maxOrderCents={paymentPolicy?.cash.maxOrderCents ?? null} /></div>}
        <CustomerLiveTracking isAuthenticated={isAuthenticated} guestAccessVerified={Boolean(trackingGuestToken && liveTracking)} tracking={riderTracking ? { ...riderTracking, restaurantName: liveTracking?.restaurant ?? tracking.restaurant } : riderTracking} loading={customerTracking.isLoading && orderTrackingQuery.isLoading} onOpenChat={() => setChatOpen(true)} />
        {isAuthenticated && liveTracking?.status === "delivered" && <section className="mt-5 rounded-2xl border border-[#3a2a08] bg-[#2a2110] p-4"><p className="text-xs font-extrabold uppercase tracking-[.14em] text-[#ffd72e]">Reconoce a tu Rider</p><h3 className="mt-1 text-lg font-extrabold text-[#c8cdd6]">¿Quieres dejarle una propina?</h3><p className="mt-1 text-xs leading-relaxed text-[#c8cdd6]">El 100% va para el Rider. El pago se procesa de forma segura con Stripe y no se añade a la tarjeta del pedido.</p><div className="mt-3 grid grid-cols-4 gap-2">{[100, 200, 300, 500].map((tip) => <button key={tip} type="button" disabled={Boolean(liveTracking.tipCents) || tipCheckoutMutation.isPending} onClick={() => { setSelectedTipCents(tip); tipCheckoutMutation.mutate({ id: tracking.id, tipCents: tip }); }} className={`rounded-xl border px-2 py-2 text-sm font-extrabold ${selectedTipCents === tip ? "border-[#f5a623] bg-[#f5a623] text-[#171a20]" : "border-[#2c2f36] bg-[#171a20] text-[#c8cdd6]"}`}>{money.format(tip / 100)}</button>)}</div>{Boolean(liveTracking.tipCents) && <p className="mt-3 text-xs font-bold text-[#7ee2b8]">Propina enviada · gracias por apoyar a tu Rider.</p>}</section>}
        {canAccessPlusClub && trackingFulfillmentVerified && tracking?.id && <PostOrderClub orderId={String(tracking.id)} />}
        {chatOpen && !customerChatFinished(liveTracking?.status) && <OrderChat orderId={tracking.id} isAuthenticated={isAuthenticated} guestToken={trackingGuestToken} onClose={() => setChatOpen(false)} />}
        <div className={`mt-4 grid gap-2 ${customerChatFinished(liveTracking?.status) ? "grid-cols-1" : "grid-cols-2"}`}>
          {(isAuthenticated || trackingGuestToken) && !customerChatFinished(liveTracking?.status) && <button onClick={() => setChatOpen(true)} disabled={!customerChatAvailable(liveTracking?.status)} title="El chat se activa cuando el rider recoge tu pedido" className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#2c2f36] bg-[#171a20] py-3 text-white text-sm font-extrabold text-[#c8cdd6] disabled:cursor-not-allowed disabled:opacity-50"><MessageCircle className="h-4 w-4" /> Chat con tu rider</button>}
          <button type="button" onClick={(event) => { event.preventDefault(); event.stopPropagation(); closeTracking(); }} className="w-full rounded-xl border border-[#2c2f36] bg-[#171a20] py-3 text-white text-sm font-extrabold text-[#c8cdd6]">Seguir explorando</button>
        </div>
        <PostOrderAttributionSurvey expectedOrderId={tracking.id} order={liveTracking} fulfillmentVerified={trackingFulfillmentVerified} authenticated={isAuthenticated} />
      </CustomerTrackingCard>}

      <AccountHub />
      <CustomerMarketingFooter city={currentMunicipality?.name} />

      <footer id="footer-piki" className="border-t border-[#1c1f27] bg-[#080a0e] px-4 py-10 sm:px-6 sm:py-14"><div className="mx-auto max-w-7xl"><div className="mb-6 flex items-center gap-3" data-home-footer-language><span className="text-sm font-bold text-[#a7adb8]">Idioma</span><LanguageSelector placement="top" /></div><div className="grid gap-9 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]"><div><a href="/" className="inline-flex items-center gap-2"><span className="grid h-10 w-10 place-items-center overflow-hidden rounded-[12px] bg-[#f5a623] p-0.5"><img src="/piki-logo-moto.webp" alt="" className="h-full w-full object-contain" width="40" height="40" /></span><span className="font-display text-2xl font-bold tracking-[-.06em] text-[#f5a623]">PIKI</span></a><p className="mt-3 max-w-xs text-sm leading-relaxed text-[#a7adb8]">Tu marketplace local para pedir a domicilio. Catálogo, disponibilidad y condiciones se muestran según cada zona.</p></div><nav aria-label="PIKI" className="space-y-3 text-sm"><h2 className="font-extrabold text-white">PIKI</h2><a className="block text-[#a7adb8] hover:text-white" href="/comida-a-domicilio-xativa">Cómo funciona PIKI</a><a className="block text-[#a7adb8] hover:text-white" href="/noticias">Noticias PIKI</a><a className="block text-[#a7adb8] hover:text-white" href="#restaurantes">Explorar comercios</a></nav><nav aria-label="Ayuda" className="space-y-3 text-sm"><h2 className="font-extrabold text-white">Ayuda</h2><a className="block font-bold text-white hover:underline" href="tel:+34634038662" aria-label="Llamar a Soporte PIKI, 634 038 662">? Ayuda · 634 038 662</a><a className="block text-[#a7adb8] hover:text-white" href="/comida-a-domicilio-xativa">Cómo pedir</a><a className="block text-[#a7adb8] hover:text-white" href="#" onClick={(event) => { event.preventDefault(); window.dispatchEvent(new CustomEvent("piki:open-customer-auth")); }}>Accede a tu cuenta</a></nav><nav aria-label="Trabajo y partners" className="space-y-3 text-sm"><h2 className="font-extrabold text-white">Colabora con PIKI</h2><a className="block text-[#a7adb8] hover:text-white" href="/unete-como-restaurante">Únete como restaurante</a><a className="block text-[#a7adb8] hover:text-white" href="/repartidores">Únete como repartidor</a></nav></div><div className="mt-9 flex flex-col gap-3 border-t border-[#1c1f27] pt-5 text-xs text-[#7d8593] sm:flex-row sm:items-center sm:justify-between"><span>© {new Date().getFullYear()} PIKI</span><nav aria-label="Legal" className="flex flex-wrap gap-x-5 gap-y-2 font-semibold"><a href="/legal/privacidad" className="hover:text-[#f5a623]">Privacidad</a><a href="/legal/terminos" className="hover:text-[#f5a623]">Términos y condiciones</a><a href="/legal/cookies" className="hover:text-[#f5a623]">Cookies</a></nav></div></div></footer>
    </div>
  );
}

type CustomerChatMessage = { id: string; senderRole: string; body: string; createdAt: string };

function OrderChat({ orderId, isAuthenticated, guestToken, onClose }: { orderId: string; isAuthenticated: boolean; guestToken?: string | null; onClose: () => void }) {
  const [body, setBody] = useState("");
  const [guestMessages, setGuestMessages] = useState<CustomerChatMessage[]>([]);
  const [guestLoading, setGuestLoading] = useState(false);
  const [guestError, setGuestError] = useState("");
  const lastGuestIncoming = useRef<string | null>(null);
  const { data: messages = [], isLoading, isError: messagesError } = trpc.order.messages.useQuery({ id: orderId }, { enabled: isAuthenticated, refetchInterval: customerPollingInterval(4_000, { pauseWhenHidden: false }), refetchIntervalInBackground: true, retry: false });
  const send = trpc.order.sendMessage.useMutation({ onSuccess: () => setBody(""), onError: (error) => toast.error("Mensaje no enviado", { description: error.message }) });
  const guestRequest = async (action: "list" | "send", messageBody?: string) => {
    if (!guestToken) return [] as CustomerChatMessage[];
    const response = await fetch(`${API_URL}/api/v1/customer/orders/${encodeURIComponent(orderId)}/messages`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, guestToken, ...(messageBody ? { body: messageBody } : {}) }) });
    if (!response.ok) throw new Error("El chat ya no está disponible para este pedido.");
    const data = await response.json() as { messages?: CustomerChatMessage[]; message?: CustomerChatMessage };
    return action === "send" ? (data.message ? [data.message] : []) : (data.messages || []);
  };
  const refreshGuest = async (notify = false) => {
    try {
      setGuestLoading(true);
      const next = await guestRequest("list");
      const incoming = next.filter((message) => message.senderRole === "rider");
      const newest = incoming.at(-1);
      if (notify && newest && newest.id !== lastGuestIncoming.current) {
        toast.success("Nuevo mensaje de tu rider", { description: newest.body });
        try { await new Audio("/sounds/notification.mp3").play(); } catch { /* autoplay may be blocked */ }
        if ("vibrate" in navigator) navigator.vibrate?.(120);
      }
      if (newest) lastGuestIncoming.current = newest.id;
      setGuestMessages(next); setGuestError("");
    } catch (error) { setGuestError(error instanceof Error ? error.message : "No se pudo actualizar la conversación."); }
    finally { setGuestLoading(false); }
  };
  useEffect(() => {
    if (!guestToken) return;
    void refreshGuest();
    const timer = window.setInterval(() => void refreshGuest(true), 4_000);
    const onRealtime = (event: Event) => {
      const detail = (event as CustomEvent<{ type?: string; payload?: Record<string, unknown> }>).detail;
      if (detail?.type === "order.rider_message" && String(detail.payload?.publicCode || "") === orderId) void refreshGuest(true);
      if (detail?.type === "order.status_changed" && String(detail.payload?.publicCode || "") === orderId && ["delivered", "cancelled"].includes(String(detail.payload?.status))) onClose();
    };
    window.addEventListener("piki:realtime", onRealtime);
    return () => { window.clearInterval(timer); window.removeEventListener("piki:realtime", onRealtime); };
  }, [guestToken, orderId]);
  const visibleMessages = isAuthenticated ? messages : guestMessages;
  const loading = isAuthenticated ? isLoading : guestLoading;
  const error = isAuthenticated ? (messagesError ? "No se pudo actualizar la conversación." : "") : guestError;
  const submitMessage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); const text = body.trim(); if (!text) return;
    if (isAuthenticated) { send.mutate({ id: orderId, body: text }); return; }
    try { const sent = await guestRequest("send", text); setGuestMessages((previous) => [...previous, ...sent]); setBody(""); } catch (caught) { setGuestError(caught instanceof Error ? caught.message : "Mensaje no enviado."); }
  };
  if (!isAuthenticated && !guestToken) return null;
  return <div className="fixed inset-0 z-[95] grid place-items-center bg-[#171715]/55 p-4 backdrop-blur-sm"><section role="dialog" aria-modal="true" aria-label="Chat con el rider" className="flex max-h-[78vh] w-full max-w-md flex-col overflow-hidden rounded-[1.75rem] border border-[#23262e] bg-[#0b0d12] shadow-2xl"><div className="flex items-center justify-between border-b border-[#23262e] bg-[#12141a] p-4 text-white"><div className="flex items-center gap-2"><MessageCircle className="h-4 w-4" /><div><p className="text-sm font-extrabold">Chat con tu rider</p><p className="text-xs text-[#a7adb8]">Mensajes privados mientras el pedido está en reparto.</p></div></div><button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full border border-[#2c2f36] bg-[#171a20] text-white" aria-label="Cerrar chat"><X className="h-4 w-4" /></button></div><div className="p-4"><div className="mt-3 max-h-64 space-y-2 overflow-y-auto rounded-2xl bg-[#12141a] p-3">{error ? <p role="alert" className="text-xs text-[#ff7a59]">{error}</p> : loading ? <p className="text-xs text-[#a7adb8]">Cargando conversación…</p> : visibleMessages.length ? visibleMessages.map((message) => <div key={message.id} className={`max-w-[85%] rounded-2xl px-3 py-2.5 text-sm shadow-sm ${message.senderRole === "customer" ? "ml-auto rounded-br-sm bg-[#2a2110]" : "mr-auto rounded-bl-sm bg-[#171a20] text-white"}`}><p>{message.body}</p><span className="mt-1 block text-[10px] text-[#a7adb8]">{new Date(message.createdAt).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}</span></div>) : <p className="text-xs text-[#a7adb8]">Todavía no hay mensajes.</p>}</div><form className="mt-3 flex gap-2" onSubmit={submitMessage}><input value={body} onChange={(event) => setBody(event.target.value)} maxLength={500} placeholder="Escribe un mensaje al rider…" className="min-w-0 flex-1 rounded-xl border border-[#2c2f36] bg-[#171a20] px-3 py-2 text-xs text-white outline-none placeholder:text-[#7d8593] focus:border-[#f5a623]" disabled={send.isPending || guestLoading} /><button className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#171715] text-white disabled:opacity-50" disabled={!body.trim() || send.isPending || guestLoading} aria-label="Enviar mensaje"><MessageCircle className="h-4 w-4" /></button></form></div></section></div>;
}
