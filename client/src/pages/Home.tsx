import { trpc } from "@/lib/trpc";
import AccountHub from "@/components/AccountHub";
import { CustomerAccountIdentity } from "@/components/CustomerAccountIdentity";
import { CustomerLiveTracking, type CustomerTrackingView } from "@/components/CustomerLiveTracking";
import { latestRiderTracking } from "@shared/customerRiderIdentity";
import { ProductCustomizer } from "@/components/ProductCustomizer";
import { ProductAllergens } from "@/components/ProductAllergens";
import { KazokuPartners, AnnouncementDetail, InformationalCatalogueLinks } from "@/components/KazokuPartners";
import { MunicipalityCombobox } from "@/components/MunicipalityCombobox";
import { belongsToMunicipality, expansionLocality, loadOfficialMunicipalities, resolveMunicipality, restaurantMunicipality, structuredMunicipality, usableDeliverySuggestion, type LocationSuggestion, type Municipality } from "@/lib/municipalities";
import { loadPartnerInformation, partnerCatalogueLocalities, visibleAnnouncements } from "@/lib/customerAnnouncements";
import { addBasketItem, basketQuoteInput, basketSubtotalCents, changeBasketQuantity, emptyBasket, reconcileBasket, selectionsAreValid, type CustomerBasket } from "@/lib/customerBasket";
import { checkoutMatchesQuote, quoteReadyForCheckout, validCanonicalQuote } from "@shared/customerQuote";
import { useCustomerOrderQuote } from "@/hooks/useCustomerOrderQuote";
import { customerChatAvailable } from "@shared/customerChat";
import { RestaurantInfoModal } from "@/components/RestaurantInfoModal";
import { isMenuItemOrderable, selectedOptionNames, selectionKey } from "@/lib/menu";
import { InstallAppBanner } from "@/components/InstallAppBanner";
import { MapView } from "@/components/Map";
import CustomerNotificationCenter from "@/components/CustomerNotificationCenter";
import { PikiSplash } from "@/components/PikiSplash";
import CodCardGuarantee from "@/components/CodCardGuarantee";
import AvailabilityBanner from "@/components/AvailabilityBanner";
import { PostOrderClub } from "@/components/PostOrderClub";
import { CheckoutBreakdown } from "@/components/CheckoutBreakdown";
import { WeatherBanner } from "@/components/WeatherBanner";
import { CheckoutSoundControl } from "@/components/CheckoutSoundControl";
import { useCheckoutJingle } from "@/hooks/useCheckoutJingle";
import { useIsMutating, useQuery } from "@tanstack/react-query";
import { getMutationKey } from "@trpc/react-query";
import { PikiPassBanner } from "@/components/PikiPassBanner";
import { LanguageSelector } from "@/components/LanguageSelector";
import { activePromotionCampaigns } from "@/lib/promotions";
import { customerPollingInterval, isAbortError } from "@/lib/polling";
import SeasonBanner, { usePikiSeason } from "@/components/SeasonBanner";
import { isRecentActiveCustomerOrder } from "@/lib/orderVisibility";
import { COD_UNAVAILABLE_MESSAGE, checkoutPaymentMessage, checkoutResponseAction, hasApprovedCashWithoutCard, hasPersistedCustomerOrderId, hasVerifiedPayment, isCustomerCheckoutMethodEnabled } from "@/lib/checkoutSafety";
import { customerOrderCanTrackFulfillment, customerOrderPayment, customerOrderTrackingMessage, customerOrderTrackingStage, type CustomerOrderPayment, type TrackingStage } from "@/lib/customerOrderTracking";
import { useAuth } from "@/_core/hooks/useAuth";
import { customerAllowedPaymentMethods, customerCashWithoutCardAvailable, selectCustomerPaymentMethod } from "@/lib/customerPaymentMethods";
import { displayShortOrderNumber } from "@shared/orderReference";
import QRCode from "qrcode";
import type { MenuItem, ModifierSelection, Restaurant } from "../../../server/catalog";
import { getRestaurantUnavailableLabel, isRestaurantOrderable } from "@shared/catalogAvailability";
import { catalogueBrowseFilter, catalogueFounderPriority, filterCatalogue, publishedCatalogueLocalities } from "@shared/catalogGeography";
import { isCustomerVisibleRestaurant } from "@/lib/customerCatalogPolicy";
import {
  ArrowLeft,
  Heart,
  ArrowRight,
  Bike,
  Banknote,
  Boxes,
  BriefcaseBusiness,
  Check,
  ChevronDown,
  ChevronRight,
  Clock3,
  Coffee,
  Copy,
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
  PackageCheck,
  Pizza,
  Pill,
  PawPrint,
  Plus,
  Salad,
  Search,
  Share2,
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
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

type CustomizingProduct = { restaurant: Restaurant; item: MenuItem };
type TrackingOrder = CustomerOrderPayment & { id: string; shortOrderNumber?: string | null; restaurant: string; eta: string; stage: TrackingStage; totalCents?: number };

const categories = [
  { label: "Todos", icon: Sparkles, hue: "bg-[#ffe9df] text-[#bd4f2e]" },
  { label: "Supermercados", icon: ShoppingBasket, hue: "bg-[#e5f1df] text-[#3e733c]" },
  { label: "Farmacias", icon: Pill, hue: "bg-[#e2f0f4] text-[#246175]" },
  { label: "Parafarmacia y bienestar", icon: Pill, hue: "bg-[#e2f0f4] text-[#246175]" },
  { label: "Alimentación y frescos", icon: ShoppingBasket, hue: "bg-[#e5f1df] text-[#3e733c]" },
  { label: "Panadería y pastelería", icon: Coffee, hue: "bg-[#f6ead4] text-[#9a692b]" },
  { label: "Fruterías y carnicerías", icon: ShoppingBasket, hue: "bg-[#ffe9df] text-[#bd4f2e]" },
  { label: "Moda y calzado", icon: Store, hue: "bg-[#f3e4ef] text-[#8b4d79]" },
  { label: "Informática y electrónica", icon: Store, hue: "bg-[#e5e9ec] text-[#3e5364]" },
  { label: "Hogar y decoración", icon: HomeIcon, hue: "bg-[#f4e8d5] text-[#8a5a28]" },
  { label: "Floristería y jardinería", icon: Store, hue: "bg-[#e1f0dd] text-[#4f753c]" },
  { label: "Ópticas y salud", icon: Pill, hue: "bg-[#dcebef] text-[#245866]" },
  { label: "Servicios locales", icon: BriefcaseBusiness, hue: "bg-[#e5e9ec] text-[#3e5364]" },
  { label: "Ferretería y hogar", icon: Hammer, hue: "bg-[#f4e8d5] text-[#8a5a28]" },
  { label: "Mascotas", icon: PawPrint, hue: "bg-[#f3e4ef] text-[#8b4d79]" },
  { label: "Deporte", icon: Dumbbell, hue: "bg-[#e8e4f4] text-[#5c4b91]" },
  { label: "B2B y logística", icon: BriefcaseBusiness, hue: "bg-[#e5e9ec] text-[#3e5364]" },
  { label: "Paquetería", icon: Boxes, hue: "bg-[#f0e7db] text-[#78583c]" },
  { label: "Mediterránea", icon: Utensils, hue: "bg-[#e6f0df] text-[#3a633d]" },
  { label: "Hamburguesas", icon: Flame, hue: "bg-[#ffe8cf] text-[#a44b24]" },
  { label: "Pizza", icon: Pizza, hue: "bg-[#fae0de] text-[#a44639]" },
  { label: "Vegana", icon: Leaf, hue: "bg-[#e1f0dd] text-[#4f753c]" },
  { label: "Japonesa", icon: Salad, hue: "bg-[#dcebef] text-[#245866]" },
  { label: "Desayuno", icon: Coffee, hue: "bg-[#f6ead4] text-[#9a692b]" },
];

const money = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });
const API_URL = (import.meta.env.VITE_API_URL ?? "https://api.pikidelivery.com").replace(/\/$/, "");
const MAX_ACCEPTABLE_GPS_ACCURACY_METERS = 100;
const GPS_RETRY_COUNT = 3;

// Campaña de lanzamiento. El servidor sigue siendo quien valida el cupón al cotizar:
// este bloque solo controla el texto del banner. Rellena `endsAt` (ISO 8601) para que
// el banner desaparezca solo al terminar la campaña.
const LAUNCH_PROMO = {
  enabled: true,
  code: "PIKI5",
  endsAt: null as string | null,
  headline: "¡SEMANA DE LANZAMIENTO!",
  offer: "Envío GRATIS (desde 12 €) + 5 € de descuento en tu 1er pedido (mín. 15 €)",
};
const COUPON_PATTERN = /^[A-Za-z0-9_-]{3,32}$/;
const REFERRAL_STORAGE_KEY = "piki-referral-code";
const PROMO_DISMISS_KEY = "piki-launch-promo-dismissed";

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function composeDeliveryAddress(street: string, portal: string, floor: string, door: string) {
  const cleanStreet = street.trim();
  const cleanPortal = portal.trim();
  const hasPortalAlready = Boolean(cleanPortal && new RegExp(`(?:^|\\D)${cleanPortal.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\\\$&")}(?:\\D|$)`, "i").test(cleanStreet));
  const parts = [cleanPortal && !hasPortalAlready ? `portal ${cleanPortal}` : "", floor.trim() ? `planta ${floor.trim()}` : "", door.trim() ? `puerta ${door.trim()}` : ""].filter(Boolean);
  return parts.length ? `${street.trim()} · ${parts.join(", ")}` : street.trim();
}

function parseAddressDetails(value: string) {
  const text = value.trim();
  const detailStart = text.search(/\b(?:piso|planta|puerta|portal|n[ºo°]?\.?\s*\d)/i);
  const beforeDetails = detailStart >= 0 ? text.slice(0, detailStart) : text;
  const portal = text.match(/\b(?:portal|n[ºo°]?|número|numero)\s*[:.#-]?\s*([\w-]+)/i)?.[1]
    ?? beforeDetails.match(/(?:^|\s)(\d{1,4})(?:\s*[-/]\s*[A-Za-z])?(?=\s*(?:,|$))/)?.[1]
    ?? "";
  const floor = text.match(/\b(?:piso|planta)\s*[:.-]?\s*([\wªº-]+)/i)?.[1] ?? "";
  const door = text.match(/\b(?:puerta|pta\.?|letra)\s*[:.-]?\s*([\w-]+)/i)?.[1] ?? "";
  return { portal, floor, door };
}

function addressZone(value: string) {
  const postalCode = value.match(/\b\d{5}\b/)?.[0];
  const locality = value.replace(/\b\d{5}\b/g, "").split(",").at(-1)?.trim().replace(/\s*·.*$/, "") || undefined;
  return { postalCode, locality: locality && locality.length >= 2 ? locality : undefined };
}

function restaurantUnavailableMessage(restaurant: Restaurant) {
  return getRestaurantUnavailableLabel(restaurant);
}

function publishedHoursLabel(restaurant: Restaurant): string | null {
  const openingHours = restaurant.partnerProfile?.openingHours;
  if (!openingHours) return null;

  const dayAliases = [
    ["domingo", "sunday"], ["lunes", "monday"], ["martes", "tuesday"],
    ["miercoles", "wednesday"], ["jueves", "thursday"], ["viernes", "friday"],
    ["sabado", "saturday"],
  ];
  const normalize = (value: string) => value.toLocaleLowerCase("es-ES").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const aliases = dayAliases[new Date().getDay()];
  const day = Object.entries(openingHours).find(([key]) => aliases.includes(normalize(key)))?.[1];
  if (!day) return null;
  if (day.closed) return "Cerrado hoy";

  const nestedSlots = [day.morning, day.afternoon, day.evening].filter((slot) => slot !== undefined);
  const slots = nestedSlots.length ? nestedSlots : [day];
  const ranges = slots.flatMap((slot) => !slot.closed && typeof slot.open === "string" && typeof slot.close === "string" ? [`${slot.open}–${slot.close}`] : []);
  return ranges.length ? `Horario hoy · ${ranges.join(" · ")}` : null;
}

function nextOpeningSlots(restaurant: Restaurant) {
  const hours = restaurant.partnerProfile?.openingHours;
  if (!hours) return [] as Array<{ value: string; label: string }>;
  const names = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
  const slots: Array<{ value: string; label: string }> = [];
  for (let offset = 0; offset < 8 && slots.length < 6; offset += 1) {
    const date = new Date(); date.setHours(0, 0, 0, 0); date.setDate(date.getDate() + offset);
    const day = Object.entries(hours).find(([key]) => key.toLocaleLowerCase("es-ES") === names[date.getDay()])?.[1];
    if (!day) continue;
    const ranges = [day.morning, day.afternoon, day.evening, day].filter((slot, index, all) => slot && !slot.closed && slot.open && slot.close && all.indexOf(slot) === index);
    for (const range of ranges) {
      if (!range?.open || !range.close) continue;
      const value = new Date(date.getFullYear(), date.getMonth(), date.getDate(), Number(range.open.slice(0, 2)), Number(range.open.slice(3, 5))).toISOString();
      if (new Date(value).getTime() <= Date.now() + 30 * 60_000) continue;
      slots.push({ value, label: `${date.toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" })} · ${range.open}–${range.close}` });
      if (slots.length >= 6) break;
    }
  }
  return slots;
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
        if (Number.isFinite(position.coords.accuracy) && position.coords.accuracy <= MAX_ACCEPTABLE_GPS_ACCURACY_METERS) {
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

function SectionTitle({ eyebrow, title, action }: { eyebrow?: string; title: string; action?: string }) {
  return (
    <div className="mb-5 flex items-end justify-between gap-4">
      <div>
        {eyebrow && <p className="mb-1 text-xs font-bold uppercase tracking-[0.18em] text-[#dc5c35]">{eyebrow}</p>}
        <h2 className="font-display text-3xl font-semibold tracking-[-0.04em] text-[#171715] sm:text-4xl">{title}</h2>
      </div>
      {action && (
        <button className="group hidden items-center gap-1 text-sm font-bold text-[#171715] sm:flex" onClick={() => document.getElementById("restaurantes")?.scrollIntoView({ behavior: "smooth" })}>
          {action} <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
        </button>
      )}
    </div>
  );
}

function LaunchPromoBar({ paymentLabel, onUseCode, onDismiss }: { paymentLabel: string; onUseCode: () => void; onDismiss: () => void }) {
  return (
    <div role="region" aria-label="Oferta de lanzamiento" className="relative bg-[#FFD72E] px-10 py-2.5 text-center text-[13px] font-extrabold leading-snug text-[#171715] sm:px-12 sm:text-sm">
      <span>{LAUNCH_PROMO.headline} {LAUNCH_PROMO.offer} con el código </span>
      <button type="button" onClick={onUseCode} aria-label={`Copiar y aplicar el código ${LAUNCH_PROMO.code}`} className="mx-0.5 inline-flex items-center gap-1 rounded-lg bg-[#171715] px-2.5 py-0.5 text-[#FFD72E] transition hover:bg-black active:scale-95">
        {LAUNCH_PROMO.code}<Copy className="h-3 w-3" />
      </button>
      <span> · Paga con {paymentLabel}</span>
      <button type="button" onClick={onDismiss} aria-label="Cerrar oferta" className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full transition hover:bg-black/10 sm:right-4">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

function QuantityControl({ quantity, onChange }: { quantity: number; onChange: (quantity: number) => void }) {
  return (
    <div className="flex items-center gap-1 rounded-full border border-[#e7ddd1] bg-white p-1 shadow-sm">
      <button aria-label="Restar unidad" onClick={() => onChange(quantity - 1)} className="grid h-7 w-7 place-items-center rounded-full text-[#526056] transition hover:bg-[#f5efe7] active:scale-95">
        <Minus className="h-3.5 w-3.5" />
      </button>
      <span className="min-w-4 text-center text-sm font-bold">{quantity}</span>
      <button aria-label="Sumar unidad" onClick={() => onChange(quantity + 1)} className="grid h-7 w-7 place-items-center rounded-full bg-[#FFD72E] text-white transition hover:bg-[#E8C600] active:scale-95">
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

function RestaurantCard({ restaurant, onOpen }: { restaurant: Restaurant; onOpen: (restaurant: Restaurant) => void }) {
  const orderable = isRestaurantOrderable(restaurant);
  const localDirectory = restaurant.listingType === "local_directory";
  const clickable = true; // Every published record has an informational detail.
  const unavailableMessage = restaurantUnavailableMessage(restaurant);
  const hasRating = typeof restaurant.rating === "number" && Number.isFinite(restaurant.rating);
  const hasDeliveryDetails = orderable && Boolean(restaurant.eta);
  const schedule = publishedHoursLabel(restaurant);

  const content = (
    <>
      <div className="relative h-40 overflow-hidden bg-[#f1ebe2] sm:h-44">
        {restaurant.image ? (
          <img src={restaurant.image} alt={`Productos de ${restaurant.name}`} className={`h-full w-full object-cover transition duration-500 ${orderable ? "group-hover:scale-105" : ""}`} />
        ) : (
          <div className="h-full w-full bg-[radial-gradient(circle_at_top_left,#fff8d6,transparent_48%),linear-gradient(135deg,#e7e0d6,#f8f4ed)]" aria-hidden="true" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-black/0 to-transparent" />
        {(restaurant.goldenFounder || restaurant.goldFounder) ? (
          <span className="absolute left-3 top-3 rounded-full bg-[#FFD72E] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.13em] text-[#171715] shadow-sm">Golden Fundador</span>
        ) : localDirectory ? (
          <span className="absolute left-3 top-3 rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.13em] text-[#52656d] shadow-sm">Comercio local</span>
        ) : !orderable ? (
          <span className="absolute left-3 top-3 rounded-full bg-[#fff7ed] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.13em] text-[#bd4f2e] shadow-sm">{unavailableMessage}</span>
        ) : restaurant.promoted ? (
          <span className="absolute left-3 top-3 rounded-full bg-[#fff7ed] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.13em] text-[#bd4f2e] shadow-sm">Favorito local</span>
        ) : null}
        {hasRating && (
          <div className="absolute bottom-3 right-3 flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-xs font-bold text-[#171715] shadow-sm"><Star className="h-3.5 w-3.5 fill-[#f5aa31] text-[#f5aa31]" /> {restaurant.rating!.toFixed(1)} {typeof restaurant.reviews === "number" && <span className="font-medium text-[#6a746b]">({restaurant.reviews})</span>}</div>
        )}
        <div className="absolute -bottom-6 left-4 grid h-12 w-12 place-items-center overflow-hidden rounded-2xl border-2 border-white bg-[#FFD72E] text-sm font-black text-[#171715] shadow-[0_6px_14px_rgba(23,23,21,.16)]">
          {restaurant.logoUrl ? <img src={restaurant.logoUrl} alt={`Logo de ${restaurant.name}`} className="h-full w-full bg-white object-contain p-1" /> : <img src="/piki-mascot-192.png" alt="PIKI" className="h-9 w-9 object-contain" />}
        </div>
      </div>
      <div className="p-4 pt-8">
        <div className="mb-2 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base font-extrabold tracking-[-0.02em] text-[#171715]">{restaurant.name}</h3>
            {(restaurant.goldenFounder || restaurant.goldFounder) && <p className="mt-0.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#9a7417]">Partner Gold fundador de PIKI</p>}
            {(restaurant.category || restaurant.cuisine) && <p className="mt-0.5 text-sm text-[#657066]">{restaurant.category || restaurant.cuisine}</p>}
          </div>
          {orderable ? <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-[#859087] transition-transform group-hover:translate-x-1" /> : <span className="mt-1 shrink-0 text-[10px] font-extrabold uppercase tracking-[0.12em] text-[#a15d43]">{localDirectory ? "Solicitar en PIKI" : unavailableMessage}</span>}
        </div>
        {schedule && <p className="mb-3 flex items-center gap-1.5 text-xs font-semibold text-[#57665c]"><Clock3 className="h-3.5 w-3.5 shrink-0 text-[#dc5c35]" /> <span className="truncate">{schedule}</span></p>}
        {hasDeliveryDetails && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-[#efe8df] pt-3 text-xs font-semibold text-[#506056]">
            {restaurant.eta && <span className="flex items-center gap-1"><Bike className="h-3.5 w-3.5 text-[#dc5c35]" /> {restaurant.eta}</span>}
          </div>
        )}
        {orderable && <span className="mt-3 inline-flex rounded-full bg-[#171715] px-4 py-1.5 text-xs font-extrabold text-white">Ver carta</span>}
      </div>
    </>
  );

  return (
    <article className={`card-lift group relative overflow-hidden rounded-[1.55rem] border border-[#eee4da] bg-white shadow-[0_5px_16px_rgba(55,45,35,.05)] ${orderable ? "" : "opacity-90"}`}>
      <img className="piki-season-card-badge" src="/season/christmas-bee-badge.png" alt="" aria-hidden="true" width={72} height={72} loading="lazy" decoding="async" />
      {clickable ? (
        <button className="block w-full text-left" onClick={() => onOpen(restaurant)}>
          {content}
        </button>
      ) : (
        <div aria-disabled="true" aria-label={`${restaurant.name}. ${localDirectory ? "Compra asistida por PIKI" : unavailableMessage}`}>
          {content}
        </div>
      )}
      {clickable && <button onClick={() => { const key = "piki-favorites"; const saved = JSON.parse(localStorage.getItem(key) || "[]") as string[]; const next = saved.includes(restaurant.id) ? saved.filter((id) => id !== restaurant.id) : [...saved, restaurant.id]; localStorage.setItem(key, JSON.stringify(next)); toast.success(next.includes(restaurant.id) ? "Guardado en favoritos" : "Eliminado de favoritos"); }} aria-label="Guardar restaurante" className="absolute right-3 top-3 z-10 grid h-9 w-9 place-items-center rounded-full bg-white/95 text-[#d95737] shadow-sm transition hover:scale-105"><Heart className="h-4 w-4" /></button>}
    </article>
  );
}

export default function Home() {
  const { user, isAuthenticated } = useAuth();
  const season = usePikiSeason();
  const [category, setCategory] = useState("Todos");
  const [search, setSearch] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [selectedRestaurant, setSelectedRestaurant] = useState<Restaurant | null>(null);
  const [scheduledFor, setScheduledFor] = useState<string | null>(null);
  const [restaurantInfoOpen, setRestaurantInfoOpen] = useState(false);
  const [basket, setBasket] = useState<CustomerBasket>(emptyBasket);
  const cartRestaurant = basket.restaurant;
  const cart = basket.lines;
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "stripe" | "bizum" | "bizum_manual">("stripe");
  const [globalCashPaymentsEnabled, setGlobalCashPaymentsEnabled] = useState(false);
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);
  const [promoDismissed, setPromoDismissed] = useState(() => {
    try { return sessionStorage.getItem(PROMO_DISMISS_KEY) === "1"; } catch { return false; }
  });
  const [requestedOrderId, setRequestedOrderId] = useState<string | null>(null);
  const [checkoutReturnOrderId, setCheckoutReturnOrderId] = useState<string | null>(null);
  const [deliveryNote, setDeliveryNote] = useState("");
  const [addressOpen, setAddressOpen] = useState(false);
  const [address, setAddress] = useState("Carrer de Montcada, Xàtiva");
  const [addressDraft, setAddressDraft] = useState(address);
  const [addressPortal, setAddressPortal] = useState("");
  const [addressFloor, setAddressFloor] = useState("");
  const [addressDoor, setAddressDoor] = useState("");
  const [addressPostalCode, setAddressPostalCode] = useState("");
  const [addressLocality, setAddressLocality] = useState("");
  const [deliveryMunicipality, setDeliveryMunicipality] = useState<Municipality | null>(null);
  const [draftMunicipality, setDraftMunicipality] = useState<Municipality | null>(null);
  const pendingMunicipality = useRef<Municipality | null>(null);
  const [officialMunicipalities, setOfficialMunicipalities] = useState<Municipality[]>([]);
  const [localityContextError, setLocalityContextError] = useState("");
  const [deliveryLocation, setDeliveryLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const [draftDeliveryLocation, setDraftDeliveryLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [deviceLocationBusy, setDeviceLocationBusy] = useState(false);
  const [addressResolving, setAddressResolving] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [locationSuggestions, setLocationSuggestions] = useState<LocationSuggestion[]>([]);
  const [locationsLoading, setLocationsLoading] = useState(false);
  const [tracking, setTracking] = useState<TrackingOrder | null>(null);
  const [trackingDismissedOrderId, setTrackingDismissedOrderId] = useState<string | null>(null);
  const [customizing, setCustomizing] = useState<CustomizingProduct | null>(null);
  const [browseMunicipality, setBrowseMunicipality] = useState<Municipality | null>(null);
  const [selectedAnnouncementSlug, setSelectedAnnouncementSlug] = useState<string | null>(null);
  const browseLocality = browseMunicipality?.name ?? null;
  const currentMunicipality = useMemo(() => {
    const raw = browseMunicipality || deliveryMunicipality;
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

  // Enlaces compartidos: ?coupon=PIKI5 (o ?cupon= / ?promo=) precarga el cupón y
  // ?ref=CODIGO guarda el código de invitación hasta que la persona se registre.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const couponParam = (params.get("coupon") || params.get("cupon") || params.get("promo") || "").trim();
    if (couponParam && COUPON_PATTERN.test(couponParam)) {
      const code = couponParam.toUpperCase();
      setCouponInput(code);
      setAppliedCoupon(code);
      toast(`Cupón ${code} añadido`, { description: "Lo comprobaremos al cotizar tu pedido." });
    }
    const refParam = (params.get("ref") || "").trim();
    if (refParam && COUPON_PATTERN.test(refParam)) {
      try { localStorage.setItem(REFERRAL_STORAGE_KEY, refParam); } catch { /* almacenamiento no disponible */ }
      window.dispatchEvent(new CustomEvent("piki:referral-code", { detail: { code: refParam } }));
      toast("Te han invitado a PIKI", { description: "Regístrate y completa tu primer pedido para activar la invitación." });
    }
  }, []);
  useEffect(() => {
    const active = cart.length > 0 || checkoutOpen;
    window.dispatchEvent(new CustomEvent("piki-sensitive-activity", { detail: { active } }));
    return () => { window.dispatchEvent(new CustomEvent("piki-sensitive-activity", { detail: { active: false } })); };
  }, [cart.length, checkoutOpen]);
  // AccountHub owns a different useAuth instance. Observe logout globally too.
  const loggingOut = useIsMutating({ mutationKey: getMutationKey(trpc.auth.logout) }) > 0;
  const checkoutJingle = useCheckoutJingle({
    active: checkoutOpen && isAuthenticated && !loggingOut,
    authenticated: isAuthenticated && !loggingOut,
  });

  const catalogInput = useMemo(() => {
    return {
      category: category === "Todos" ? undefined : category,
      query: search.trim() || undefined,
      ...catalogueBrowseFilter(address, browseLocality, deliveryMunicipality),
    };
  }, [category, search, address, browseLocality, deliveryMunicipality]);
  // Opening/closing transitions happen even without a catalogue mutation.
  // Revalidate with the server instead of calculating business hours locally.
  // Browsing includes informational/small localities, never inferred coverage.
  const { data: publishedRestaurants, dataUpdatedAt: catalogUpdatedAt, isLoading, isError: catalogError, refetch: refetchCatalogue } = trpc.catalog.list.useQuery({}, {
    // Canonical public availability stays on a 30-second foreground cadence.
    // React Query coalesces this key with SSE invalidations.
    refetchInterval: customerPollingInterval(30_000),
    refetchOnWindowFocus: true,
    refetchIntervalInBackground: false,
    retry: false,
  });
  const partnerInformationQuery = useQuery({
    queryKey: ["public-partner-information", API_URL],
    queryFn: ({ signal }) => loadPartnerInformation(API_URL, signal),
    refetchInterval: customerPollingInterval(30_000), refetchOnWindowFocus: true,
    refetchIntervalInBackground: false, retry: false,
  });
  const partnerInformation = partnerInformationQuery.isError ? [] : partnerInformationQuery.data || [];
  const currentInformation = visibleAnnouncements(publishedRestaurants || [], null, "", undefined, partnerInformation);
  const selectedAnnouncement = currentInformation.find(a => a.slug === selectedAnnouncementSlug);
  const catalogueLocalities = useMemo(() => partnerCatalogueLocalities(
    publishedCatalogueLocalities((publishedRestaurants ?? []).filter(isCustomerVisibleRestaurant)), currentInformation,
  ), [publishedRestaurants, currentInformation]);
  useEffect(() => {
    if (!publishedRestaurants?.length) return;
    let active = true;
    // Legacy API rows lack municipality codes; lazy official data resolves
    // namesakes safely, without ever adding municipality-centre coordinates.
    void loadOfficialMunicipalities().then(items => { if (active) setOfficialMunicipalities(items); });
    return () => { active = false; };
  }, [Boolean(publishedRestaurants?.length)]);
  const municipalityOptions = useMemo(() => [...(publishedRestaurants || []).filter(isCustomerVisibleRestaurant).map(r => {
    const place = restaurantMunicipality(r);
    return place ? resolveMunicipality(officialMunicipalities, place.code || place.name, r.provinceCode || r.postalCode?.slice(0, 2) || place.province) || place : null;
  }).filter((p): p is Municipality => p !== null), ...partnerInformation.map(a => resolveMunicipality(officialMunicipalities, a.municipality.name, a.municipality.province) || a.municipality)], [publishedRestaurants, officialMunicipalities, partnerInformation]);
  const announcements = localityContextError ? [] : visibleAnnouncements(publishedRestaurants || [], currentMunicipality, search, category, partnerInformation);
  const restaurants = useMemo(() => catalogError || localityContextError ? [] : publishedRestaurants ? filterCatalogue(publishedRestaurants.filter(isCustomerVisibleRestaurant), currentMunicipality ? { ...catalogInput, locality: undefined, postalCode: undefined } : catalogInput).filter(r => !currentMunicipality || belongsToMunicipality(r, currentMunicipality, officialMunicipalities)) : undefined, [publishedRestaurants, catalogInput, catalogError, currentMunicipality, officialMunicipalities, localityContextError]);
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
  const checkoutMutation = trpc.order.checkout.useMutation({
    // Hook-level callbacks also run if per-call callbacks are detached on unmount.
    // Stop BEFORE the per-call success handler can open Stripe or tracking.
    onSuccess: checkoutJingle.stopPending,
    onError: checkoutJingle.stopPending,
    onSettled: checkoutJingle.stopPending,
  });
  const tipCheckoutMutation = trpc.order.tipCheckout.useMutation({ onSuccess: ({ checkoutUrl }) => { window.location.assign(checkoutUrl); }, onError: (error) => toast.error("No se pudo iniciar la propina", { description: error.message }) });
  const savedDeliveryAddress = trpc.customer.deliveryAddress.get.useQuery(undefined, { enabled: isAuthenticated, retry: false, refetchOnWindowFocus: false });
  const { data: accountOrders = [] } = trpc.customer.orders.list.useQuery(undefined, { enabled: isAuthenticated, refetchInterval: customerPollingInterval(10_000, { pauseWhenHidden: false }), refetchIntervalInBackground: true, retry: false });
  const recentActiveOrders = useMemo(() => accountOrders.filter((order) => isRecentActiveCustomerOrder(order)), [accountOrders]);
  const saveDeliveryAddress = trpc.customer.deliveryAddress.save.useMutation({
    onSuccess: (saved) => {
      if (saved.address) { setAddress(saved.address); setAddressDraft(saved.address); }
      setDeliveryMunicipality(pendingMunicipality.current);
      setDeliveryLocation(saved.deliveryLocation); setAddressOpen(false);
      void savedDeliveryAddress.refetch();
      toast.success("Dirección guardada", { description: "La usaremos en tus próximos envíos hasta que decidas cambiarla." });
    },
    onError: (error) => toast.error("No se pudo guardar la dirección", { description: error.message || "Inténtalo de nuevo." }),
  });
  const trackingInput = useMemo(() => ({ id: requestedOrderId ?? tracking?.id ?? "" }), [requestedOrderId, tracking?.id]);
  // Delivery state, rider GPS and credentials are critical while an order is
  // active, so they do not pause in a hidden tab; failures still back off.
  const orderTrackingQuery = trpc.order.get.useQuery(trackingInput, { enabled: Boolean(trackingInput.id) && isAuthenticated, refetchInterval: customerPollingInterval(3_000, { pauseWhenHidden: false }), refetchIntervalInBackground: true, retry: false });
  const customerTracking = trpc.order.customerTracking.useQuery(trackingInput, { enabled: Boolean(tracking) && isAuthenticated, refetchInterval: customerPollingInterval(5_000, { pauseWhenHidden: false }), refetchIntervalInBackground: true, retry: false });
  const liveTracking = !orderTrackingQuery.isError && isAuthenticated && orderTrackingQuery.data?.id === trackingInput.id ? orderTrackingQuery.data : undefined;
  const riderTracking = isAuthenticated && !orderTrackingQuery.isError && !customerTracking.isError
    ? latestRiderTracking<CustomerTrackingView>(liveTracking, orderTrackingQuery.dataUpdatedAt, customerTracking.data, customerTracking.dataUpdatedAt)
    : null;
  const trackingTotalCents = tracking?.totalCents ?? liveTracking?.totalCents;
  const isCheckoutReturn = Boolean(checkoutReturnOrderId && (tracking?.id === checkoutReturnOrderId || requestedOrderId === checkoutReturnOrderId));
  // Missing canonical paymentState is unknown, not paid.
  const returnPaymentState = liveTracking?.id === checkoutReturnOrderId ? liveTracking.paymentState : undefined;
  const returnPaymentMessage = checkoutPaymentMessage(returnPaymentState);
  const visibleTrackingReference = displayShortOrderNumber(liveTracking?.shortOrderNumber ?? tracking?.shortOrderNumber);
  const [selectedTipCents, setSelectedTipCents] = useState<number | null>(null);
  const menuSections = useMemo(() => {
    const sections = new Map<string, MenuItem[]>();
    for (const item of selectedRestaurant?.menu ?? []) {
      const label = item.category?.trim() || "Carta";
      const current = sections.get(label) ?? [];
      current.push(item);
      sections.set(label, current);
    }
    return Array.from(sections.entries()).map(([label, items]) => ({ label, items }));
  }, [selectedRestaurant?.menu]);
  useEffect(() => {
    if (!restaurants) return;

    // The catalogue list contains each public menu. Keep the open detail and
    // customizer bound to its refreshed restaurant instead of retaining an
    // object captured before a partner changed a product or availability.
    if (selectedRestaurant) {
      const refreshed = restaurants.find((restaurant) => restaurant.id === selectedRestaurant.id);
      if (!refreshed) {
        setSelectedRestaurant(null);
        setRestaurantInfoOpen(false);
      } else if (refreshed !== selectedRestaurant) {
        setSelectedRestaurant(refreshed);
      }
    }
    setCustomizing((current) => {
      if (!current) return current;
      const restaurant = restaurants.find((candidate) => candidate.id === current.restaurant.id);
      const item = restaurant?.menu.find((candidate) => candidate.id === current.item.id);
      return restaurant && isMenuItemOrderable(item) && isRestaurantOrderable(restaurant)
        ? { restaurant, item }
        : null;
    });
  }, [restaurants, selectedRestaurant, catalogInput]);
  useEffect(() => {
    if (publishedRestaurants) setBasket(current => reconcileBasket(current, publishedRestaurants));
  }, [publishedRestaurants]);
  useEffect(() => {
    const saved = savedDeliveryAddress.data;
    if (!saved?.saved || !saved.address || !saved.deliveryLocation) return;
    setAddress(saved.address); setAddressDraft(saved.address); setDeliveryLocation(saved.deliveryLocation);
    // The saved-address contract carries a point/label, not municipality fields.
    // Recover structured geography from the verified point, never display_name.
    const controller = new AbortController();
    setDeliveryMunicipality(null);
    void fetch(`${API_URL}/api/v1/locations/reverse?latitude=${saved.deliveryLocation.latitude}&longitude=${saved.deliveryLocation.longitude}`, { signal: controller.signal }).then(response => response.ok ? response.json() : null).then(payload => {
      if (!controller.signal.aborted && payload) setDeliveryMunicipality(structuredMunicipality(payload));
    }).catch(() => undefined);
    return () => controller.abort();
  }, [savedDeliveryAddress.data]);

  const openAddressDialog = () => { const zone = addressZone(address); setAddressDraft(address); setDraftDeliveryLocation(deliveryLocation); setDraftMunicipality(deliveryMunicipality); setAddressPortal(""); setAddressFloor(""); setAddressDoor(""); setAddressPostalCode(zone.postalCode || ""); setAddressLocality(deliveryMunicipality?.name || ""); setAddressOpen(true); };
  const saveSelectedAddress = async () => {
    const locality = addressLocality.trim();
    const postalCode = addressPostalCode.trim();
    const inferredPostalCode = postalCode;
    const query = [addressDraft.trim(), inferredPostalCode, locality].filter(Boolean).join(", ");
    if (query.length < 5) { toast.error("Escribe una dirección más completa"); return; }
    const typedDetails = parseAddressDetails(query);
    let verifiedLocation = draftDeliveryLocation;
    let verifiedAddress = query;
    let verifiedMunicipality = draftMunicipality;
    if (!verifiedLocation) {
      setAddressResolving(true);
      try {
        const response = await fetch(`${API_URL}/api/v1/locations/search?q=${encodeURIComponent(query)}`, { headers: { Accept: "application/json" } });
        if (!response.ok) throw new Error("Geocoder no disponible");
        const payload = await response.json() as { results?: LocationSuggestion[] };
        const candidate = (payload.results || []).find(usableDeliverySuggestion);
        if (!candidate || candidate.latitude === undefined || candidate.longitude === undefined) {
          toast.error("No hemos podido localizar esa dirección", { description: "Selecciona una sugerencia o añade calle, número y localidad." });
          return;
        }
        verifiedLocation = { latitude: candidate.latitude, longitude: candidate.longitude };
        setDraftDeliveryLocation(verifiedLocation);
        verifiedMunicipality = structuredMunicipality(candidate);
        setDraftMunicipality(verifiedMunicipality);
        if (candidate.label?.trim()) {
          verifiedAddress = candidate.label.trim();
          setAddressDraft(verifiedAddress);
        }
      } catch {
        toast.error("No se pudo verificar la dirección", { description: "Comprueba tu conexión o selecciona una sugerencia del buscador." });
        return;
      } finally {
        setAddressResolving(false);
      }
    }
    if (!isAuthenticated) { setAddressOpen(false); window.dispatchEvent(new CustomEvent("piki:open-customer-auth")); toast("Inicia sesión para guardar tu dirección", { description: "La conservaremos para tus próximos envíos." }); return; }
    const portal = addressPortal.trim() || typedDetails.portal;
    const floor = addressFloor.trim() || typedDetails.floor;
    const door = addressDoor.trim() || typedDetails.door;
    const normalizedVerified = verifiedAddress.toLocaleLowerCase("es-ES");
    const addressWithPostal = [verifiedAddress, inferredPostalCode && !verifiedAddress.includes(inferredPostalCode) ? inferredPostalCode : "", locality && !normalizedVerified.includes(locality.toLocaleLowerCase("es-ES")) ? locality : ""].filter(Boolean).join(", ");
    pendingMunicipality.current = verifiedMunicipality;
    saveDeliveryAddress.mutate({ address: composeDeliveryAddress(addressWithPostal, portal, floor, door), deliveryLocation: verifiedLocation });
  };

  useEffect(() => {
    const query = addressDraft.trim();
    if (query.length < 3 || !addressOpen) { setLocationSuggestions([]); return; }
    const controller = new AbortController(); const timer = window.setTimeout(async () => {
      setLocationsLoading(true);
      try {
        const response = await fetch(`${API_URL}/api/v1/locations/search?q=${encodeURIComponent(query)}`, { signal: controller.signal });
        if (!response.ok) throw new Error("No se pudieron cargar las sugerencias de dirección.");
        const payload = await response.json() as { results?: Array<{ label: string; latitude: number; longitude: number }> };
        if (!controller.signal.aborted) setLocationSuggestions(Array.isArray(payload.results) ? payload.results : []);
      } catch (error) {
        if (!isAbortError(error) && !controller.signal.aborted) setLocationSuggestions([]);
      } finally {
        if (!controller.signal.aborted) setLocationsLoading(false);
      }
    }, 300);
    return () => { window.clearTimeout(timer); controller.abort(); setLocationsLoading(false); };
  }, [addressDraft, addressOpen]);

  const useDeviceLocation = () => {
    if (!navigator.geolocation) { toast.error("Este dispositivo no permite usar tu GPS."); return; }
    setDeviceLocationBusy(true);
    void getFreshPrecisePosition().then(async (position) => {
      const latitude = position.coords.latitude; const longitude = position.coords.longitude;
      const accuracy = Number(position.coords.accuracy);
      setDraftDeliveryLocation({ latitude, longitude });
      setDraftMunicipality(null);
      setGpsAccuracy(accuracy);
      try {
        const response = await fetch(`${API_URL}/api/v1/locations/reverse?latitude=${encodeURIComponent(latitude)}&longitude=${encodeURIComponent(longitude)}`, { headers: { Accept: "application/json" } });
        if (!response.ok) throw new Error("No se pudo convertir la ubicación en dirección.");
        const payload = await response.json();
        setAddressDraft(typeof payload.label === "string" && payload.label.trim() ? payload.label : `Ubicación GPS ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`);
        setDraftMunicipality(structuredMunicipality(payload));
      } catch { setAddressDraft(`Ubicación GPS ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`); setDraftMunicipality(null); }
      setLocationSuggestions([]); setDeviceLocationBusy(false);
      toast.success("Ubicación GPS detectada", { description: `Coordenadas verificadas · precisión aproximada: ${Math.round(accuracy)} m` });
    }).catch((error: unknown) => {
      setDeviceLocationBusy(false);
      setGpsAccuracy(null);
      const message = error instanceof Error ? error.message : "No se pudo verificar una lectura GPS fiable.";
      const permissionMessage = typeof error === "object" && error !== null && "code" in error && (error as GeolocationPositionError).code === 1
        ? "Concede permiso de ubicación precisa en el navegador y vuelve a intentarlo."
        : message.includes("Precisión GPS insuficiente")
          ? "El dispositivo no ha conseguido una señal suficientemente precisa. Sal al exterior o selecciona la calle manualmente."
          : message || "Revisa el permiso de ubicación del navegador.";
      toast.error("No se pudo verificar tu ubicación", { description: permissionMessage });
    });
  };

  const cartCount = cart.reduce((sum, line) => sum + line.quantity, 0);
  const subtotalCents = basketSubtotalCents(basket);
  const reconciled = publishedRestaurants ? reconcileBasket(basket, publishedRestaurants) : null;
  const paymentRestaurant = reconciled?.restaurant ?? cartRestaurant;
  const cashPaymentsEnabled = globalCashPaymentsEnabled || paymentRestaurant?.cashPaymentsEnabled === true;
  const cashWithoutCardAvailable = customerCashWithoutCardAvailable(paymentRestaurant, cashPaymentsEnabled);
  const allowedPaymentMethods = customerAllowedPaymentMethods(paymentRestaurant);
  const effectivePaymentMethod = paymentMethod === "cash" && !cashWithoutCardAvailable ? null : selectCustomerPaymentMethod(paymentRestaurant, paymentMethod, cashPaymentsEnabled);
  // Derive synchronously: do not send a card quote while the selection effect settles.
  const baseQuoteInput = useMemo(() => basketQuoteInput(basket, deliveryLocation, effectivePaymentMethod), [basket, deliveryLocation, effectivePaymentMethod]);
  // El cupón viaja con la cotización: el servidor lo valida (activo, fechas, mínimo,
  // primer pedido, usos) y devuelve el descuento canónico que luego cobra el checkout.
  const quoteInput = useMemo(() => ({
    ...baseQuoteInput,
    ...(scheduledFor ? { scheduledFor } : {}),
    ...(appliedCoupon ? { couponCode: appliedCoupon } : {}),
  }), [baseQuoteInput, scheduledFor, appliedCoupon]);
  const basketValid = Boolean(effectivePaymentMethod && cartRestaurant && cartRestaurant.availabilityStatus === "available" && cart.length && !catalogError && reconciled && !reconciled.invalidReason && basketSubtotalCents(reconciled) === subtotalCents && (isRestaurantOrderable(cartRestaurant) || Boolean(scheduledFor)));
  const quoteQuery = useCustomerOrderQuote(quoteInput, basketValid);
  useEffect(() => { if (basketValid && catalogUpdatedAt > quoteQuery.dataUpdatedAt) void quoteQuery.refetch(); }, [catalogUpdatedAt, basketValid]);
  const quoteReady = quoteReadyForCheckout({ quote: quoteQuery.data, subtotalCents, hasDeliveryLocation: Boolean(deliveryLocation), basketValid, fetching: quoteQuery.isFetching, error: quoteQuery.isError, dataUpdatedAt: quoteQuery.dataUpdatedAt, catalogUpdatedAt, now: Date.now() });
  const total = quoteReady ? quoteQuery.data!.totalCents! / 100 : subtotalCents / 100;
  const quoteMessage = basket.invalidReason || (!effectivePaymentMethod ? paymentMethod === "cash" ? "El efectivo seleccionado ya no está disponible. Elige explícitamente otro método publicado para continuar; conservamos tu cesta." : "Este comercio no tiene un método de pago disponible en este checkout. Actualiza la carta o contacta con PIKI; conservamos tu cesta." : !basketValid ? "No podemos confirmar la disponibilidad de la cesta." : !deliveryLocation ? "Selecciona una dirección verificada para cotizar el reparto." : quoteQuery.isError ? quoteQuery.error.message : quoteQuery.isFetching ? "Actualizando la cotización…" : "La cotización ha cambiado o caducado. Actualízala antes de pagar.");

  // Textos de pago coherentes con lo que realmente se puede elegir en el checkout.
  const paymentLabel = globalCashPaymentsEnabled ? "Bizum, tarjeta o efectivo" : "Bizum o tarjeta";
  const paymentLabelCapitalised = globalCashPaymentsEnabled ? "Bizum, Tarjeta o Efectivo" : "Bizum o Tarjeta";
  const promoVisible = LAUNCH_PROMO.enabled
    && !promoDismissed
    && (!LAUNCH_PROMO.endsAt || Date.now() < Date.parse(LAUNCH_PROMO.endsAt))
    && !(isAuthenticated && accountOrders.length > 0);

  const applyCoupon = (raw: string) => {
    const code = raw.trim().toUpperCase();
    if (!COUPON_PATTERN.test(code)) {
      toast.error("Código no válido", { description: "Usa entre 3 y 32 letras, números o guiones." });
      return false;
    }
    setCouponInput(code);
    setAppliedCoupon(code);
    toast.success(`Cupón ${code} añadido`, { description: "Comprobaremos las condiciones al cotizar tu pedido." });
    return true;
  };
  const removeCoupon = () => { setAppliedCoupon(null); setCouponInput(""); };
  const useLaunchCode = async () => {
    const copied = await copyText(LAUNCH_PROMO.code);
    if (applyCoupon(LAUNCH_PROMO.code)) {
      toast.success(copied ? `Código ${LAUNCH_PROMO.code} copiado` : `Código ${LAUNCH_PROMO.code} aplicado`, { description: "Está listo en tu cesta. Se valida al cotizar el pedido." });
    }
  };
  const dismissPromo = () => {
    setPromoDismissed(true);
    try { sessionStorage.setItem(PROMO_DISMISS_KEY, "1"); } catch { /* almacenamiento no disponible */ }
  };

  // Código personal de invitación. Si tu tipo de usuario usa otro campo, cámbialo aquí.
  const referralCode = (user as { referralCode?: string | null } | null | undefined)?.referralCode ?? null;
  const referralLink = referralCode ? `${window.location.origin}/?ref=${encodeURIComponent(referralCode)}` : "";
  const copyReferralLink = async () => {
    if (!referralLink) return;
    const copied = await copyText(referralLink);
    if (copied) toast.success("Enlace copiado", { description: "Pégalo en WhatsApp o donde quieras compartirlo." });
    else toast.error("No se pudo copiar el enlace", { description: referralLink });
  };
  const shareReferral = async () => {
    if (!referralLink) return;
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title: "PIKI", text: "Pide comida a domicilio con PIKI y usa mi código de invitación.", url: referralLink });
        return;
      }
    } catch (error) {
      if ((error as Error)?.name === "AbortError") return;
    }
    const copied = await copyText(referralLink);
    if (copied) toast.success("Enlace copiado", { description: "Pégalo en WhatsApp o donde quieras compartirlo." });
    else toast.error("No se pudo copiar el enlace", { description: referralLink });
  };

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
    const orderId = params.get("order_id");
    if (hasPersistedCustomerOrderId(orderId) && !params.get("checkout")) {
      setRequestedOrderId(orderId);
      window.history.replaceState({}, "", `${window.location.pathname}?order_id=${encodeURIComponent(orderId)}`);
      toast("Comprobando la referencia del pedido", { description: "El QR no confirma que el pedido exista ni que esté pagado. Inicia sesión con la cuenta que lo realizó para verificarlo." });
    }
    if (params.get("checkout") === "success" && hasPersistedCustomerOrderId(orderId)) {
      setRequestedOrderId(orderId);
      setCheckoutReturnOrderId(orderId);
      window.history.replaceState({}, "", window.location.pathname);
      const message = checkoutPaymentMessage(undefined);
      toast(message.title, { description: message.description });
    }
    if (params.get("checkout") === "cancelled") {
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
    if (!requestedOrderId || !isAuthenticated || !liveTracking || liveTracking.id !== requestedOrderId) return;
    const payment = customerOrderPayment(liveTracking);
    setTracking({ id: liveTracking.id, shortOrderNumber: liveTracking.shortOrderNumber, restaurant: liveTracking.restaurant || "Pedido PIKI", eta: "por confirmar", stage: customerOrderTrackingStage(liveTracking.status, { id: liveTracking.id, ...payment }), ...payment, totalCents: liveTracking.totalCents });
    setRequestedOrderId(null);
  }, [requestedOrderId, isAuthenticated, liveTracking]);
  useEffect(() => {
    if (!isAuthenticated || tracking || requestedOrderId) return;
    const active = recentActiveOrders.find((order) => order.active);
    if (!active) return;
    if (trackingDismissedOrderId === active.id) return;
    const payment = customerOrderPayment(active);
    setTracking({ id: active.id, shortOrderNumber: active.shortOrderNumber, restaurant: active.restaurant || "Pedido PIKI", eta: "por confirmar", stage: customerOrderTrackingStage(active.status, { id: active.id, ...payment }), ...payment, totalCents: Math.round((active.total || 0) * 100) });
  }, [recentActiveOrders, isAuthenticated, tracking, trackingDismissedOrderId, requestedOrderId]);
  useEffect(() => {
    if (!liveTracking?.status || liveTracking.id !== tracking?.id) return;
    const status = liveTracking.status;
    const payment = customerOrderPayment(liveTracking);
    const serverStage = customerOrderTrackingStage(status, { id: liveTracking.id, ...payment });
    // El API pasa de ready_for_pickup a on_the_way directamente, asi que sin
    // "on_the_way" aqui el cliente nunca recibia el aviso de que el rider ya
    // lleva su pedido en ruta.
    const becameAvailable = customerChatAvailable(status) && !customerChatAvailable(previousDeliveryStatus.current || "");
    if (becameAvailable && isAuthenticated) setChatOpen(true);
    if (!customerChatAvailable(status)) setChatOpen(false);
    if (["delivered", "cancelled"].includes(status)) closeTracking();
    previousDeliveryStatus.current = status;
    setTracking((current) => {
      if (!current) return current;
      // Payment regression/missing evidence must revoke optimistic confirmation.
      const rank: Record<TrackingStage, number> = { unverified: -1, confirmed: 0, preparing: 1, onway: 2 };
      const stage = serverStage === "unverified" ? serverStage : rank[serverStage] < rank[current.stage] ? current.stage : serverStage;
      return { ...current, paymentMethod: payment.paymentMethod, paymentState: payment.paymentState, cashWithoutCardApproved: payment.cashWithoutCardApproved, shortOrderNumber: liveTracking.shortOrderNumber ?? current.shortOrderNumber, restaurant: liveTracking.restaurant, stage };
    });
  }, [isAuthenticated, liveTracking, tracking?.id]);
  const trackingLookupFailed = orderTrackingQuery.isError || (orderTrackingQuery.isSuccess && !liveTracking);
  const trackingPayment = trackingLookupFailed || !isAuthenticated ? undefined : liveTracking ? { id: liveTracking.id, ...customerOrderPayment(liveTracking) } : tracking;
  const trackingFulfillmentVerified = customerOrderCanTrackFulfillment(trackingPayment);
  const trackingPaymentMessage = customerOrderTrackingMessage(trackingPayment);
  const cashWithoutCardApproved = hasApprovedCashWithoutCard(trackingPayment);
  const readyForPickup = trackingFulfillmentVerified && (liveTracking?.operationalStatus === "ready_for_pickup" || ["ready", "ready_for_pickup"].includes(liveTracking?.status || ""));
  const isCashTracking = trackingPayment?.paymentMethod === "cash";
  const cashNeedsGuaranteeVerification = isCashTracking && !cashWithoutCardApproved && !hasVerifiedPayment(trackingPayment?.paymentState);
  const trackingHeadline = trackingLookupFailed ? "Pedido no verificado" : !trackingFulfillmentVerified || cashWithoutCardApproved ? trackingPaymentMessage.title : readyForPickup ? "¡Pedido listo!" : tracking?.stage === "confirmed" ? "Pedido registrado" : tracking?.stage === "preparing" ? "Ya están cocinando" : tracking?.stage === "onway" ? "Va de camino" : "Comprobando pedido";

  const addItem = (
    restaurant: Restaurant,
    item: MenuItem,
    selections: ModifierSelection[],
    quantity = 1,
    silent = false
  ) => {
    if (restaurant.availabilityStatus !== "available" || (!isRestaurantOrderable(restaurant) && !scheduledFor)) {
      setCustomizing(null);
      toast.error("Selecciona una franja de apertura para programar el pedido.");
      return;
    }
    const currentRestaurant = publishedRestaurants?.find(r => r.id === restaurant.id);
    const currentItem = currentRestaurant?.menu.find(p => p.id === item.id);
    if (!currentRestaurant || currentRestaurant.availabilityStatus !== "available" || !isMenuItemOrderable(currentItem) || catalogError || (!isRestaurantOrderable(currentRestaurant) && !scheduledFor)) { toast.error("Actualiza la carta o selecciona una franja antes de añadir productos."); return; }
    if (!selectionsAreValid(currentItem, selections)) { toast.error("Las opciones del producto han cambiado. Revisa la carta antes de añadirlo."); return; }
    setBasket(current => addBasketItem(current, currentRestaurant, currentItem, selections, quantity));
    if (cartRestaurant && cartRestaurant.id !== restaurant.id) toast("Hemos iniciado una nueva cesta", { description: `Tu pedido ahora será de ${restaurant.name}.` });
    else if (!silent) toast.success(`${item.name} añadido`);
    setCustomizing(null);
  };

  const changeQuantity = (lineKey: string, quantity: number) => {
    setBasket(current => reconcileBasket(changeBasketQuantity(current, lineKey, quantity), publishedRestaurants || []));
  };

  const submitOrder = () => {
    // Check before any mutation: only the published no-card policy may bypass legacy COD.
    if (!isCustomerCheckoutMethodEnabled(paymentMethod, cashPaymentsEnabled)) {
      toast.error("Efectivo no disponible", { description: COD_UNAVAILABLE_MESSAGE });
      return;
    }
    if (paymentMethod === "cash" && !cashWithoutCardAvailable) {
      toast.error("Garantía con tarjeta no disponible", { description: COD_UNAVAILABLE_MESSAGE });
      return;
    }
    if (!cartRestaurant || !cart.length) return;
    if (cartRestaurant?.isOpen === false && !scheduledFor) {
      toast.error("Selecciona una franja de apertura", { description: "Este comercio está cerrado y el pedido debe programarse." });
      setSelectedRestaurant(cartRestaurant);
      return;
    }
    const submittedPaymentMethod = quoteInput.paymentMethod;
    if (!submittedPaymentMethod || submittedPaymentMethod !== paymentMethod || !allowedPaymentMethods.includes(submittedPaymentMethod)) {
      toast.error("Revisa el método de pago", { description: "Selecciona uno de los métodos publicados para este comercio y actualiza la cotización." });
      return;
    }
    if (!quoteReady || checkoutMutation.isPending || !quoteReadyForCheckout({ quote: quoteQuery.data, subtotalCents, hasDeliveryLocation: Boolean(deliveryLocation), basketValid, fetching: quoteQuery.isFetching, error: quoteQuery.isError, dataUpdatedAt: quoteQuery.dataUpdatedAt, catalogUpdatedAt, now: Date.now() })) {
      toast.error("Revisa la cotización antes de pagar", { description: quoteMessage });
      if (basketValid) void quoteQuery.refetch();
      return;
    }
    if (!isAuthenticated) {
      toast.error("Inicia sesión para realizar el pedido", { description: "Tu cesta se conservará mientras accedes a tu cuenta de cliente." });
      window.dispatchEvent(new CustomEvent("piki:open-customer-auth"));
      return;
    }
    if (!deliveryLocation) { toast.error("Selecciona una dirección válida", { description: "El pedido necesita coordenadas para poder asignarse a un Rider." }); setAddressOpen(true); return; }
    const submittedQuote = quoteQuery.data;
    if (!quoteQuery.isCurrent() || !validCanonicalQuote(submittedQuote, subtotalCents)) { toast.error("Recotiza con tu sesión actual antes de pagar."); return; }
    checkoutMutation.mutate(
      { ...quoteInput, address, deliveryLocation, deliveryNote: deliveryNote.trim(), origin: window.location.origin, total, paymentMethod: submittedPaymentMethod, paymentPreference: submittedPaymentMethod === "stripe" ? "card" : undefined, expectation: submittedQuote.expectation },
      {
        onSuccess: (response) => {
          const { checkoutUrl, orderId, shortOrderNumber, totalCents } = response;
          if (!quoteQuery.isCurrent() || !checkoutMatchesQuote(response, submittedQuote) || (response.paymentMethod !== undefined && response.paymentMethod !== submittedPaymentMethod)) {
            toast.error("El importe ha cambiado", { description: "No se abrirá el pago con un importe distinto de la cotización revisada. Conservamos tu cesta; revisa Mis pedidos o contacta con soporte antes de repetir la solicitud." });
            return;
          }
          if (!hasPersistedCustomerOrderId(orderId)) {
            toast.error("Pedido no verificado", { description: "No recibimos una referencia persistida del servidor. Conservamos tu cesta; revisa Mis pedidos antes de repetir la solicitud." });
            return;
          }
          const action = checkoutResponseAction(submittedPaymentMethod, checkoutUrl, response.paymentMethod === submittedPaymentMethod ? response.paymentState : undefined, cashPaymentsEnabled, response);
          if (action === "blocked" || action === "missing_payment_url") {
            toast.error("Pago no iniciado", { description: "No se recibió una URL de pago válida. No se ha confirmado el pago ni se ha vaciado tu cesta. Revisa Mis pedidos o soporte antes de reintentar; el servidor podría haber creado el pedido." });
            return;
          }
          setCheckoutOpen(false);
          if (action === "cash_request") {
            setTracking({ id: orderId, shortOrderNumber, restaurant: cartRestaurant.name, eta: "por confirmar", stage: "confirmed", ...customerOrderPayment(response), totalCents });
            setBasket(emptyBasket); setDeliveryNote(""); removeCoupon();
            toast("Pedido registrado · efectivo al recibir", { description: "El servidor ha aprobado el pedido sin garantía con tarjeta. El cobro queda pendiente de la entrega y el Rider se confirma por separado." });
            return;
          }
          if (action === "manual_request") {
            setTracking({ id: orderId, shortOrderNumber, restaurant: cartRestaurant.name, eta: "por confirmar", stage: "unverified", ...customerOrderPayment(response), paymentMethod: "bizum_manual", totalCents });
            setBasket(emptyBasket); setDeliveryNote(""); removeCoupon();
            toast("Solicitud recibida · pendiente de pago", { description: "El servidor registra el Bizum pendiente de confirmación. Consulta Mis pedidos o contacta con PIKI para completarlo; esta pantalla no confirma el pago ni el envío." });
            return;
          }
          if (!checkoutUrl) return;
          const opened = window.open(checkoutUrl, "_blank", "noopener,noreferrer");
          if (!opened) window.location.assign(checkoutUrl);
          toast.success("Abriendo pago seguro", { description: "Tu pedido queda reservado hasta que Stripe confirme el pago." });
        },
        onError: (error) => toast.error("No se pudo iniciar el pago", { description: error.message || "No podemos comprobar si el servidor creó el pedido. Revisa Mis pedidos o soporte antes de reintentarlo." }),
      },
    );
    // Same explicit submit gesture, only AFTER the real request has been invoked.
    // Media failures are swallowed; no await/timer/abort changes the payment.
    checkoutJingle.beginPendingFromGesture();
  };

  return (
    <div className={`piki-app min-h-screen overflow-x-hidden bg-[#FFFDF5] text-[#171715] ${season !== "none" ? "piki-season-page" : ""}`} data-piki-sensitive-activity={cart.length > 0 || checkoutMutation.isPending ? "true" : undefined}><PikiSplash service="delivery" />
      {promoVisible && <LaunchPromoBar paymentLabel={paymentLabelCapitalised} onUseCode={() => void useLaunchCode()} onDismiss={dismissPromo} />}
      {isAuthenticated && recentActiveOrders.some((order) => order.active) && !tracking && <button onClick={() => { const active = recentActiveOrders.find((order) => order.active); if (active) { setRequestedOrderId(active.id); } }} className="fixed bottom-5 left-5 z-40 rounded-full bg-[#143b2b] px-4 py-3 text-sm font-extrabold text-white shadow-lg">Seguir pedido activo</button>}
      <header className="sticky top-0 z-30 border-b border-[#ece3d9]/80 bg-[#FFFDF5]/92 backdrop-blur-xl">
        <div className="mx-auto flex h-[68px] max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <button className="flex items-center gap-2" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} aria-label="Inicio de PIKI">
            <img src="/piki-mascot.png" alt="PIKI" className="h-10 w-10 rounded-[13px] object-cover shadow-[0_7px_15px_rgba(255,215,46,.32)]" />
            <span className="font-display text-2xl font-bold tracking-[-0.06em]">PIKI</span>
          </button>
          <nav className="hidden items-center gap-7 text-sm font-bold text-[#536056] md:flex">
            <button onClick={() => document.getElementById("explorar")?.scrollIntoView({ behavior: "smooth" })} className="transition hover:text-[#171715]">Explorar</button>
            <button onClick={() => document.getElementById("restaurantes")?.scrollIntoView({ behavior: "smooth" })} className="transition hover:text-[#171715]">Restaurantes</button>
            <button onClick={() => document.getElementById("piki-plus")?.scrollIntoView({ behavior: "smooth" })} className="transition hover:text-[#171715]">PIKI Plus</button>
          </nav>
          <div className="flex items-center gap-2 sm:gap-3">
            <button onClick={openAddressDialog} className="hidden max-w-[240px] items-center gap-2 rounded-full border border-[#e5dbd0] bg-white px-3 py-2 text-sm font-semibold text-[#304037] shadow-sm transition hover:border-[#bdc9b9] sm:flex"><MapPin className="h-4 w-4 shrink-0 text-[#FFD72E]" /><span className="truncate">{address}</span><ChevronDown className="h-3.5 w-3.5" /></button>
            <LanguageSelector compact />
            <a href="/piki-club" className="inline-flex items-center gap-1.5 rounded-full bg-[#FFD72E] px-3 py-2 text-sm font-extrabold text-[#171715] shadow-sm transition hover:bg-[#ffe46a]" aria-label="Abrir PIKI Club"><span aria-hidden>🎡</span><span className="hidden sm:inline">PIKI Club</span></a>
            {!isAuthenticated && <button onClick={() => window.dispatchEvent(new CustomEvent("piki:open-customer-auth"))} className="inline-flex items-center gap-2 rounded-full border border-[#e5dbd0] bg-white px-3 py-2 text-sm font-extrabold text-[#304037] shadow-sm transition hover:border-[#FFD72E] hover:bg-[#fff9dd]" aria-label="Iniciar sesión"><LogIn className="h-4 w-4" /><span className="hidden sm:inline">Iniciar sesión</span></button>}
            {isAuthenticated && <CustomerNotificationCenter key={String(user?.id)} authenticated />}
            <button onClick={() => setCartOpen(true)} className="relative grid h-10 w-10 place-items-center rounded-full bg-[#171715] text-white transition hover:bg-[#171715] active:scale-95" aria-label="Abrir cesta"><ShoppingBag className="h-4.5 w-4.5" />{cartCount > 0 && <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-[#FFD72E] px-1 text-[10px] font-extrabold">{cartCount}</span>}</button>
            <button onClick={() => setMenuOpen(!menuOpen)} className="grid h-10 w-10 place-items-center rounded-full border border-[#e5dbd0] bg-white text-[#171715] md:hidden" aria-label="Abrir menú"><Menu className="h-5 w-5" /></button>
          </div>
        </div>
        {menuOpen && <div className="border-t border-[#eee3d7] bg-white px-5 py-4 md:hidden"><div className="flex flex-col gap-3 text-sm font-bold"><button className="text-left" onClick={() => { setMenuOpen(false); document.getElementById("explorar")?.scrollIntoView({ behavior: "smooth" }); }}>Explorar</button><button className="text-left" onClick={() => { setMenuOpen(false); document.getElementById("restaurantes")?.scrollIntoView({ behavior: "smooth" }); }}>Restaurantes</button><button className="text-left" onClick={openAddressDialog}>Cambiar dirección</button><a className="text-left text-[#16856f]" href="/piki-club">PIKI Club · Ruleta y rachas</a></div></div>}
        {user && <div className="mx-auto max-w-7xl border-t border-[#eee3d7] px-4 py-2 sm:px-6 lg:px-8"><CustomerAccountIdentity /></div>}
      </header>
      <AvailabilityBanner />
      {isCheckoutReturn && <div role="status" aria-live="polite" className="mx-auto max-w-7xl px-4 py-3 text-sm text-[#314037]"><strong>{returnPaymentMessage.title}</strong><p>{returnPaymentMessage.description}</p></div>}
      {requestedOrderId && <div role="status" aria-live="polite" className="mx-auto max-w-7xl px-4 py-3 text-sm text-[#314037]"><strong>{!isAuthenticated ? "Inicia sesión para verificar el pedido" : trackingLookupFailed ? "Pedido no verificado" : "Comprobando pedido…"}</strong><p>{trackingLookupFailed ? "No hemos podido localizar esta referencia en tu cuenta. No confirma la existencia del pedido ni el pago. Consulta Mis pedidos o soporte antes de repetir la compra." : "Sólo abriremos el seguimiento cuando el servidor devuelva el pedido de tu cuenta. Un QR o retorno del pago no lo confirma."}</p><button type="button" onClick={() => setRequestedOrderId(null)} className="mt-2 font-bold underline">Cerrar comprobación</button></div>}

      <main>
        <section className="px-4 pb-1 pt-4 sm:px-6 lg:px-8 lg:pt-6">
          <div className="piki-season-hero mx-auto grid max-w-7xl overflow-hidden rounded-[22px] border-2 border-[#ecb94c] bg-gradient-to-br from-[#FFD72E] to-[#ffe98a] shadow-[0_20px_50px_rgba(120,90,20,.18)] sm:rounded-[30px] lg:grid-cols-[1.02fr_.98fr]">
            <div className="p-4 pb-[18px] text-[#171715] sm:p-7 lg:px-9">
              <div className="brand-spark inline-flex items-center gap-2 rounded-full bg-[#fff3c4] px-2.5 py-[5px] text-[11px] font-extrabold shadow-[0_3px_0_rgba(180,140,20,.25)] sm:px-3.5 sm:py-[7px] sm:text-xs"><Sparkles className="h-3.5 w-3.5 text-[#dc5c35]" /> {season === "none" ? "PIKI: pide, recibe, disfruta." : season === "three_kings" ? "La ruta más mágica de PIKI" : "Navidad sobre ruedas con PIKI"}</div>
              <h1 className="mt-3.5 font-display text-[32px] font-semibold leading-[.95] tracking-[-0.06em] sm:text-5xl lg:text-[56px]">Pide lo que quieras<span className="block text-[#dc5c35]">a tu puerta.</span></h1>
              <p className="mt-2 max-w-[430px] text-sm leading-relaxed text-[#2c2b20] sm:mt-3 sm:text-[15px]">Elige tu comercio favorito, haz tu pedido y recíbelo en casa. La disponibilidad se confirma para tu dirección.</p>
              <p className="mb-1.5 mt-3.5 text-sm font-extrabold sm:mt-5 sm:mb-2">¿Dónde te llevamos tu pedido?</p>
              <button onClick={openAddressDialog} className="flex w-full max-w-[460px] items-center gap-3.5 rounded-2xl bg-white py-2 pl-3.5 pr-2.5 text-left shadow-[0_8px_20px_rgba(120,90,20,.18)]" aria-label="Elegir dirección de entrega"><MapPin className="h-[18px] w-[18px] shrink-0 text-[#dc5c35]" /><span className="min-w-0 flex-1 truncate text-sm font-bold">{address}</span><span className="shrink-0 rounded-full bg-[#171715] px-4 py-2 text-[13px] font-extrabold text-[#FFD72E]">Buscar</span></button>
              <div className="mt-3 grid max-w-[460px] gap-1.5 rounded-[14px] bg-[#fff1b8] px-3 py-[9px] text-xs font-extrabold leading-tight sm:grid-cols-3 sm:gap-2.5 sm:py-2.5">
                {["Introduce tu dirección", "Elige tus platos favoritos", `Recíbelo en casa (${paymentLabel})`].map((step, index) => <div key={step} className="flex items-center gap-2.5"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#171715] text-xs text-[#FFD72E]">{index + 1}</span>{step}</div>)}
              </div>
            </div>
            <div className="relative min-h-[170px] overflow-hidden bg-[#16150f] sm:min-h-[260px] lg:min-h-[300px]">
              <img
                src={season === "none" ? "/piki-mascot.png" : "/season/christmas-bee-hero.png"}
                alt={season === "none" ? "La abeja PIKI montada en una scooter amarilla de reparto" : "La abeja PIKI en moto con gorro de Papá Noel y mochila de reparto"}
                width={season === "none" ? 1920 : 720}
                height={season === "none" ? 1920 : 960}
                className={`absolute inset-0 h-full w-full object-contain p-1.5 sm:p-3 lg:px-5 ${season !== "none" ? "piki-season-hero-bee" : ""}`}
              />
              <button onClick={openAddressDialog} className="absolute bottom-5 right-5 z-10 hidden items-center gap-2.5 rounded-2xl bg-[#FFFDF5] px-4 py-3 text-[13px] font-extrabold text-[#171715] shadow-xl lg:flex"><span className="grid h-8 w-8 place-items-center rounded-[10px] bg-[#FFD72E]"><Bike className="h-4 w-4" /></span>Consulta tu dirección</button>
            </div>
          </div>
        </section>
      {!isAuthenticated && activePromotionCampaigns.length > 0 && <section aria-labelledby="promociones-piki" className="mx-auto max-w-7xl px-4 pb-4 sm:px-6 lg:px-8">
          <div className="overflow-hidden rounded-[1.8rem] border border-[#ead892] bg-[#fff8d9] p-6 shadow-[0_10px_24px_rgba(120,92,20,.08)] sm:p-8">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex max-w-3xl items-start gap-4">
                <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[#FFD72E] text-[#171715]"><Gift className="h-6 w-6" /></div>
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-[#9b7511]">{activePromotionCampaigns[0].eyebrow}</p>
                  <h2 id="promociones-piki" className="mt-1 font-display text-2xl font-semibold tracking-[-0.04em] text-[#171715] sm:text-3xl">{activePromotionCampaigns[0].title}</h2>
                  <p className="mt-2 text-sm leading-relaxed text-[#665f35]">{activePromotionCampaigns[0].description}</p>
                  <p className="mt-2 text-xs font-semibold leading-relaxed text-[#82753a]">{activePromotionCampaigns[0].finePrint}</p>
                </div>
              </div>
              <button onClick={() => window.dispatchEvent(new CustomEvent("piki:open-customer-auth"))} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[#171715] px-5 py-3 text-sm font-extrabold text-[#FFD72E] transition hover:bg-black active:scale-[.98]">{activePromotionCampaigns[0].ctaLabel}<ArrowRight className="h-4 w-4" /></button>
            </div>
          </div>
        </section>}

      <section id="explorar" className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8">
          <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-5 pb-2 pt-1 sm:mx-0 sm:gap-4 sm:px-1">
            {categories.map(({ label, icon: Icon, hue }) => (
              <button key={label} onClick={() => setCategory(label)} aria-pressed={category === label} className="group flex w-[92px] shrink-0 flex-col items-center gap-2.5 text-center sm:w-[100px]">
                <span className={`grid h-16 w-16 place-items-center rounded-full transition group-active:scale-95 ${hue} ${category === label ? "ring-[3px] ring-[#171715] ring-offset-[3px] ring-offset-[#FFFDF5]" : ""}`}><Icon className="h-6 w-6" /></span>
                <span className={`text-xs font-extrabold leading-tight ${category === label ? "text-[#171715]" : "text-[#46544a]"}`}>{label}</span>
              </button>
            ))}
          </div>
        </section>

        <section id="restaurantes" className="mx-auto max-w-7xl px-4 pb-6 pt-6 sm:px-6 lg:px-8">
          <SectionTitle eyebrow="Cerca de ti" title="Comercios en tu zona" />
          <div className="mb-4 rounded-2xl border border-[#e9dfd5] bg-[#fff8d9] p-4">
            <MunicipalityCombobox value={browseMunicipality} published={municipalityOptions} apiUrl={API_URL} onChange={(value) => { setBrowseMunicipality(value); setLocalityContextError(""); setSearch(""); setCategory("Todos"); setSelectedRestaurant(null); setCustomizing(null); setSelectedAnnouncementSlug(null); }} />
            {localityContextError && <p role="alert" className="mt-3 text-sm">{localityContextError}</p>}
          </div>
          <div className="mb-7 flex flex-col gap-3 rounded-2xl border border-[#e9dfd5] bg-white p-3 shadow-[0_8px_20px_rgba(54,42,31,.04)] sm:flex-row sm:items-center">
            <div className="flex flex-1 items-center gap-3 rounded-xl bg-[#faf6f0] px-3.5 py-3"><Search className="h-5 w-5 text-[#718073]" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Busca un comercio, producto o categoría" className="w-full bg-transparent text-sm font-medium outline-none placeholder:text-[#9aa49b]" aria-label="Buscar comercios" /></div>
            <button onClick={() => { setSearch(""); setCategory("Todos"); }} className="flex items-center justify-center gap-2 rounded-xl border border-[#e8ded4] px-4 py-3 text-sm font-bold text-[#3a473d] transition hover:bg-[#faf6f0]" aria-label="Buscar en todos los comercios"><Search className="h-4 w-4 text-[#FFD72E]" /> Buscar <ChevronDown className="h-4 w-4" /></button>
          </div>
          {catalogError && <div role="alert" className="mb-4 rounded-2xl border border-[#e9dfd5] bg-white p-4 text-sm"><p>No se pudo actualizar el catálogo. No podemos confirmar su disponibilidad.</p><button type="button" onClick={() => void refetchCatalogue()} className="mt-2 font-bold underline">Reintentar</button></div>}
          {isLoading ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{[1, 2, 3, 4, 5, 6].map((index) => <div key={index} className="h-[280px] animate-pulse rounded-[1.55rem] bg-[#eee6dd]" />)}</div>
          ) : catalogError ? null : orderedRestaurants?.length ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{orderedRestaurants.map((restaurant) => <RestaurantCard key={restaurant.id} restaurant={restaurant} onOpen={setSelectedRestaurant} />)}</div>
          ) : (
            <div className="piki-season-empty rounded-[1.6rem] border border-dashed border-[#d9d0c5] bg-[#fffcf8] px-6 py-16 text-center">
              <Search className="mx-auto h-8 w-8 text-[#a3afa2]" />
              <h3 className="mt-4 text-lg font-extrabold">{announcements.length ? "Sólo fichas informativas para estos filtros" : catalogInput.query || catalogInput.category ? "Sin resultados para estos filtros" : "Sin fichas publicadas para esta localidad"}</h3>
              <p className="mt-1 text-sm text-[#68746a]">Prueba otros filtros o explora otra localidad publicada. No podemos confirmar reparto ni menús que la API no ofrece.</p>
              <button onClick={() => { setSearch(""); setCategory("Todos"); }} className="mt-5 rounded-full bg-[#171715] px-4 py-2 text-sm font-bold text-white">Quitar filtros</button>
            </div>
          )}

          {partnerInformationQuery.isLoading && <p role="status" className="mb-4 text-sm">Cargando información y carta de Kazoku…</p>}
          {partnerInformationQuery.isError && <div role="alert" className="mb-4 rounded-2xl border border-[#e9dfd5] bg-white p-4 text-sm"><p>No se pudo consultar la información y carta de Kazoku. Los pedidos no están habilitados desde esta ficha.</p><button type="button" className="mt-2 font-bold underline" onClick={() => void partnerInformationQuery.refetch()}>Reintentar información</button></div>}
          <KazokuPartners announcements={currentInformation} activeRestaurants={(publishedRestaurants ?? []).filter(isCustomerVisibleRestaurant)} onOpen={announcement => setSelectedAnnouncementSlug(announcement.slug)} onOpenRestaurant={restaurant => setSelectedRestaurant(restaurant)} />
          <section aria-labelledby="mas-pedidos" className="mt-10">
            <SectionTitle eyebrow="Fichas publicadas en esta localidad" title="Explora el catálogo" />
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {(orderedRestaurants ?? []).slice(0, 4).map((restaurant) => (
                <button
                  key={restaurant.id}
                  type="button"
                  onClick={() => { setSearch(restaurant.name); setCategory("Todos"); document.getElementById("restaurantes")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}
                  className="group flex items-center justify-between gap-2 rounded-2xl border border-[#e9dfd5] bg-white px-4 py-3 text-left shadow-[0_8px_20px_rgba(54,42,31,.04)] transition hover:border-[#d9c9b6]"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-extrabold text-[#1d2a22]">{restaurant.name}</span>
                    <span className="text-[11px] font-semibold uppercase tracking-[.12em] text-[#9a8a76]">{isRestaurantOrderable(restaurant) ? "Ver ficha" : restaurantUnavailableMessage(restaurant)}</span>
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-[#c8b7a2] transition group-hover:translate-x-0.5" />
                </button>
              ))}
              <InformationalCatalogueLinks announcements={announcements} onOpen={announcement => setSelectedAnnouncementSlug(announcement.slug)} />
            </div>
          </section>
        </section>
        <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:px-8"><InstallAppBanner service="delivery" /><SeasonBanner onExplore={() => document.getElementById("restaurantes")?.scrollIntoView({ behavior: "smooth" })} />
      <PikiPassBanner isAuthenticated={isAuthenticated} />
      <WeatherBanner location={deliveryLocation} /></div>
        <section aria-labelledby="cobertura-piki" className="mx-auto max-w-7xl px-4 pb-10 sm:px-6 lg:px-8">
          <details className="rounded-[1.8rem] border border-[#eadfce] bg-[#fff8d9] p-6 sm:p-8">
            <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden"><div className="flex items-center justify-between gap-4"><div><p className="text-xs font-extrabold uppercase tracking-[0.18em] text-[#bd4f2e]">Catálogo por localidad</p><h2 id="cobertura-piki" className="mt-2 font-display text-3xl font-semibold tracking-[-0.04em] text-[#171715] sm:text-4xl">Explora sin confundirlo con cobertura</h2></div><ChevronDown className="h-5 w-5 shrink-0 text-[#bd4f2e] transition-transform [[open]>&]:rotate-180" /></div></summary>
            <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[#526056] sm:text-base">Estas localidades tienen fichas publicadas en el catálogo. Que un partner aparezca aquí, incluso como fundador, no confirma menús activos, riders disponibles ni reparto a tu dirección.</p>
            <div className="mt-5 flex flex-wrap gap-2 text-xs font-bold text-[#3a473d]">
              {catalogueLocalities.map((place) => <span key={place} className="rounded-full bg-white px-3 py-2 shadow-sm">{place}</span>)}
            </div>
          </details>
        </section>
        <section className="mx-auto max-w-7xl px-4 pb-6 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-4 rounded-[1.4rem] border border-[#efd68a] bg-[#fff6d8] p-5 text-[#171715] sm:flex-row sm:items-start sm:p-6">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#FFD72E]"><Gift className="h-5 w-5" /></span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-[#dc5c35]">Comparte PIKI</p>
              <h2 className="mt-1 font-display text-2xl font-semibold leading-tight tracking-[-0.03em] sm:text-[26px]">Invita a tu gente y prepara el próximo pedido</h2>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#5f5a3a]">Comparte tu código PIKI con familiares y amigos. Cuando una persona nueva se registre y complete su primer pedido, tendrás envío gratis en tu próximo pedido.</p>
              {isAuthenticated && referralCode && <p className="mt-3 inline-flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-sm font-extrabold shadow-sm">Tu código <span className="rounded-md bg-[#171715] px-2 py-0.5 tracking-wider text-[#FFD72E]">{referralCode}</span></p>}
              {isAuthenticated && !referralCode && <p className="mt-3 text-xs font-semibold text-[#82753a]">Tu código personal aparecerá aquí en cuanto esté disponible en tu cuenta.</p>}
            </div>
            {!isAuthenticated ? (
              <button onClick={() => window.dispatchEvent(new CustomEvent("piki:open-customer-auth"))} className="inline-flex shrink-0 items-center justify-center gap-2 self-start rounded-full bg-[#171715] px-5 py-3 text-sm font-extrabold text-[#FFD72E] sm:self-center">Registrarme en PIKI <ArrowRight className="h-4 w-4" /></button>
            ) : referralCode ? (
              <div className="flex shrink-0 flex-wrap gap-2 self-start sm:self-center">
                <button type="button" onClick={() => void shareReferral()} className="inline-flex items-center justify-center gap-2 rounded-full bg-[#171715] px-5 py-3 text-sm font-extrabold text-[#FFD72E] transition hover:bg-black active:scale-[.98]"><Share2 className="h-4 w-4" /> Compartir</button>
                <button type="button" onClick={() => void copyReferralLink()} className="inline-flex items-center justify-center gap-2 rounded-full border border-[#171715] bg-white px-5 py-3 text-sm font-extrabold text-[#171715] transition hover:bg-[#faf6f0] active:scale-[.98]"><Copy className="h-4 w-4" /> Copiar enlace</button>
              </div>
            ) : null}
          </div>
        </section>

        <section id="como-funciona" className="mx-auto max-w-7xl px-4 pb-6 sm:px-6 lg:px-8">
          <h2 className="font-display text-3xl font-semibold tracking-[-0.03em] text-[#171715]">Pedir en PIKI es fácil</h2>
          <div className="mt-4 grid gap-3.5 md:grid-cols-3">
            {[
              { icon: MapPin, step: "Paso 1", title: "Introduce tu dirección", text: "Escribe tu calle y número para ver los comercios de tu zona." },
              { icon: Utensils, step: "Paso 2", title: "Elige tus platos favoritos", text: "Abre la carta del comercio y añade lo que te apetezca a la cesta." },
              { icon: Bike, step: "Paso 3", title: "Recíbelo en casa", text: `Paga con ${paymentLabel} y sigue tu pedido.` },
            ].map(({ icon: Icon, step, title, text }) => (
              <div key={step} className="rounded-[1.25rem] bg-[#fff7e6] p-5 text-[#171715]">
                <span className="mb-3 grid h-10 w-10 place-items-center rounded-xl bg-[#FFD72E]"><Icon className="h-5 w-5" /></span>
                <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#dc5c35]">{step}</p>
                <h3 className="mt-1 font-display text-[19px] font-semibold">{title}</h3>
                <p className="mt-1 text-[13px] text-[#5f5a3a]">{text}</p>
              </div>
            ))}
          </div>
          <div className="mt-8 grid gap-3.5 md:grid-cols-2">
            <a href="/partners" className="flex items-center justify-between gap-3 rounded-[1.25rem] bg-[#171715] p-6 text-white"><span><span className="block text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#ffd86a]">Para negocios</span><span className="mt-1.5 block font-display text-xl font-semibold">¿Tienes un restaurante? Hazte partner de PIKI</span></span><ArrowRight className="h-5 w-5 shrink-0" /></a>
            <a href="/riders" className="flex items-center justify-between gap-3 rounded-[1.25rem] bg-[#FFD72E] p-6 text-[#171715]"><span><span className="block text-[11px] font-extrabold uppercase tracking-[0.18em]">Para repartidores</span><span className="mt-1.5 block font-display text-xl font-semibold">¿Quieres repartir? Trabaja como rider con PIKI</span></span><ArrowRight className="h-5 w-5 shrink-0" /></a>
          </div>
        </section>

      </main>

      <footer className="border-t border-[#ece3d9] bg-white px-4 pb-32 pt-9 text-sm text-[#171715] sm:px-6 lg:px-8 lg:pb-12">
        <div className="mx-auto grid max-w-7xl gap-8 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div><div className="flex items-center gap-1.5"><img src="/piki-mascot-192.png" alt="" className="h-10 w-10 object-contain" /><span className="font-display text-2xl font-bold tracking-[-0.06em]">PIKI</span></div><p className="mt-2.5 max-w-[240px] text-[#5d6a60]">Comida a domicilio en Xàtiva. Consulta cobertura, oferta y condiciones actuales.</p></div>
          <nav aria-label="PIKI"><p className="mb-3 text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#5d6a60]">PIKI</p><div className="flex flex-col gap-2 font-bold"><a href="#como-funciona">Cómo funciona</a><a href="/cobertura">Cobertura</a><a href="/piki-club">PIKI Club</a><a href="/noticias">Noticias</a></div></nav>
          <nav aria-label="Trabaja con nosotros"><p className="mb-3 text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#5d6a60]">Trabaja con nosotros</p><div className="flex flex-col gap-2 font-bold"><a href="/partners">Hazte partner</a><a href="/riders">Trabaja como rider</a><a href="/unete">Únete a PIKI</a></div></nav>
          <nav aria-label="Ayuda"><p className="mb-3 text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#5d6a60]">Ayuda</p><div className="flex flex-col gap-2 font-bold"><a href="/legal/politica-privacidad/">Política de privacidad</a><a href="/legal/eliminacion-cuenta/">Eliminar mi cuenta</a></div></nav>
        </div>
      </footer>

      <div className="fixed bottom-0 left-0 right-0 z-20 border-t border-[#e8ded4] bg-[#FFFDF5]/95 px-4 py-3 backdrop-blur lg:hidden"><div className="flex gap-2 rounded-xl bg-[#171715] p-1.5 text-white shadow-lg"><button onClick={() => setCartOpen(true)} className="flex min-w-0 flex-1 items-center justify-between rounded-lg px-3 py-2.5 text-left transition hover:bg-white/10"><span className="flex min-w-0 items-center gap-2 text-sm font-bold"><ShoppingBag className="h-4 w-4 shrink-0" /><span className="truncate">{cartCount ? `${cartCount} en tu cesta` : "Tu cesta está vacía"}</span></span><span className="ml-2 shrink-0 text-sm font-extrabold">{cartCount ? (quoteReady ? money.format(total) : "Pendiente de cotización") : "Ver cesta"}</span></button>{!isAuthenticated && <button onClick={() => window.dispatchEvent(new CustomEvent("piki:open-customer-auth"))} className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-[#FFD72E] px-3 py-2.5 text-sm font-extrabold text-[#171715] transition hover:bg-[#ffe46a]" aria-label="Iniciar sesión"><LogIn className="h-4 w-4" /><span className="hidden xs:inline">Acceder</span></button>}</div></div>

      {selectedAnnouncement && <AnnouncementDetail announcement={selectedAnnouncement} onClose={() => setSelectedAnnouncementSlug(null)} />}
      {selectedRestaurant && isCustomerVisibleRestaurant(selectedRestaurant) && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#171715]/45 p-0 backdrop-blur-sm sm:p-4"
          onMouseDown={() => setSelectedRestaurant(null)}
        >
          <div
            className="relative flex max-h-[96vh] w-full max-w-[770px] flex-col overflow-hidden rounded-none bg-[#FFFDF5] shadow-2xl sm:rounded-[1.8rem]"
            onMouseDown={event => event.stopPropagation()}
          >
            <div className="relative h-[260px] shrink-0 overflow-hidden sm:h-[290px]">
              {selectedRestaurant.image ? (
                <img
                  src={selectedRestaurant.image}
                  alt={`Imagen de ${selectedRestaurant.name}`}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="h-full w-full bg-[radial-gradient(circle_at_top_left,#fff8d6,transparent_48%),linear-gradient(135deg,#e7e0d6,#f8f4ed)]" aria-hidden="true" />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#171715]/80 via-[#171715]/10 to-black/10" />
              <button
                onClick={() => setSelectedRestaurant(null)}
                className="absolute left-4 top-4 grid h-10 w-10 place-items-center rounded-full bg-white/95 text-[#171715] shadow-lg"
                aria-label="Cerrar carta"
              >
                <X className="h-5 w-5" />
              </button>
              <button
                onClick={() => setRestaurantInfoOpen(true)}
                className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-full bg-white/95 text-[#171715] shadow-lg"
                aria-label={`Información de ${selectedRestaurant.name}`}
              >
                <Info className="h-5 w-5" />
              </button>
              <div className="absolute bottom-5 left-6 right-6 text-white sm:left-8 sm:right-8">
                {(selectedRestaurant.cuisine || selectedRestaurant.category) && (
                  <p className="mb-2 text-xs font-extrabold uppercase tracking-[.16em] text-[#FFE88A]">
                    {[selectedRestaurant.cuisine, selectedRestaurant.category].filter(Boolean).join(" · ")}
                  </p>
                )}
                <h1 className="font-display text-4xl font-semibold leading-none tracking-[-.05em] sm:text-5xl">
                  {selectedRestaurant.name}
                </h1>
                {(typeof selectedRestaurant.rating === "number" || selectedRestaurant.eta || typeof selectedRestaurant.fee === "number") && (
                  <div className="mt-4 flex flex-wrap items-center gap-3 text-sm font-bold">
                    {typeof selectedRestaurant.rating === "number" && (
                      <span className="flex items-center gap-1">
                        <Star className="h-4 w-4 fill-[#f9b43d] text-[#f9b43d]" />
                        {selectedRestaurant.rating.toFixed(1)}
                        {typeof selectedRestaurant.reviews === "number" && ` (${selectedRestaurant.reviews})`}
                      </span>
                    )}
                    {selectedRestaurant.eta && <span>{selectedRestaurant.eta}</span>}
                    <span>Reparto sujeto a cotización de tu dirección</span>
                  </div>
                )}
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-6 sm:px-8 sm:py-7">
              {!isRestaurantOrderable(selectedRestaurant) && <div className="mb-5 rounded-2xl border border-[#eadfce] bg-[#fff8d9] p-4"><p className="text-sm font-extrabold">Cerrado ahora · consulta la carta completa</p><p className="mt-1 text-sm text-[#68746a]">Elige una franja de apertura para programar tu pedido. No se enviará al dispatch antes de esa hora.</p><label className="mt-3 block text-sm font-bold">Programar pedido<select value={scheduledFor ?? ""} onChange={event => setScheduledFor(event.target.value || null)} className="mt-2 w-full rounded-xl border border-[#e5dbd0] bg-white px-3 py-3 text-sm font-bold"><option value="">Selecciona una franja</option>{nextOpeningSlots(selectedRestaurant).map(slot => <option key={slot.value} value={slot.value}>{slot.label}</option>)}</select></label></div>}
              <div className="flex items-start justify-between gap-4">
                {selectedRestaurant.tagline && (
                  <p className="max-w-2xl text-sm leading-relaxed text-[#647166] sm:text-base">
                    {selectedRestaurant.tagline}
                  </p>
                )}
                <span className="hidden shrink-0 rounded-full bg-[#FFF2AD] px-3 py-1.5 text-xs font-bold text-[#171715] sm:inline-flex">
                  Entrega sostenible
                </span>
              </div>
              <button
                type="button"
                onClick={() => setRestaurantInfoOpen(true)}
                className="mt-4 inline-flex items-center gap-2 text-sm font-extrabold text-[#315b3f] underline decoration-[#b7cdb0] underline-offset-4"
              >
                <Info className="h-4 w-4" /> Ver información del establecimiento
              </button>
              <div className="mt-7 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[.16em] text-[#dc5c35]">
                    Carta completa
                  </p>
                  <h2 className="mt-1 font-display text-3xl font-semibold tracking-[-.04em]">
                    Lo más pedido
                  </h2>
                </div>
                <span className="text-xs font-bold text-[#7a887b]">
                  {selectedRestaurant.menu.length} productos
                </span>
              </div>
              <div className="mt-5 space-y-8">
                {menuSections.map(section => (
                  <section key={section.label} aria-labelledby={`menu-section-${section.label}`}>
                    <div className="mb-3 flex items-center gap-3">
                      <h3 id={`menu-section-${section.label}`} className="font-display text-2xl font-semibold tracking-[-.04em] text-[#263229]">
                        {section.label}
                      </h3>
                      <span className="rounded-full bg-[#f2eee7] px-2.5 py-1 text-[11px] font-bold text-[#68746a]">
                        {section.items.length}
                      </span>
                    </div>
                    <div className="space-y-3">
                      {section.items.map((item: MenuItem) => {
                        const quantity = (cartRestaurant?.id === selectedRestaurant.id ? cart : [])
                          .filter(line => line.item.id === item.id)
                          .reduce((sum, line) => sum + line.quantity, 0);
                        const hasCustomisation = Boolean(item.modifierGroups?.length);
                        // Productos sin opciones (p. ej. bebidas): se añaden directamente con selector de unidades.
                        const simpleLineKey = selectionKey(item.id, []);
                        const simpleQuantity =
                          (cartRestaurant?.id === selectedRestaurant.id ? cart.find(line => line.key === simpleLineKey)?.quantity : 0) ?? 0;
                        return (
                          <article
                            key={item.id}
                            className="flex gap-4 rounded-2xl border border-[#e5dbd0] bg-white p-4 shadow-[0_4px_12px_rgba(61,49,36,.04)] transition hover:border-[#c9d5bf]"
                          >
                            {item.image && (
                              <img src={item.image} alt="" className="h-24 w-24 shrink-0 rounded-xl object-cover" loading="lazy" />
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <h4 className="text-base font-extrabold text-[#263229]">{item.name}</h4>
                                {item.popular && <span className="rounded-full bg-[#ffe6dc] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-[#c14f2d]">Top</span>}
                                {item.vegetarian && <Leaf className="h-3.5 w-3.5 text-[#4f883c]" />}
                              </div>
                              <p className="mt-1 text-sm leading-relaxed text-[#68746a]">{item.description || "Preparado al momento con ingredientes seleccionados."}</p>
                              <ProductAllergens allergens={item.allergens} />
                              <p className="mt-2 text-sm font-extrabold text-[#263229]">{money.format(item.price)}</p>
                              {hasCustomisation && <p className="mt-1 text-xs font-semibold text-[#7a887b]">Personalizable · elige tus complementos</p>}
                              {quantity > 0 && <p className="mt-1 text-xs font-bold text-[#526952]">{quantity} en tu cesta</p>}
                            </div>
                            {hasCustomisation ? (
                              <button
                                disabled={!isMenuItemOrderable(item) || (!isRestaurantOrderable(selectedRestaurant) && !scheduledFor)}
                                onClick={() => { if (isMenuItemOrderable(item) && (isRestaurantOrderable(selectedRestaurant) || scheduledFor)) setCustomizing({ restaurant: selectedRestaurant, item }); }}
                                className="flex shrink-0 self-center items-center gap-1.5 rounded-xl bg-[#171715] px-3 py-2.5 text-xs font-extrabold text-white transition hover:bg-black active:scale-95"
                                aria-label={`Personalizar y añadir ${item.name}`}
                              >
                                <Plus className="h-4 w-4" /> Añadir
                              </button>
                            ) : simpleQuantity > 0 ? (
                              <div className="shrink-0 self-center">
                                <QuantityControl
                                  quantity={simpleQuantity}
                                  onChange={next => changeQuantity(simpleLineKey, Math.min(20, next))}
                                />
                              </div>
                            ) : (
                              <button
                                disabled={!isMenuItemOrderable(item) || (!isRestaurantOrderable(selectedRestaurant) && !scheduledFor)}
                                onClick={() => addItem(selectedRestaurant, item, [], 1, true)}
                                className="grid h-9 w-9 shrink-0 self-center place-items-center rounded-full bg-[#FFD72E] text-[#171715] shadow-sm transition hover:bg-[#E8C600] active:scale-95"
                                aria-label={`Añadir ${item.name}`}
                              >
                                <Plus className="h-5 w-5" />
                              </button>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>
            </div>
            {cartCount > 0 && (
              <div className="shrink-0 border-t border-[#e8ded4] bg-[#FFFDF5] p-4 sm:p-5">
                <button
                  onClick={() => {
                    setSelectedRestaurant(null);
                    setCartOpen(true);
                  }}
                  className="flex w-full items-center justify-between rounded-xl bg-[#171715] px-5 py-3.5 text-sm font-extrabold text-white shadow-lg transition hover:bg-black"
                >
                  <span>Añade productos a la cesta · {cartCount}</span>
                  <span className="flex items-center gap-2">
                    Ver cesta <ArrowRight className="h-4 w-4" />
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {customizing && (
        <ProductCustomizer
          item={customizing.item}
          restaurant={customizing.restaurant}
          onClose={() => setCustomizing(null)}
          onAdd={selections =>
            addItem(customizing.restaurant, customizing.item, selections)
          }
          />
      )}

      {restaurantInfoOpen && selectedRestaurant && (
        <RestaurantInfoModal
          restaurant={selectedRestaurant}
          onClose={() => setRestaurantInfoOpen(false)}
        />
      )}

      {cartOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#171715]/35 backdrop-blur-sm"
          onMouseDown={() => setCartOpen(false)}
        >
          <aside
            onMouseDown={event => event.stopPropagation()}
            className="ml-auto flex h-full w-full max-w-md flex-col bg-[#FFFDF5] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#ece2d8] p-5">
              <div>
                <p className="text-xs font-bold uppercase tracking-[.16em] text-[#dc5c35]">
                  Tu selección
                </p>
                <h2 className="font-display text-3xl font-semibold tracking-[-.05em]">
                  La cesta
                </h2>
              </div>
              <button
                onClick={() => setCartOpen(false)}
                className="grid h-10 w-10 place-items-center rounded-full border border-[#e5dbd0] bg-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {cartRestaurant && cart.length ? (
              <>
                <div className="flex-1 overflow-y-auto p-5">
                  <div className="mb-5 flex items-center gap-3 rounded-2xl bg-[#FFF4BE] p-3">
                    <div className="grid h-9 w-9 place-items-center rounded-xl bg-[#171715] text-white">
                      <Store className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-[#617162]">
                        Pedido de
                      </p>
                      <p className="text-sm font-extrabold">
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
                              <p className="mt-0.5 text-xs leading-relaxed text-[#68746a]">
                                {options.join(" · ")}
                              </p>
                            )}
                            <p className="mt-1 text-sm text-[#68746a]">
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
                <div className="border-t border-[#ece2d8] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
                  <div className="mb-4 rounded-2xl border border-[#e9dfd5] bg-white p-3">
                    <label htmlFor="coupon-code" className="block text-xs font-bold text-[#526052]">¿Tienes un código de descuento?</label>
                    <div className="mt-1.5 flex gap-2">
                      <input
                        id="coupon-code"
                        value={couponInput}
                        onChange={(event) => setCouponInput(event.target.value.toUpperCase().replace(/\s/g, ""))}
                        onKeyDown={(event) => { if (event.key === "Enter" && !appliedCoupon && couponInput) applyCoupon(couponInput); }}
                        disabled={Boolean(appliedCoupon)}
                        maxLength={32}
                        autoCapitalize="characters"
                        autoComplete="off"
                        placeholder="PIKI5"
                        className="min-w-0 flex-1 rounded-xl border border-[#e9dfd5] bg-[#fbfdf8] px-3 py-2.5 text-sm font-bold tracking-wider outline-none focus:border-[#FFD72E] disabled:opacity-70"
                      />
                      {appliedCoupon ? (
                        <button type="button" onClick={removeCoupon} className="shrink-0 rounded-xl border border-[#d8cec2] bg-white px-4 py-2.5 text-xs font-extrabold text-[#171715] transition hover:bg-[#faf6f0]">Quitar</button>
                      ) : (
                        <button type="button" onClick={() => applyCoupon(couponInput)} disabled={!couponInput} className="shrink-0 rounded-xl bg-[#171715] px-4 py-2.5 text-xs font-extrabold text-[#FFD72E] transition hover:bg-black disabled:opacity-50">Aplicar</button>
                      )}
                    </div>
                    {appliedCoupon && (
                      <p role="status" aria-live="polite" className={`mt-2 text-xs font-bold ${quoteQuery.isError ? "text-[#a04b35]" : "text-[#526952]"}`}>
                        {quoteQuery.isError
                          ? `No se pudo aplicar ${appliedCoupon}: ${quoteQuery.error.message}`
                          : quoteQuery.isFetching
                            ? `Comprobando ${appliedCoupon}…`
                            : `Código ${appliedCoupon} incluido. Si es válido, verás el descuento en el desglose.`}
                      </p>
                    )}
                  </div>
                  <div className="mb-4">
                    <CheckoutBreakdown
                      quote={quoteQuery.data}
                      ready={quoteReady}
                      subtotalCents={subtotalCents}
                      message={quoteMessage}
                    />
                    {!quoteReady && <div className="mt-3 flex gap-3 text-xs font-bold"><button type="button" onClick={() => { setCartOpen(false); openAddressDialog(); }} className="underline">Revisar dirección</button><button type="button" onClick={() => void quoteQuery.refetch()} disabled={!basketValid || quoteQuery.isFetching} className="underline">Actualizar cotización</button></div>}
                    {basket.invalidReason && <button type="button" onClick={() => setBasket(emptyBasket)} className="mt-3 text-xs font-bold underline">Vaciar cesta no disponible</button>}
                  </div>
                  <button
                    onClick={() => {
                      setCartOpen(false);
                      setSelectedRestaurant(cartRestaurant);
                    }}
                    className="mb-3 flex w-full items-center justify-center gap-2 rounded-xl border border-[#d8cec2] bg-white py-3 text-sm font-extrabold text-[#171715] transition hover:bg-[#faf6f0] active:scale-[.98]"
                  >
                    <Plus className="h-4 w-4" /> Seguir añadiendo productos
                  </button>
                  <button
                    disabled={!quoteReady}
                    onClick={() => {
                      setCartOpen(false);
                      setCheckoutOpen(true);
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#FFD72E] py-3.5 text-sm font-extrabold text-white shadow-[0_10px_20px_rgba(255,107,61,.22)] transition hover:bg-[#E8C600] active:scale-[.98]"
                  >
                    Continuar al pago <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center px-9 text-center">
                <div className="relative grid h-16 w-16 place-items-center rounded-[1.4rem] bg-[#f2e9df] text-[#b5724c]">
                  <img className="piki-season-empty-mascot piki-season-empty-mascot--cart" src="/season/christmas-bee-badge.png" alt="" aria-hidden="true" width={88} height={88} loading="lazy" decoding="async" />
                  <ShoppingBag className="h-7 w-7" />
                </div>
                <h3 className="mt-5 font-display text-3xl font-semibold tracking-[-.05em]">
                  Aún no hay nada
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#68746a]">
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
                  className="mt-6 rounded-full bg-[#171715] px-5 py-2.5 text-sm font-bold text-white"
                >
                  Explorar restaurantes
                </button>
              </div>
            )}
          </aside>
        </div>
      )}

      {checkoutOpen && <div onInputCapture={checkoutJingle.interrupt} className="fixed inset-0 z-[60] grid place-items-end bg-[#171715]/45 p-0 backdrop-blur-sm sm:place-items-center sm:p-6" data-piki-sensitive-activity="true"><div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-t-[2rem] bg-[#FFFDF5] p-6 pb-28 shadow-2xl sm:max-h-[88dvh] sm:rounded-[2rem] sm:p-8 sm:pb-8"><div className="flex items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[.16em] text-[#dc5c35]">Revisión final</p><h2 className="font-display text-3xl font-semibold tracking-[-.05em]">Casi en camino</h2></div><button type="button" aria-label="Cerrar checkout" onClick={() => { checkoutJingle.stopPending(); setCheckoutOpen(false); }} className="grid h-9 w-9 place-items-center rounded-full border border-[#e5dbd0] bg-white"><X className="h-4 w-4" /></button></div><div className="piki-season-checkout-note mt-4 flex items-center gap-3 rounded-2xl border px-4 py-3 text-sm"><img src="/season/christmas-bee-badge.png" alt="" aria-hidden="true" width={42} height={42} loading="lazy" decoding="async" /><p><strong>PIKI va en ruta navideña.</strong> Confirma los datos de tu pedido y los comercios disponibles para tu dirección.</p></div><div className="mt-6 space-y-4"><div className="rounded-2xl border border-[#e9dfd5] bg-white p-4"><div className="flex items-center gap-3"><MapPin className="h-5 w-5 text-[#FFD72E]" /><div className="min-w-0 flex-1"><p className="text-xs font-bold text-[#69756a]">Entregar en</p><p className="truncate text-sm font-extrabold">{address}</p></div><button onClick={() => { setCheckoutOpen(false); setAddressOpen(true); }} className="text-xs font-extrabold text-[#171715]">Cambiar</button></div></div><label className="block rounded-2xl border border-[#e9dfd5] bg-white p-4"><span className="block text-sm font-extrabold text-[#314037]">Nota para el Rider <span className="font-semibold text-[#718076]">(opcional)</span></span><span className="mt-1 block text-xs leading-relaxed text-[#718076]">Solo la verá el Rider asignado y Soporte si hay una incidencia.</span><textarea value={deliveryNote} onChange={(event) => setDeliveryNote(event.target.value)} maxLength={500} rows={3} placeholder="Ej.: llamar al timbre, dejar en recepción…" className="mt-3 w-full resize-none rounded-xl border border-[#e1e7de] bg-[#fbfdf8] px-3 py-2.5 text-sm outline-none focus:border-[#FFD72E]" /></label><section className="rounded-2xl border border-[#e9dfd5] bg-white p-4"><div className="mb-3 flex items-center gap-3"><CreditCard className="h-5 w-5 text-[#171715]" /><div><p className="text-xs font-bold text-[#69756a]">Método de pago</p><p className="text-sm font-extrabold">Elige cómo quieres pagar</p></div></div><div className="space-y-2">{([
  ["stripe", "Tarjeta", "Pago online seguro mediante Stripe.", CreditCard, true],
  ["bizum", "Bizum", "Solicitud con Bizum pendiente de confirmación por PIKI. No confirma el pago ni el envío.", CreditCard, true],
  ["cash", "Contrarreembolso · efectivo al Rider", cashWithoutCardAvailable ? "Pago en efectivo al recibir, sin garantía con tarjeta según la política publicada de este comercio. El servidor debe aprobar el pedido." : COD_UNAVAILABLE_MESSAGE, Banknote, isCustomerCheckoutMethodEnabled("cash", cashPaymentsEnabled) && cashWithoutCardAvailable],
  ] as const).filter(([method]) => allowedPaymentMethods.includes(method)).map(([method, title, note, Icon, enabled]) => <button type="button" key={method} disabled={!enabled} onClick={() => enabled && setPaymentMethod(method)} className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition ${effectivePaymentMethod === method ? "border-[#171715] bg-[#FFF4BE] shadow-sm" : "border-[#ebe3da]"} ${enabled ? "hover:border-[#c6b8a9]" : "cursor-not-allowed opacity-55"}`}><span className={`mt-0.5 grid h-5 w-5 place-items-center rounded-full border-2 ${effectivePaymentMethod === method ? "border-[#171715] bg-[#171715]" : "border-[#b9b2a9] bg-white"}`}>{effectivePaymentMethod === method && <Check className="h-3 w-3 text-white" />}</span><Icon className="mt-0.5 h-4 w-4 shrink-0" /><span><span className="block text-sm font-extrabold">{title}{!enabled && <span className="ml-2 text-[10px] uppercase tracking-wide text-[#a04b35]">No disponible</span>}</span><span className="mt-0.5 block text-xs leading-relaxed text-[#68756a]">{note}</span></span></button>)}</div>{!effectivePaymentMethod && <p role="status" className="mt-3 text-xs text-[#a04b35]">{quoteMessage}</p>}</section>{appliedCoupon && <div className="flex items-center justify-between rounded-xl border border-[#e9dfd5] bg-white px-4 py-3 text-sm"><span className="font-bold">Cupón <span className="rounded-md bg-[#171715] px-2 py-0.5 tracking-wider text-[#FFD72E]">{appliedCoupon}</span></span><span className="text-xs font-semibold text-[#68756a]">Descuento incluido en el total cotizado</span></div>}<div className="flex items-center justify-between rounded-xl bg-[#f3eee7] px-4 py-3"><span className="text-sm font-bold">{quoteReady ? "Total cotizado" : "Cotización pendiente"}</span><span className="text-lg font-extrabold">{quoteReady ? money.format(total) : "—"}</span></div></div><CheckoutSoundControl soundEnabled={checkoutJingle.soundEnabled} soundUnavailable={checkoutJingle.soundUnavailable} onToggle={checkoutJingle.toggleSoundFromGesture} /><button disabled={!quoteReady || checkoutMutation.isPending || !isCustomerCheckoutMethodEnabled(paymentMethod, cashPaymentsEnabled) || (paymentMethod === "cash" && !cashWithoutCardAvailable) || !effectivePaymentMethod} onClick={submitOrder} className="sticky bottom-0 z-10 mt-4 w-full mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-[#FFD72E] py-3.5 text-sm font-extrabold text-white transition hover:bg-[#E8C600] disabled:opacity-60">{checkoutMutation.isPending ? "Iniciando checkout…" : effectivePaymentMethod === "stripe" ? "Continuar al pago seguro" : effectivePaymentMethod === "bizum" ? "Solicitar pedido con Bizum" : cashPaymentsEnabled ? "Confirmar pedido en efectivo" : "Efectivo temporalmente no disponible"}<ArrowRight className="h-4 w-4" /></button><p className="mt-3 text-center text-xs leading-relaxed text-[#7b857d]">{effectivePaymentMethod === "cash" && cashWithoutCardAvailable ? "Pagarás en efectivo al recibir. No se solicitará una tarjeta para este pedido si el servidor aprueba la política publicada. " : "Sólo puedes continuar con una cotización válida de PIKI. "}Sólo se ofrecen métodos publicados para este comercio y su modalidad de entrega.</p></div></div>}

      {addressOpen && <div className="fixed inset-0 z-[70] grid place-items-center bg-[#171715]/45 p-5 backdrop-blur-sm" data-piki-sensitive-activity="true"><div className="w-full max-w-md rounded-[2rem] bg-[#FFFDF5] p-6 shadow-2xl"><div className="flex items-start justify-between"><div><p className="text-xs font-bold uppercase tracking-[.16em] text-[#dc5c35]">Zona de entrega</p><h2 className="font-display text-3xl font-semibold tracking-[-.05em]">¿Dónde estás?</h2><p className="mt-1 text-xs text-[#68746a]">Busca una dirección de España. Encontrarla no confirma cobertura de reparto.</p></div><button onClick={() => setAddressOpen(false)} className="grid h-9 w-9 place-items-center rounded-full border border-[#e5dbd0] bg-white"><X className="h-4 w-4" /></button></div><div className="mt-5 flex items-center justify-between gap-3 rounded-2xl border border-[#e9dfd5] bg-[#f8fbf6] p-3 md:hidden"><div><p className="text-sm font-extrabold text-[#314037]">Usar mi ubicación actual</p><p className="text-xs text-[#68746a]">Se solicitará GPS real solo para este pedido.</p></div><button type="button" onClick={useDeviceLocation} disabled={deviceLocationBusy} className="rounded-xl bg-[#171715] px-3 py-2 text-xs font-extrabold text-white disabled:opacity-60">{deviceLocationBusy ? "Localizando…" : "Usar GPS"}</button></div><div className="mt-3 rounded-2xl border border-[#e9dfd5] bg-white p-3"><label className="flex items-center gap-3"><MapPin className="h-5 w-5 text-[#FFD72E]" /><input autoFocus value={addressDraft} onChange={(event) => { setAddressDraft(event.target.value); setDraftDeliveryLocation(null); setDraftMunicipality(null); }} className="min-w-0 flex-1 bg-transparent text-sm font-semibold outline-none" aria-label="Calle, número, localidad o código postal" placeholder="Calle, número, localidad o CP" /></label></div><div className="mt-3 grid grid-cols-2 gap-2"><label className="block"><span className="mb-1 block text-[11px] font-bold text-[#526052]">Código postal</span><input value={addressPostalCode} onChange={(event) => { setAddressPostalCode(event.target.value.replace(/\D/g, "").slice(0, 5)); setDraftDeliveryLocation(null); setDraftMunicipality(null); }} inputMode="numeric" placeholder="46819" className="w-full rounded-xl border border-[#e9dfd5] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#FFD72E]" /></label><label className="block"><span className="mb-1 block text-[11px] font-bold text-[#526052]">Localidad</span><input value={addressLocality} onChange={(event) => { setAddressLocality(event.target.value); setDraftDeliveryLocation(null); setDraftMunicipality(null); }} placeholder="Novetlè" className="w-full rounded-xl border border-[#e9dfd5] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#FFD72E]" /></label></div><div className="mt-2 grid grid-cols-3 gap-2"><label className="block"><span className="mb-1 block text-[11px] font-bold text-[#526052]">Portal</span><input value={addressPortal} onChange={(event) => setAddressPortal(event.target.value)} inputMode="numeric" placeholder="12" className="w-full rounded-xl border border-[#e9dfd5] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#FFD72E]" /></label><label className="block"><span className="mb-1 block text-[11px] font-bold text-[#526052]">Planta</span><input value={addressFloor} onChange={(event) => setAddressFloor(event.target.value)} placeholder="2ª" className="w-full rounded-xl border border-[#e9dfd5] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#FFD72E]" /></label><label className="block"><span className="mb-1 block text-[11px] font-bold text-[#526052]">Puerta</span><input value={addressDoor} onChange={(event) => setAddressDoor(event.target.value)} placeholder="B" className="w-full rounded-xl border border-[#e9dfd5] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#FFD72E]" /></label></div>{locationsLoading && <p className="mt-3 text-xs font-semibold text-[#68746a]">Buscando calles y localidades…</p>}{locationSuggestions.length > 0 && <div className="mt-2 max-h-52 overflow-y-auto rounded-2xl border border-[#e9dfd5] bg-white p-1">{locationSuggestions.map((suggestion) => <button key={`${suggestion.latitude}-${suggestion.longitude}-${suggestion.label}`} disabled={!usableDeliverySuggestion(suggestion)} onClick={() => { if (!usableDeliverySuggestion(suggestion)) return; setAddressDraft(suggestion.label); setDraftDeliveryLocation({ latitude: suggestion.latitude, longitude: suggestion.longitude }); setDraftMunicipality(structuredMunicipality(suggestion)); setLocationSuggestions([]); }} className="flex w-full items-start gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-[#314037] hover:bg-[#FFF4BE]"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#dc5c35]" /><span>{suggestion.label}</span></button>)}</div>}<div className="mt-3 flex items-start gap-2 rounded-xl bg-[#FFF4BE] p-3 text-xs leading-relaxed text-[#526952]"><Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#171715]" />La selección y los tiempos se ajustan a tu zona. Los resultados proceden del buscador geográfico de PIKI.</div><button onClick={() => void saveSelectedAddress()} disabled={saveDeliveryAddress.isPending || addressResolving} className="mt-6 w-full rounded-xl bg-[#171715] py-3.5 text-sm font-extrabold text-white transition hover:bg-[#050505] disabled:opacity-60">{addressResolving ? "Verificando dirección…" : saveDeliveryAddress.isPending ? "Guardando dirección…" : "Guardar esta dirección"}</button><p className="mt-3 text-center text-xs leading-relaxed text-[#7b857d]">La guardaremos para tus próximos envíos. Puedes modificarla cuando quieras.</p></div></div>}


      {tracking && <div className="fixed inset-0 z-[80] grid place-items-center bg-[#171715]/45 p-4 backdrop-blur-sm" data-piki-sensitive-activity="true"><div className="w-full max-w-md overflow-hidden rounded-[2rem] bg-[#FFFDF5] shadow-2xl"><div className="relative overflow-hidden bg-[#171715] p-6 text-white"><div className="absolute -right-12 -top-10 h-44 w-44 rounded-full border-[24px] border-white/10" /><button type="button" onClick={(event) => { event.preventDefault(); event.stopPropagation(); closeTracking(); }} className="absolute right-5 top-5 grid h-9 w-9 place-items-center rounded-full bg-white/15" aria-label="Cerrar seguimiento"><X className="h-4 w-4" /></button><p className="relative text-xs font-bold uppercase tracking-[.16em] text-[#cfe1c8]">{visibleTrackingReference ? `Pedido ${visibleTrackingReference}` : "Pedido en seguimiento"}</p><h2 className="relative mt-2 font-display text-3xl font-semibold tracking-[-.05em]">{trackingHeadline}</h2><p className="relative mt-2 text-sm text-[#e3efe0]">{tracking.restaurant} · {readyForPickup ? "pendiente de recogida" : `llegada estimada ${tracking.eta}`}</p></div><div className="p-6"><div className="relative grid grid-cols-3 before:absolute before:left-[16.5%] before:right-[16.5%] before:top-5 before:h-0.5 before:bg-[#dfe6dc]">{([{ label: trackingFulfillmentVerified ? (cashWithoutCardApproved ? "Registrado" : "Confirmado") : "Pago por verificar", icon: Check, state: "confirmed" }, { label: "En cocina", icon: Utensils, state: "preparing" }, { label: "En ruta", icon: Bike, state: "onway" }] as const).map(({ label, icon: Icon, state }, index) => { const active = trackingFulfillmentVerified && ["confirmed", "preparing", "onway"].indexOf(tracking.stage) >= index; return <div key={state} className="relative z-10 flex flex-col items-center gap-2 text-center"><div className={`grid h-10 w-10 place-items-center rounded-full border-4 border-[#FFFDF5] ${active ? "bg-[#FFD72E] text-white" : "bg-[#dfe6dc] text-[#758275]"}`}><Icon className="h-4 w-4" /></div><span className={`text-xs font-bold ${active ? "text-[#263229]" : "text-[#879187]"}`}>{label}</span></div>; })}</div>{(isCheckoutReturn || !trackingFulfillmentVerified || cashWithoutCardApproved) && <div role="status" aria-live="polite" className="mt-5 rounded-2xl border border-[#eadfce] bg-[#fff8d9] p-4"><strong>{trackingLookupFailed ? "Pedido no verificado" : trackingPaymentMessage.title}</strong><p className="mt-1 text-sm">{trackingLookupFailed ? "No se pudo verificar este pedido con tu cuenta. La referencia no confirma su existencia ni el pago; consulta Mis pedidos o soporte antes de repetir la compra." : trackingPaymentMessage.description}</p></div>}{readyForPickup && <div className="mt-5 rounded-2xl border border-[#cfe3cd] bg-[#eef9ec] p-4"><p className="text-xs font-extrabold uppercase tracking-[.14em] text-[#35683b]">Listo para recoger</p><p className="mt-1 text-sm font-semibold text-[#314037]">El establecimiento ha terminado el pedido. Estar listo no confirma por sí solo que haya una oferta Rider.</p></div>}{cashNeedsGuaranteeVerification && (<div className="mt-5"><CodCardGuarantee orderId={tracking.id} orderCode={tracking.shortOrderNumber ?? liveTracking?.shortOrderNumber ?? null} totalCents={trackingTotalCents ?? 0} /></div>)}{isCashTracking && <div className="mt-5 rounded-2xl border border-[#eadfce] bg-[#fff8d9] p-4"><p className="text-xs font-extrabold uppercase tracking-[.14em] text-[#bd4f2e]">{trackingPayment?.paymentState === "paid" ? "Efectivo cobrado al entregar" : "Contrarreembolso"}</p><p className="mt-1 text-sm font-semibold text-[#314037]">{trackingPayment?.paymentState === "paid" ? `El Rider registró el cobro de ${trackingTotalCents == null ? "el importe del pedido" : money.format(trackingTotalCents / 100)}.` : cashWithoutCardApproved ? "Este pedido fue aprobado sin garantía con tarjeta. Paga al recibir; el servidor todavía no registra el cobro." : "Este pedido es en efectivo. La garantía y el cobro deben verificarse en el servidor; esta pantalla no autoriza la tarjeta ni confirma que se haya realizado un cargo."}</p></div>}<CustomerLiveTracking isAuthenticated={isAuthenticated} tracking={riderTracking} loading={customerTracking.isLoading && orderTrackingQuery.isLoading} />
              {liveTracking?.status === "delivered" && <section className="mt-5 rounded-2xl border border-[#f0df9f] bg-[#fff9dc] p-4"><p className="text-xs font-extrabold uppercase tracking-[.14em] text-[#8b7110]">Reconoce a tu Rider</p><h3 className="mt-1 text-lg font-extrabold text-[#314037]">¿Quieres dejarle una propina?</h3><p className="mt-1 text-xs leading-relaxed text-[#69756a]">El 100% va para el Rider. El pago se procesa de forma segura con Stripe y no se añade a la tarjeta del pedido.</p><div className="mt-3 grid grid-cols-4 gap-2">{[100, 200, 300, 500].map((tip) => <button key={tip} type="button" disabled={Boolean(liveTracking.tipCents) || tipCheckoutMutation.isPending} onClick={() => { setSelectedTipCents(tip); tipCheckoutMutation.mutate({ id: tracking.id, tipCents: tip }); }} className={`rounded-xl border px-2 py-2 text-sm font-extrabold ${selectedTipCents === tip ? "border-[#171715] bg-[#171715] text-white" : "border-[#e5dba8] bg-white text-[#314037]"}`}>{money.format(tip / 100)}</button>)}</div>{Boolean(liveTracking.tipCents) && <p className="mt-3 text-xs font-bold text-[#35683b]">Propina enviada · gracias por apoyar a tu Rider.</p>}</section>}{trackingFulfillmentVerified && tracking?.id && <PostOrderClub orderId={String(tracking.id)} />}
              <button onClick={() => setChatOpen(true)} disabled={!isAuthenticated || !customerChatAvailable(liveTracking?.status)} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl border border-[#d8e4d3] bg-white py-3 text-sm font-extrabold text-[#314037] disabled:cursor-not-allowed disabled:opacity-50"><MessageCircle className="h-4 w-4" /> Chat con tu rider</button>{chatOpen && <OrderChat orderId={tracking.id} isAuthenticated={isAuthenticated} onClose={() => setChatOpen(false)} />}<div className="mt-5 rounded-2xl bg-white p-4 shadow-[0_6px_18px_rgba(53,45,35,.06)]"><div className="flex items-center gap-3"><div className="grid h-10 w-10 place-items-center rounded-xl bg-[#ffe8df] text-[#d45731]"><PackageCheck className="h-5 w-5" /></div><div><p className="text-sm font-extrabold">Sigue disfrutando del día</p><p className="mt-0.5 text-xs text-[#6c786e]">{trackingFulfillmentVerified ? "Consulta aquí la asignación y el estado del reparto." : "Verifica el pedido y el pago antes de dar el envío por confirmado."}</p></div></div></div><button type="button" onClick={(event) => { event.preventDefault(); event.stopPropagation(); closeTracking(); }} className="mt-5 w-full rounded-xl border border-[#ded5cb] bg-white py-3 text-sm font-extrabold text-[#314037]">Seguir explorando</button></div></div></div>}
      {tracking && <DeliveryCredentials orderId={tracking.id} status={liveTracking?.status} />}

      <AccountHub />

      <footer className="block border-t border-[#ede3d9] bg-[#f6efe6] px-4 py-8 sm:px-6 sm:py-10"><div className="mx-auto flex max-w-7xl flex-col gap-4 md:flex-row md:items-center md:justify-between"><div><div className="flex items-center gap-2"><span className="grid h-8 w-8 place-items-center rounded-[11px] bg-[#FFD72E] text-sm font-black text-[#171715]">P</span><span className="font-display text-xl font-bold tracking-[-.06em]">PIKI</span></div><p className="mt-2 text-sm text-[#68756a]">Comida a domicilio en Xàtiva. Consulta la cobertura, oferta y condiciones actuales.</p></div><nav className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-extrabold text-[#171715]" aria-label="Enlaces informativos"><a href="/comida-a-domicilio-xativa" className="underline decoration-[#FFD72E] decoration-2 underline-offset-4">Cómo funciona PIKI</a><a href="/noticias" className="underline decoration-[#FFD72E] decoration-2 underline-offset-4">Noticias PIKI</a></nav></div></footer>
    </div>
  );
}

function OrderChat({ orderId, isAuthenticated, onClose }: { orderId: string; isAuthenticated: boolean; onClose: () => void }) {
  const [body, setBody] = useState("");
  const { data: messages = [], isLoading, isError: messagesError } = trpc.order.messages.useQuery({ id: orderId }, { enabled: isAuthenticated, refetchInterval: customerPollingInterval(4_000, { pauseWhenHidden: false }), refetchIntervalInBackground: true, retry: false });
  const send = trpc.order.sendMessage.useMutation({ onSuccess: () => setBody(""), onError: (error) => toast.error("Mensaje no enviado", { description: error.message }) });
  if (!isAuthenticated) return null;
  return <div className="fixed inset-0 z-[95] grid place-items-center bg-[#171715]/55 p-4 backdrop-blur-sm"><section role="dialog" aria-modal="true" aria-label="Chat con el rider" className="flex max-h-[78vh] w-full max-w-md flex-col overflow-hidden rounded-[1.75rem] bg-[#FFFDF5] shadow-2xl"><div className="flex items-center justify-between border-b border-[#e2eadf] p-4"><div className="flex items-center gap-2"><MessageCircle className="h-4 w-4 text-[#315b3f]" /><div><p className="text-sm font-extrabold">Chat con tu rider</p><p className="text-xs text-[#6c786e]">Mensajes privados mientras el pedido está en reparto.</p></div></div><button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full border border-[#dce6d8] bg-white" aria-label="Cerrar chat"><X className="h-4 w-4" /></button></div><div className="p-4"><div className="mt-3 max-h-36 space-y-2 overflow-y-auto">{messagesError ? <p role="alert" className="text-xs text-[#a04b35]">No se pudo actualizar la conversación.</p> : isLoading ? <p className="text-xs text-[#718076]">Cargando conversación…</p> : messages.length ? messages.map((message) => <div key={message.id} className={`rounded-xl px-3 py-2 text-xs ${message.senderRole === "customer" ? "ml-8 bg-[#fff4be]" : "mr-8 bg-[#f2f6ef]"}`}><p>{message.body}</p><span className="mt-1 block text-[10px] text-[#718076]">{new Date(message.createdAt).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}</span></div>) : <p className="text-xs text-[#718076]">Todavía no hay mensajes.</p>}</div><form className="mt-3 flex gap-2" onSubmit={(event) => { event.preventDefault(); if (body.trim()) send.mutate({ id: orderId, body: body.trim() }); }}><input value={body} onChange={(event) => setBody(event.target.value)} maxLength={500} placeholder="Escribe un mensaje…" className="min-w-0 flex-1 rounded-xl border border-[#e2eadf] px-3 py-2 text-xs outline-none focus:border-[#315b3f]" disabled={send.isPending} /><button className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#171715] text-white disabled:opacity-50" disabled={!body.trim() || send.isPending} aria-label="Enviar mensaje"><MessageCircle className="h-4 w-4" /></button></form></div></section></div>;
}

function DeliveryCredentials({ orderId, status }: { orderId: string; status?: string }) {
  const { isAuthenticated } = useAuth();
  const [qrDataUrl, setQrDataUrl] = useState("");
  const { data } = trpc.order.deliveryCredentials.useQuery({ id: orderId }, { enabled: isAuthenticated && ["assigned", "picked_up", "delivering", "on_the_way"].includes(status || ""), refetchInterval: customerPollingInterval(5_000, { pauseWhenHidden: false }), refetchIntervalInBackground: true, retry: false });
  useEffect(() => { if (data?.qrToken) QRCode.toDataURL(data.qrToken, { margin: 1, width: 180 }).then(setQrDataUrl).catch(() => setQrDataUrl("")); }, [data?.qrToken]);
  if (!isAuthenticated || !data?.available || data.state === "confirmed") return null;
  return <div className="fixed inset-0 z-[85] pointer-events-none flex items-end justify-center p-4"><div className="pointer-events-auto w-full max-w-md rounded-[1.4rem] border border-[#d8e3d4] bg-[#FFFDF5] p-4 shadow-2xl"><div className="flex items-start gap-3"><div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#FFF4BE] text-[#171715]"><PackageCheck className="h-5 w-5" /></div><div className="min-w-0 flex-1"><p className="text-sm font-extrabold">Código de entrega seguro</p><p className="mt-1 text-xs leading-relaxed text-[#68746a]">Muéstraselo al rider al recibir el pedido. La entrega solo se cierra con este PIN o QR. Basta con el PIN o el QR; no hace falta usar ambos.</p></div></div><div className="mt-4 grid grid-cols-[1fr_116px] gap-3"><div className="rounded-2xl bg-[#143b2b] p-4 text-white"><p className="text-xs font-bold text-[#cfe2cf]">PIN</p><p className="mt-2 font-mono text-4xl font-black tracking-[.18em]">{data.pin}</p></div><div className="grid place-items-center rounded-2xl bg-white p-2 ring-1 ring-[#e2eadf]">{qrDataUrl ? <img src={qrDataUrl} alt="QR de confirmación de entrega" className="h-24 w-24" /> : <span className="text-xs font-bold text-[#718076]">QR</span>}</div></div></div></div>;
}
