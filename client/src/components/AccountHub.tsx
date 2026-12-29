import { startLogin } from "@/const";
import {
  startRegistration,
  startAuthentication,
} from "@simplewebauthn/browser";
import { MapView } from "@/components/Map";
import CustomerSupport from "@/components/CustomerSupport";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { customerAuthErrorMessage } from "@/lib/customerUxErrors";
import {
  ArrowLeft,
  Check,
  ChevronRight,
  CreditCard,
  Crosshair,
  Eye,
  EyeOff,
  Heart,
  History,
  Loader2,
  LogIn,
  LogOut,
  Map as MapIcon,
  PackageCheck,
  RotateCcw,
  ShieldCheck,
  UserPlus,
  UserRound,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { buildReferralUrl, buildWhatsAppReferralUrl } from "@/lib/publicOrigin";
import { customerPollingInterval } from "@/lib/polling";
import { useVerifiedCustomerOrders } from "@/hooks/useVerifiedCustomerOrders";
import { isCustomerVisibleRestaurant } from "@/lib/customerCatalogPolicy";
import { LanguageSelector } from "@/components/LanguageSelector";
import { toggleFavoriteId, useFavoriteIds } from "@/lib/favorites";
import { orderReference } from "@shared/orderReference";
import { CustomerAccountIdentity } from "./CustomerAccountIdentity";
import { customerIdentitySession } from "@/lib/customerIdentitySession";
import { claimCustomerReferral, getStoredReferralCode, initialReferralCode, normalizeReferralCode, storeReferralCode } from "@/lib/referral";
import { availableReferralCoupons } from "@/lib/referralCoupons";
import RaffleCard from "./RaffleCard";
import {
  mergeCustomerProfile,
  normalizeCustomerProfileAck,
} from "@/lib/customerProfileAck";
import { useQueryClient } from "@tanstack/react-query";
import {
  Elements,
  CardElement,
  useElements,
  useStripe,
} from "@stripe/react-stripe-js";
import { loadStripe, type Stripe } from "@stripe/stripe-js";
import { customerSessionHeaders } from "@/lib/customerSessionHeaders";
import { dispatchReorderEvent, type ReorderCartPayload } from "@/lib/reorderBasket";
import { getQueryKey } from "@trpc/react-query";
import {
  customerOrderCanTrackFulfillment,
  customerOrderPayment,
  customerOrderTrackingMessage,
  type CustomerOrderPayment,
} from "@/lib/customerOrderTracking";

type OrderRecord = CustomerOrderPayment & {
  id: string;
  orderNumber?: string | null;
  pickupShortCode?: string | null;
  shortOrderNumber?: string | null;
  restaurant: string;
  total: number;
  createdAt: number;
  status?: string;
  operationalStatus?: string;
  active?: boolean;
  items?: any[];
  timeline?: any[];
};
type View =
  | "profile"
  | "favorites"
  | "orders"
  | "order-detail"
  | "account"
  | "payments"
  | "plus"
  | "promos"
  | "language"
  | "support"
  | "map"
  | "auth"
  | null;
type AuthMode = "login" | "register";
const CUSTOMER_API_URL = (import.meta.env.VITE_API_URL ?? "").replace(
  /\/$/,
  ""
);
const paymentApi = (path: string) => `${CUSTOMER_API_URL}${path}`;

const passkeyMessages: Record<string, string> = {
  PASSKEY_AUTHENTICATION_FAILED: "No se pudo verificar la biometría.",
  PASSKEY_REGISTRATION_FAILED: "No se pudo activar la biometría.",
};
async function passkeyRequest(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  try {
    const session = localStorage.getItem("piki-customer-session");
    if (session) headers.set("X-PIKI-Session", session);
  } catch {}
  const response = await fetch(path, {
    credentials: "include",
    ...init,
    headers,
  });
  const body = (await response.json().catch(() => ({}))) as Record<
    string,
    unknown
  >;
  if (!response.ok)
    throw new Error(
      passkeyMessages[String(body.error)] ||
        "No se pudo completar la operación."
    );
  return body;
}
function PasswordField({
  value,
  onChange,
  label = "Contraseña",
}: {
  value: string;
  onChange: (value: string) => void;
  label?: string;
}) {
  const [visible, setVisible] = useState(false);
  const autoComplete =
    label === "Contraseña segura" ? "new-password" : "current-password";
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-bold">{label}</span>
      <span className="relative block">
        <input
          name="password"
          value={value}
          onChange={event => onChange(event.target.value)}
          type={visible ? "text" : "password"}
          minLength={8}
          autoComplete={autoComplete}
          className="w-full rounded-xl border border-[#2c2f36] bg-[#12141a] px-3.5 py-3 pr-11 text-sm text-white placeholder:text-[#7d8593]"
        />
        <button
          type="button"
          onClick={() => setVisible(!visible)}
          aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
          aria-pressed={visible}
          className="absolute inset-y-0 right-0 grid w-11 place-items-center"
        >
          {visible ? (
            <EyeOff className="h-4 w-4" />
          ) : (
            <Eye className="h-4 w-4" />
          )}
        </button>
      </span>
    </label>
  );
}
function CustomerDashboard({
  name,
  email,
  onOrders,
  onFavorites,
  onAccount,
  onShare,
  onPlus,
  onPromos,
  onLanguage,
  onHelp,
  onBack,
}: {
  name?: string;
  email?: string;
  onOrders: () => void;
  onFavorites: () => void;
  onAccount: () => void;
  onShare: () => void;
  onPlus?: () => void;
  onPromos: () => void;
  onLanguage: () => void;
  onHelp: () => void;
  onBack: () => void;
}) {
  const items = [
    ["Favoritos", onFavorites],
    ["Invita y gana 20 €", onShare],
    ["PIKI Plus", onPlus],
    ["Promociones PIKI", onPromos],
    ["Idioma", onLanguage],
    ["Ayuda PIKI", onHelp],
  ] as const;
  return (
    <div
      className="-mx-5 -mt-5 min-h-[calc(100vh-2.5rem)] bg-[#ff9d2f] p-5 sm:-mx-8 sm:-mt-8 sm:p-10"
      style={{
        backgroundImage:
          "radial-gradient(circle at 12% 12%, rgba(255,217,48,.9) 0 7%, transparent 7.5%), radial-gradient(circle at 92% 82%, rgba(200,230,184,.35) 0 14%, transparent 14.5%), linear-gradient(135deg, #ffd72e 0%, #ffe680 45%, #c8e6b8 100%)",
      }}
    >
      <div className="mx-auto max-w-2xl">
        <button
          onClick={onBack}
          className="mb-5 flex items-center gap-2 text-sm font-extrabold text-white"
        >
          <ArrowLeft className="h-4 w-4" /> Volver
        </button>
        <div className="mb-6 flex items-center justify-between">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="min-w-0 flex-1">
              <CustomerAccountIdentity />
              <p className="mt-2 break-words text-sm font-semibold text-[#c8cdd6]">
                {email || ""}
              </p>
            </div>
          </div>
          <span className="rounded-full bg-[#171715] px-4 py-2 text-sm font-black text-[#ffd72e]">
            PIKI
          </span>
        </div>
        <p className="mb-4 text-2xl font-black text-white">Perfil</p>
        <RaffleCard />
        <div className="grid gap-4 sm:grid-cols-2">
          <button
            onClick={onOrders}
            className="flex min-h-32 flex-col items-center justify-center rounded-2xl bg-[#12141a] p-5 shadow-sm"
          >
            <span className="text-4xl">🛍️</span>
            <span className="mt-2 text-lg font-black">Pedidos</span>
          </button>
          <button
            onClick={onAccount}
            className="flex min-h-32 flex-col items-center justify-center rounded-2xl bg-[#12141a] p-5 shadow-sm"
          >
            <span className="text-4xl">💳</span>
            <span className="mt-2 text-lg font-black">Cuenta</span>
          </button>
        </div>
        <div className="mt-5 overflow-hidden rounded-2xl bg-[#12141a] shadow-sm">
          {items
            .filter(([, handler]) => Boolean(handler))
            .map(([label, handler]) => (
              <button
                key={label}
                onClick={handler}
                className={`flex w-full items-center justify-between border-b border-[#23262e] px-5 py-4 text-left text-sm font-semibold ${label === "Invita y gana 20 €" ? "bg-[#25D366] text-white" : ""}`}
              >
                <span>{label}</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            ))}
          <button
            onClick={onAccount}
            className="flex w-full items-center justify-between px-5 py-4 text-left text-sm font-semibold"
          >
            <span className="flex items-center gap-2">
              <UserRound className="h-4 w-4" /> Datos de cuenta
            </span>
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
function orderTimeline(
  status?: string,
  order?: CustomerOrderPayment & { id?: string; timeline?: any[] }
) {
  const state = String(status || "pending");
  const progress =
    state === "delivered"
      ? 5
      : state === "on_the_way"
        ? 4
        : state === "picked_up"
          ? 3
          : state === "ready_for_pickup" || state === "ready"
            ? 2
            : ["accepted", "preparing"].includes(state)
              ? 1
              : 0;
  const payment = { id: order?.id, ...customerOrderPayment(order) };
  const paid = payment.paymentState === "paid";
  const canTrack = customerOrderCanTrackFulfillment(payment);
  const fallback = [
    "Abonado",
    "Partner",
    "Listo",
    "Rider",
    "En camino",
    "Recibido",
  ].map((label, index) => ({
    label,
    completed: index === 0 ? paid : index <= progress,
    current: index === 0 ? !paid : index === progress && state !== "delivered",
  }));
  const timeline =
    Array.isArray(order?.timeline) && order.timeline.length
      ? order.timeline
      : fallback;
  // Even a server-provided timeline cannot substitute for canonical payment evidence.
  // Approved cash may progress operationally while collection remains pending, without a card claim.
  return timeline.map((step, index) => ({
    ...step,
    label:
      index === 0
        ? paid
          ? "Abonado"
          : customerOrderTrackingMessage(payment).title
        : step.label,
    completed: index === 0 ? paid : canTrack && step.completed === true,
    current: index === 0 ? !canTrack : canTrack && step.current === true,
  }));
}

function useReorderOrder(onDone: () => void) {
  return trpc.order.reorder.useMutation({
    onSuccess: (cart: ReorderCartPayload) => {
      onDone();
      dispatchReorderEvent({ cart, orderId: cart.order?.publicCode ?? cart.restaurant.id });
    },
    onError: error => {
      toast.error("No se pudo repetir el pedido", { description: error.message || "Inténtalo de nuevo en unos segundos." });
    },
  });
}
function OrdersPanel({
  orders,
  loading,
  onBack,
  onOpen,
  onReordered,
}: {
  orders: OrderRecord[];
  loading: boolean;
  onBack: () => void;
  onOpen: (id: string) => void;
  onReordered: () => void;
}) {
  const reorder = useReorderOrder(onReordered);
  return (
    <div className="-mx-5 -mt-5 min-h-[calc(100vh-2.5rem)] bg-[#0b0d12] p-5 text-white sm:-mx-8 sm:-mt-8 sm:p-10">
      <div className="mx-auto max-w-2xl">
        <button
          onClick={onBack}
          className="mb-6 flex items-center gap-2 text-sm font-extrabold text-[#7ee2b8]"
        >
          <ArrowLeft className="h-4 w-4" /> Perfil
        </button>
        <p className="text-xs font-bold text-[#7ee2b8]">Perfil &gt; Pedidos</p>
        <h2 className="mt-2 text-3xl font-black">Pedidos</h2>
        <p className="mt-2 text-sm text-[#a7adb8]">
          Toca cualquier pedido para consultar la ficha completa y volver a su
          seguimiento.
        </p>
        <div className="mt-6">
          {loading ? (
            <p>Cargando pedidos…</p>
          ) : orders.length ? (
            orders.map(order => {
              const closed = order.operationalStatus === "delivered" || order.operationalStatus === "cancelled" || order.active === false;
              const payment = customerOrderPayment(order);
              const message = customerOrderTrackingMessage({
                id: order.id,
                ...payment,
              });
              const identity = orderReference(
                order.id,
                order.orderNumber ?? order.shortOrderNumber
              );
              return (
                <div key={order.id} className="mb-3 rounded-2xl border border-[#23262e] bg-[#12141a] p-4 text-sm shadow-sm">
                <button
                  type="button"
                  onClick={() => onOpen(order.id)}
                  aria-label={`Ver el pedido ${identity.pickupShortCode}`}
                  className="flex w-full items-center justify-between gap-3 text-left"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-bold">
                      {order.restaurant}
                    </span>
                    <span className="mt-1 block font-mono text-sm font-black text-white">
                      Pedido #{identity.pickupShortCode}
                    </span>
                    <span className="block font-mono text-[11px] font-semibold text-[#a7adb8]">
                      {identity.orderNumber}
                    </span>
                    <span className="mt-1 block text-xs text-[#a7adb8]">
                      {message.title}
                    </span>
                    <span className="mt-1 block text-xs font-semibold text-[#7ee2b8]">
                      {!closed
                        ? "Ver pedido y seguimiento"
                        : "Ver ficha del pedido"}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <b>{order.total.toFixed(2).replace(".", ",")} €</b>
                    <ChevronRight className="h-4 w-4 text-[#7ee2b8]" />
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => reorder.mutate({ id: order.id })}
                  disabled={reorder.isPending}
                  aria-label={`Volver a pedir de ${order.restaurant}`}
                  className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-[#ffd72e] py-2.5 text-sm font-black text-[#171715] transition active:scale-[.98] disabled:opacity-60"
                >
                  {reorder.isPending && reorder.variables?.id === order.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}
                  Volver a pedir
                </button>
                </div>
              );
            })
          ) : (
            <p className="rounded-2xl border border-dashed p-5 text-sm text-[#a7adb8]">
              Todavía no tienes pedidos.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function OrderDetailPanel({
  orderId,
  onBack,
  onTrack,
  onReordered,
}: {
  orderId: string;
  onBack: () => void;
  onTrack: (order: any) => void;
  onReordered: () => void;
}) {
  const reorder = useReorderOrder(onReordered);
  const query = trpc.order.get.useQuery(
    { id: orderId },
    {
      refetchInterval: customerPollingInterval(10_000),
      refetchIntervalInBackground: true,
      retry: false,
    }
  );
  const order = query.data?.id === orderId ? (query.data as any) : null;
  const orderIdentity = order
    ? orderReference(order.id, order.orderNumber ?? order.shortOrderNumber)
    : null;
  const payment = { id: order?.id, ...customerOrderPayment(order) };
  const message = customerOrderTrackingMessage(payment);
  const canTrack = customerOrderCanTrackFulfillment(payment);
  const status = order?.operationalStatus || order?.status;
  const closed = status === "delivered" || status === "cancelled" || order?.active === false;
  const timeline = orderTimeline(status, order);
  const money = (cents: number) =>
    `${(Number(cents || 0) / 100).toFixed(2).replace(".", ",")} €`;
  return (
    <div className="-mx-5 -mt-5 min-h-[calc(100vh-2.5rem)] bg-[#0b0d12] p-5 text-white sm:-mx-8 sm:-mt-8 sm:p-10">
      <div className="mx-auto max-w-2xl">
        <button
          onClick={onBack}
          className="mb-6 flex items-center gap-2 text-sm font-extrabold text-[#7ee2b8]"
        >
          <ArrowLeft className="h-4 w-4" /> Pedidos
        </button>
        {query.isLoading ? (
          <p>Cargando ficha del pedido…</p>
        ) : query.isError || !order ? (
          <div className="rounded-2xl border border-dashed p-5 text-sm">
            No se pudo cargar este pedido. Vuelve a intentarlo.
          </div>
        ) : (
          <>
            <div className="rounded-[1.5rem] bg-[#171715] p-5 text-white">
              <p className="text-xs font-bold uppercase tracking-[.16em] text-[#cfe1c8]">
                {orderIdentity
                  ? `Pedido #${orderIdentity.pickupShortCode}`
                  : "Ficha del pedido"}
              </p>
              {orderIdentity && (
                <p className="mt-1 font-mono text-xs font-bold tracking-[.12em] text-[#e3efe0]">
                  N.º {orderIdentity.orderNumber}
                </p>
              )}
              <h2 className="mt-2 text-3xl font-black">{order.restaurant}</h2>
              <p className="mt-2 text-sm font-bold text-[#e3efe0]">
                {message.title}
              </p>
              <p className="mt-2 text-sm text-[#e3efe0]">
                {message.description}
              </p>
              <p className="mt-2 text-sm text-[#e3efe0]">
                {closed ? (status === "delivered" && canTrack ? "Pedido recibido" : status === "cancelled" ? "Pedido cancelado" : "Estado cerrado") : "Seguimiento actualizado automáticamente"}
              </p>
              <button
                type="button"
                onClick={() => reorder.mutate({ id: orderId })}
                disabled={reorder.isPending}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#ffd72e] py-3 text-sm font-black text-[#171715] transition active:scale-[.98] disabled:opacity-60"
              >
                {reorder.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}
                Volver a pedir
              </button>
            </div>
            {!closed && <section className="mt-5 rounded-2xl border border-[#23262e] bg-[#12141a] p-5">
              <h3 className="text-lg font-black">Seguimiento del pedido</h3>
              <div className="mt-5 space-y-4">
                {timeline.map((step: any, index: number) => (
                  <div
                    key={step.key || step.label}
                    className="flex items-center gap-3"
                  >
                    <span
                      className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${step.completed ? "bg-[#16856f] text-white" : step.current ? "border-2 border-[#16856f] text-[#7ee2b8]" : "bg-[#171a20] text-[#9aa3b2]"}`}
                    >
                      {step.completed ? (
                        <Check className="h-4 w-4" />
                      ) : (
                        <span className="text-xs font-black">{index + 1}</span>
                      )}
                    </span>
                    <span
                      className={`text-sm ${step.completed || step.current ? "font-black text-white" : "font-semibold text-[#9aa3b2]"}`}
                    >
                      {step.label}
                    </span>
                    {step.current && (
                      <span className="ml-auto rounded-full bg-[#2a2110] px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-[#ffd72e]">
                        Actual
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </section>}
            <section className="mt-5 rounded-2xl border border-[#23262e] bg-[#12141a] p-5">
              <h3 className="text-lg font-black">Detalle del pedido</h3>
              <div className="mt-4 space-y-3">
                {(order.items || []).map((item: any, index: number) => (
                  <div
                    key={`${item.itemId || item.name}-${index}`}
                    className="flex justify-between gap-3 text-sm"
                  >
                    <span>
                      <b>{item.quantity} ×</b> {item.name}
                      {item.selectedOptions?.length ? (
                        <span className="block pl-7 text-xs text-[#a7adb8]">
                          {item.selectedOptions
                            .map((option: any) => option.optionName)
                            .join(", ")}
                        </span>
                      ) : null}
                    </span>
                    <b>
                      {money(
                        Number(item.unitPriceCents || 0) *
                          Number(item.quantity || 0)
                      )}
                    </b>
                  </div>
                ))}
              </div>
              <div className="mt-5 space-y-2 border-t border-[#23262e] pt-4 text-sm">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <b>{money(order.subtotalCents)}</b>
                </div>
                <div className="flex justify-between">
                  <span>Entrega</span>
                  <b>{money(order.deliveryFeeCents)}</b>
                </div>
                <div className="flex justify-between">
                  <span>Servicio</span>
                  <b>{money(order.serviceFeeCents)}</b>
                </div>
                <div className="flex justify-between border-t pt-2 text-base">
                  <span className="font-black">
                    {payment.paymentState === "paid"
                      ? "Total abonado"
                      : "Total del pedido"}
                  </span>
                  <b>{money(order.totalCents)}</b>
                </div>
              </div>
            </section>
            {order.address && (
              <section className="mt-5 rounded-2xl border border-[#1f6b4a] bg-[#123528] p-5">
                <p className="text-xs font-black uppercase tracking-[.14em] text-[#7ee2b8]">
                  Dirección de entrega
                </p>
                <p className="mt-2 text-sm font-bold text-white">
                  {order.address}
                </p>
              </section>
            )}
            {order.active !== false &&
              !["delivered", "cancelled"].includes(status) && (
                <button
                  type="button"
                  onClick={() => onTrack(order)}
                  className="mt-5 w-full rounded-xl bg-[#16856f] py-3.5 text-sm font-black text-white"
                >
                  {canTrack
                    ? "Seguir pedido en tiempo real"
                    : "Consultar verificación del pedido"}
                </button>
              )}
          </>
        )}
      </div>
    </div>
  );
}

function InfoPanel({
  title,
  eyebrow,
  body,
  onBack,
  children,
}: {
  title: string;
  eyebrow: string;
  body: string;
  onBack: () => void;
  children?: React.ReactNode;
}) {
  return (
    <div className="-mx-5 -mt-5 min-h-[calc(100vh-2.5rem)] bg-[#0b0d12] p-5 text-white sm:-mx-8 sm:-mt-8 sm:p-10">
      <div className="mx-auto max-w-2xl">
        <button
          onClick={onBack}
          className="mb-6 flex items-center gap-2 text-sm font-extrabold text-[#7ee2b8]"
        >
          <ArrowLeft className="h-4 w-4" /> Volver al perfil
        </button>
        <p className="text-xs font-bold text-[#dc5c35]">{eyebrow}</p>
        <h2 className="mt-2 text-3xl font-black">{title}</h2>
        <p className="mt-3 text-sm leading-relaxed text-[#a7adb8]">{body}</p>
        <div className="mt-7 rounded-2xl border border-[#3a2a08] bg-[#2a2110] p-5">
          {children}
        </div>
      </div>
    </div>
  );
}
function StripeCardForm({
  clientSecret,
  onComplete,
  onCancel,
}: {
  clientSecret: string;
  onComplete: () => void;
  onCancel: () => void;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    if (!stripe || !elements) return;
    const card = elements.getElement(CardElement);
    if (!card) return;
    setBusy(true);
    setError(null);
    const result = await stripe.confirmCardSetup(clientSecret, {
      payment_method: { card },
    });
    if (result.error)
      setError(result.error.message || "No se pudo guardar la tarjeta.");
    else {
      toast.success("Tarjeta guardada de forma segura");
      onComplete();
    }
    setBusy(false);
  };
  return (
    <div className="mt-4 rounded-xl border border-[#23262e] bg-[#12141a] p-4">
      <p className="text-sm font-black">
        Datos de tarjeta protegidos por Stripe
      </p>
      <div className="mt-3 rounded-lg border border-[#2c2f36] bg-[#171a20] p-3">
        <CardElement
          options={{
            style: {
              base: {
                fontSize: "16px",
                color: "#171715",
                fontFamily: "inherit",
              },
            },
          }}
        />
      </div>
      {error && (
        <p role="alert" className="mt-2 text-xs font-bold text-[#ff7a59]">
          {error}
        </p>
      )}
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          disabled={busy || !stripe}
          onClick={submit}
          className="flex-1 rounded-lg bg-[#171715] px-3 py-2.5 text-sm font-black text-white"
        >
          {busy ? "Guardando…" : "Guardar tarjeta"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onCancel}
          className="rounded-lg border px-3 py-2.5 text-sm font-bold"
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}

// Tus datos de entrega
function PaymentMethodsPanel({ onBack }: { onBack: () => void }) {
  const [methods, setMethods] = useState<
    Array<{
      id: string;
      brand: string;
      last4: string;
      expMonth: number | null;
      expYear: number | null;
      isDefault: boolean;
    }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [setup, setSetup] = useState<{
    clientSecret: string;
    stripe: Stripe;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const loadMethods = async () => {
    setLoading(true);
    setLoadError("");
    try {
      const response = await fetch(
        paymentApi("/api/v1/customer/payment-methods"),
        { credentials: "include", headers: customerSessionHeaders() }
      );
      const body = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(
          String(body.error || "No se pudieron cargar las tarjetas.")
        );
      setMethods(Array.isArray(body.paymentMethods) ? body.paymentMethods : []);
    } catch (error) {
      setMethods([]);
      setLoadError("No se pudieron comprobar tus tarjetas guardadas. Revisa la conexión o vuelve a entrar en tu cuenta antes de añadir otra.");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    void loadMethods();
  }, []);
  const beginAdd = async () => {
    setBusy(true);
    try {
      const response = await fetch(
        paymentApi("/api/v1/customer/payment-methods/setup-intent"),
        {
          method: "POST",
          credentials: "include",
          headers: customerSessionHeaders({
            "Content-Type": "application/json",
          }),
        }
      );
      const body = await response.json().catch(() => ({}));
      if (!response.ok || !body.clientSecret || !body.publishableKey)
        throw new Error(
          String(body.error || "El pago seguro no está disponible ahora.")
        );
      const stripe = await loadStripe(body.publishableKey);
      if (!stripe) throw new Error("No se pudo inicializar Stripe.");
      setSetup({ clientSecret: body.clientSecret, stripe });
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "No se pudo iniciar el alta de tarjeta."
      );
    } finally {
      setBusy(false);
    }
  };
  const remove = async (id: string) => {
    if (!window.confirm("¿Eliminar esta tarjeta de tu cuenta?")) return;
    try {
      const response = await fetch(
        paymentApi(
          `/api/v1/customer/payment-methods/${encodeURIComponent(id)}`
        ),
        {
          method: "DELETE",
          credentials: "include",
          headers: customerSessionHeaders(),
        }
      );
      if (!response.ok) throw new Error("No se pudo eliminar la tarjeta.");
      toast.success("Tarjeta eliminada");
      await loadMethods();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "No se pudo eliminar la tarjeta."
      );
    }
  };
  return (
    <div className="-mx-5 -mt-5 min-h-[calc(100vh-2.5rem)] bg-[#0b0d12] p-5 text-white sm:-mx-8 sm:-mt-8 sm:p-10">
      <div className="mx-auto max-w-2xl">
        <button
          onClick={onBack}
          className="mb-5 flex items-center gap-2 text-sm font-extrabold text-[#7ee2b8]"
        >
          <ArrowLeft className="h-4 w-4" /> Cuenta
        </button>
        <div className="rounded-[1.75rem] bg-[#171715] p-5 text-white shadow-lg">
          <p className="text-[11px] font-black uppercase tracking-[.22em] text-[#ffd72e]">
            Perfil · Cuenta
          </p>
          <h2 className="mt-2 text-3xl font-black">Métodos de pago</h2>
          <p className="mt-2 text-sm text-[#d8d6ce]">
            Gestiona tus tarjetas de forma segura con Stripe. SetupIntent de Stripe.
          </p>
        </div>
        <section className="mt-4 rounded-[1.5rem] border border-[#23262e] bg-[#12141a] p-5 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-black uppercase tracking-[.16em] text-[#7ee2b8]">
                Tarjetas
              </p>
              <h3 className="mt-1 text-lg font-black">Tus métodos guardados</h3>
            </div>
            <CreditCard className="h-6 w-6 text-[#7ee2b8]" />
          </div>
          {loading ? (
            <p className="mt-5 text-sm text-[#a7adb8]">Cargando tarjetas…</p>
          ) : loadError ? (
            <div role="alert" className="mt-5 text-sm text-[#ff7a59]"><p>{loadError}</p><button type="button" onClick={() => void loadMethods()} className="mt-2 font-bold underline">Reintentar tarjetas</button></div>
          ) : methods.length ? (
            <div className="mt-5 space-y-3">
              {methods.map(method => (
                <div
                  key={method.id}
                  className="flex items-center gap-3 rounded-xl border border-[#23262e] p-3"
                >
                  <CreditCard className="h-5 w-5 text-[#7ee2b8]" />
                  <div className="min-w-0 flex-1">
                    <p className="font-black">
                      {method.brand[0]?.toUpperCase() + method.brand.slice(1)}{" "}
                      ···· {method.last4}
                    </p>
                    <p className="text-xs text-[#a7adb8]">
                      Caduca {String(method.expMonth).padStart(2, "0")}/
                      {method.expYear}
                    </p>
                  </div>
                  {method.isDefault && (
                    <span className="text-[10px] font-black uppercase text-[#7ee2b8]">
                      Principal
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => remove(method.id)}
                    className="rounded-lg border px-2.5 py-2 text-xs font-bold text-[#ff7a59]"
                  >
                    Eliminar
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-5 rounded-2xl border border-dashed border-[#2c2f36] bg-[#12141a] p-5 text-center">
              <CreditCard className="mx-auto h-8 w-8 text-[#9aa3b2]" />
              <p className="mt-3 font-extrabold">
                Todavía no hay tarjetas guardadas
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#a7adb8]">
                Añade una tarjeta mediante el formulario seguro de Stripe.
              </p>
            </div>
          )}
          <button
            type="button"
            disabled={busy || loading || Boolean(loadError) || Boolean(setup)}
            onClick={beginAdd}
            className="mt-4 flex w-full items-center justify-between rounded-xl bg-[#ffd72e] px-4 py-3.5 text-left text-sm font-black transition hover:bg-[#f5cd20] disabled:opacity-60"
          >
            <span>
              <span className="mr-2 text-lg">+</span>
              {busy ? "Preparando Stripe…" : "Añadir nueva tarjeta"}
            </span>
            <ChevronRight className="h-4 w-4" />
          </button>
          {setup && (
            <Elements stripe={setup.stripe}>
              <StripeCardForm
                clientSecret={setup.clientSecret}
                onComplete={() => {
                  setSetup(null);
                  void loadMethods();
                }}
                onCancel={() => setSetup(null)}
              />
            </Elements>
          )}
        </section>
        <section className="mt-4 rounded-[1.5rem] border border-[#1f6b4a] bg-[#123528] p-5">
          <div className="flex gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#7ee2b8]" />
            <div>
              <h3 className="font-black">Pago rápido y protegido</h3>
              <p className="mt-1 text-sm leading-relaxed text-[#c8cdd6]">
                Tus datos de pago se procesan directamente en Stripe. PIKI nunca
                recibe ni guarda el número completo o el CVC.
              </p>
              <p className="mt-3 text-xs font-bold text-[#7ee2b8]">
                Stripe · PCI DSS · sin almacenamiento de PAN/CVC
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

export default function AccountHub({
  initialView,
}: { initialView?: "auth" } = {}) {
  const queryClient = useQueryClient();
  const identitySession = customerIdentitySession(
    queryClient,
    getQueryKey(trpc.auth.me, undefined, "query")
  );
  const [panel, setPanel] = useState<View>(null);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<AuthMode>("login");
  const favorites = useFavoriteIds();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [registerPhone, setRegisterPhone] = useState("");
  const [registerAddress, setRegisterAddress] = useState("");
  const [registerLocality, setRegisterLocality] = useState("");
  const [profileEmail, setProfileEmail] = useState("");
  const [profilePhone, setProfilePhone] = useState("");
  const [profileAddress, setProfileAddress] = useState("");
  const [profileLocality, setProfileLocality] = useState("");
  const [referralCode, setReferralCode] = useState(
    initialReferralCode
  );
  const mapRef = useRef<google.maps.Map | null>(null);
  const { user, loading, isAuthenticated, logout } = useAuth();
  const utils = trpc.useUtils();
  const { data: restaurantsData = [] } = trpc.catalog.list.useQuery({});
  const restaurants = restaurantsData.filter(isCustomerVisibleRestaurant);
  const verifiedOrders = useVerifiedCustomerOrders(isAuthenticated);
  const accountOrders = verifiedOrders.orders;
  const ordersFetching = verifiedOrders.isFetching;
  const canAccessPlusClub = verifiedOrders.hasOrder;
  const { data: persistedProfile } = trpc.customer.profile.get.useQuery(
    undefined,
    {
      enabled: isAuthenticated && (panel === "account" || panel === "profile"),
      staleTime: 0,
      refetchOnMount: "always",
      retry: false,
    }
  );
  const [engagement, setEngagement] = useState<any>(null);
  const [engagementOwner, setEngagementOwner] = useState<string | null>(null);
  const [engagementError, setEngagementError] = useState(false);
  const referralCoupons = engagementOwner === String(user?.id) && isAuthenticated ? availableReferralCoupons(engagement) : [];
  useEffect(() => {
    setEngagement(null);
    setEngagementOwner(null);
    setEngagementError(false);
    if (!isAuthenticated) {
      return;
    }
    const scope = identitySession.scope();
    let active = true;
    fetch("/api/v1/customer/engagement", { credentials: "include", headers: customerSessionHeaders() })
      .then(response => {
        if (!response.ok) throw new Error("ENGAGEMENT_UNAVAILABLE");
        return response.json();
      })
      .then(data => {
        if (!data || !Array.isArray(data.coupons)) throw new Error("ENGAGEMENT_INVALID");
        if (active && identitySession.current(scope)) {
          setEngagement(data);
          setEngagementOwner(String(user?.id));
        }
      })
      .catch(() => {
        if (active && identitySession.current(scope)) setEngagementError(true);
      });
    return () => {
      active = false;
    };
  }, [isAuthenticated, user?.id, panel]);
  const login = trpc.auth.login.useMutation();
  const register = trpc.auth.register.useMutation();
  const updateProfile = trpc.customer.profile.update.useMutation();
  const markReferralShared = trpc.auth.markReferralShared.useMutation({
    onSuccess: result => {
      utils.auth.me.setData(undefined, current =>
        current ? { ...current, referralSharedAt: result.sharedAt } : current
      );
    },
  });
  const pending = login.isPending || register.isPending;
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const [webauthnSupported] = useState(
    () =>
      typeof window !== "undefined" &&
      window.isSecureContext &&
      "PublicKeyCredential" in window
  );
  useEffect(() => {
    const source =
      user &&
      persistedProfile &&
      String(persistedProfile.id) === String(user.id)
        ? persistedProfile
        : user;
    if (source) {
      setProfileEmail(source.email || "");
      setProfilePhone(source.phone || "");
      setProfileAddress(source.address || "");
      setProfileLocality(source.locality || "");
    } else {
      setProfileEmail("");
      setProfilePhone("");
      setProfileAddress("");
      setProfileLocality("");
    }
  }, [persistedProfile, user]);
  useEffect(() => {
    if (initialView === "auth") setPanel("auth");
    const open = (event: Event) => {
      const mode = (event as CustomEvent<{ mode?: string }>).detail?.mode;
      if (mode === "login" || mode === "register") setAuthMode(mode);
      else setAuthMode("login");
      setPanel("auth");
    };
    window.addEventListener("piki:open-customer-auth", open);
    return () => window.removeEventListener("piki:open-customer-auth", open);
  }, [initialView]);
  useEffect(() => {
    const openProfile = (event: Event) => {
      setPanel("profile");
      if ((event as CustomEvent<{ view?: string }>).detail?.view === "raffle") {
        window.setTimeout(() => document.getElementById("raffle-participations")?.scrollIntoView({ behavior: "smooth", block: "start" }), 150);
      }
    };
    window.addEventListener("piki:open-customer-profile", openProfile);
    return () =>
      window.removeEventListener("piki:open-customer-profile", openProfile);
  }, []);
  useEffect(() => {
    if (initialView || new URLSearchParams(window.location.search).get("account") !== "raffle") return;
    if (!isAuthenticated) {
      window.dispatchEvent(new CustomEvent("piki:open-customer-auth", { detail: { mode: "login" } }));
      return;
    }
    window.dispatchEvent(new CustomEvent("piki:open-customer-profile", { detail: { view: "raffle" } }));
  }, [initialView, isAuthenticated, user?.id]);
  const favoriteRestaurants = useMemo(
    () => restaurants.filter(restaurant => favorites.includes(restaurant.id)),
    [favorites, restaurants]
  );
  const toggleFavorite = (id: string) => {
    const was = favorites.includes(id);
    const now = toggleFavoriteId(id);
    if (now === was) toast.error("No se pudo guardar en este dispositivo");
  };
  const referralUrl = buildReferralUrl(user?.referralCode);
  const copyReferral = async () => {
    if (!referralUrl)
      return toast.error(
        "Tu código todavía se está preparando; actualiza la cuenta en unos segundos."
      );
    try {
      await navigator.clipboard.writeText(referralUrl);
      toast.success("Enlace de referido copiado");
    } catch {
      toast.error(
        "No se pudo copiar automáticamente; usa el botón de WhatsApp."
      );
    }
  };
  const confirmReferralShared = () => {
    if (!markReferralShared.isPending) markReferralShared.mutate();
  };
  const shareReferral = async () => {
    if (!referralUrl)
      return toast.error(
        "Tu código todavía se está preparando; actualiza la cuenta en unos segundos."
      );
    try {
      window.open(buildWhatsAppReferralUrl(referralUrl), "_blank", "noopener,noreferrer");
      confirmReferralShared();
    } catch {}
  };
  const persistSession = (payload: unknown) => {
    const token = (payload as { sessionToken?: unknown })?.sessionToken;
    if (typeof token === "string" && token) {
      try {
        localStorage.setItem("piki-customer-session", token);
      } catch {}
      identitySession.checkCredentials();
    }
  };
  // Regression contract: utils.auth.me.fetch(undefined, { staleTime: 0 })
  const finishAuth = async (invitation = getStoredReferralCode()) => {
    const authScope = identitySession.scope();
    const authenticatedUser = await utils.auth.me.fetch(undefined, {
      staleTime: 0,
    });
    if (!authenticatedUser || !identitySession.sameRequest(authScope))
      throw new Error("La sesión no se pudo verificar. Vuelve a intentarlo.");
    if (invitation) {
      try {
        await claimCustomerReferral(identitySession, invitation, authScope);
      } catch (error) {
        if (!identitySession.sameRequest(authScope)) throw error;
        toast.error("Invitación no confirmada", {
          description: error instanceof Error ? error.message : "No se pudo confirmar la invitación. Conservamos el código para reintentar al acceder.",
        });
      }
    }
    if (!identitySession.sameRequest(authScope))
      throw new Error("La sesión ha cambiado. Vuelve a acceder.");
    toast.success("Has iniciado sesión correctamente");
    setPanel(null);
    return authenticatedUser;
  };
  const submitLogin = () => {
    if (!email.trim() || !password)
      return toast.error("Introduce tu email y contraseña");
    login.mutate(
      { email: email.trim().toLowerCase(), password },
      {
        onSuccess: async payload => {
          persistSession(payload);
          try {
            await finishAuth();
          } catch (error) {
            toast.error("La sesión no se ha podido verificar", {
              description:
                error instanceof Error
                  ? error.message
                  : "Actualiza la página e inténtalo de nuevo.",
            });
          }
        },
        onError: error =>
          toast.error("No se pudo iniciar sesión", {
            description: customerAuthErrorMessage(error),
          }),
      }
    );
  };
  const submitRegister = () => {
    if (
      !fullName.trim() ||
      !email.trim() ||
      password.length < 8 ||
      !registerPhone.trim() ||
      !registerAddress.trim() ||
      !registerLocality.trim()
    )
      return toast.error(
        "Completa tus datos de contacto, entrega y una contraseña de 8 caracteres"
      );
    const invitation = referralCode.trim() ? normalizeReferralCode(referralCode) : null;
    if (referralCode.trim() && !invitation)
      return toast.error("Revisa el código de invitación");
    if (invitation) storeReferralCode(invitation);
    register.mutate(
      {
        name: fullName.trim(),
        email: email.trim().toLowerCase(),
        password,
        ...(invitation ? { referralCode: invitation } : {}),
      },
      {
        onSuccess: async payload => {
          persistSession(payload);
          try {
            const authenticatedUser = await finishAuth(invitation);
            // Regression contract: const authenticatedUser = await finishAuth(); const profileId = authenticatedUser.id;
            const profileId = authenticatedUser.id;
            const profileScope = identitySession.scope();
            updateProfile.mutate(
              {
                name: fullName.trim(),
                email: email.trim().toLowerCase(),
                phone: registerPhone.trim(),
                address: registerAddress.trim(),
                locality: registerLocality.trim(),
              },
              {
                onSuccess: async ack => {
                  const updated = normalizeCustomerProfileAck(ack, profileId);
                  if (!identitySession.current(profileScope) || !updated)
                    return;
                  utils.auth.me.setData(undefined, current => identitySession.current(profileScope) ? mergeCustomerProfile(current, updated, profileId) : current);
                  utils.customer.profile.get.setData(undefined, updated);
                },
              }
            );
          } catch (error) {
            toast.error(
              "La cuenta se creó, pero la sesión no se ha podido verificar",
              {
                description:
                  error instanceof Error
                    ? error.message
                    : "Actualiza la página e inténtalo de nuevo.",
              }
            );
          }
        },
        onError: error =>
          toast.error("No se pudo crear la cuenta", {
            description: customerAuthErrorMessage(error),
          }),
      }
    );
  };
  const saveProfile = () => {
    if (!isAuthenticated) {
      toast.error("Tu sesión ha caducado", {
        description: "Inicia sesión de nuevo para guardar tus datos.",
      });
      setPanel("auth");
      return;
    }
    if (!profileEmail.trim())
      return toast.error("Introduce un correo electrónico");
    const profileId = user?.id;
    const profileScope = identitySession.scope();
    updateProfile.mutate(
      {
        name: user?.name || undefined,
        email: profileEmail.trim(),
        phone: profilePhone || null,
      },
      {
        onSuccess: async ack => {
          const updated = normalizeCustomerProfileAck(ack, profileId);
          if (!identitySession.current(profileScope) || !updated) return;
          utils.auth.me.setData(undefined, current => identitySession.current(profileScope) ? mergeCustomerProfile(current, updated, profileId) : current);
          setProfileEmail(updated?.email || profileEmail.trim());
          setProfilePhone(updated?.phone || "");
          setProfileAddress(updated?.address || "");
          setProfileLocality(updated?.locality || "");
          utils.customer.profile.get.setData(undefined, updated);
          toast.success("Perfil actualizado");
        },
        onError: error =>
          toast.error("No se pudo guardar el perfil", {
            description: error.message,
          }),
      }
    );
  };
  const activatePasskey = async () => {
    if (!isAuthenticated) {
      toast.error("Inicia sesión antes de activar la biometría");
      setPanel("auth");
      return;
    }
    if (!webauthnSupported) {
      toast.error("Este navegador no admite WebAuthn", {
        description:
          "Abre PIKI en Chrome o Safari para activar huella o Face ID.",
      });
      return;
    }
    try {
      setPasskeyBusy(true);
      const options = await passkeyRequest(
        "/api/v1/passkeys/customer/register/options",
        { method: "POST" }
      );
      const credential = await startRegistration({
        optionsJSON: options as any,
      });
      await passkeyRequest("/api/v1/passkeys/customer/register/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(credential),
      });
      toast.success("Inicio biométrico activado");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "No se pudo activar la biometría"
      );
    } finally {
      setPasskeyBusy(false);
    }
  };
  const loginWithPasskey = async () => {
    if (!webauthnSupported)
      return toast.error("Este navegador no admite WebAuthn", {
        description: "Usa Chrome o Safari para entrar con huella o Face ID.",
      });
    if (!email) return toast.error("Escribe tu email");
    try {
      setPasskeyBusy(true);
      const options = await passkeyRequest(
        "/api/v1/passkeys/customer/auth/options",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: email.toLowerCase() }),
        }
      );
      const assertion = await startAuthentication({
        optionsJSON: options as any,
      });
      await passkeyRequest("/api/v1/passkeys/customer/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...assertion,
          email: email.trim().toLowerCase(),
        }),
      });
      await finishAuth();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "No se pudo iniciar con biometría"
      );
    } finally {
      setPasskeyBusy(false);
    }
  };
  return (
    <>
      {panel && (
        <div
          className="fixed inset-0 z-[90] bg-[#171715]/45 p-0 backdrop-blur-sm sm:p-6"
          onMouseDown={() => setPanel(null)}
        >
          <div
            onMouseDown={event => event.stopPropagation()}
            className="ml-auto h-full w-full overflow-y-auto bg-[#0b0d12] p-5 text-white shadow-2xl sm:rounded-[2rem] sm:p-8"
          >
            {panel === "profile" && isAuthenticated && (
              <CustomerDashboard
                key={String(user?.id)}
                name={user?.name || undefined}
                email={user?.email || undefined}
                onOrders={() => setPanel("orders")}
                onFavorites={() => setPanel("favorites")}
                onAccount={() => setPanel("account")}
                onShare={shareReferral}
                onPlus={canAccessPlusClub ? () => setPanel("plus") : undefined}
                onPromos={() => setPanel("promos")}
                onLanguage={() => setPanel("language")}
                onHelp={() => setPanel("support")}
                onBack={() => setPanel(null)}
              />
            )}
            {panel === "favorites" && isAuthenticated && (
              <div className="-mx-5 -mt-5 min-h-[calc(100vh-2.5rem)] bg-[#0b0d12] p-5 text-white sm:-mx-8 sm:-mt-8 sm:p-10">
                <div className="mx-auto max-w-2xl">
                  <div className="flex items-center justify-between">
                    <button
                      onClick={() => setPanel("profile")}
                      className="flex items-center gap-2 text-sm font-extrabold text-[#7ee2b8]"
                    >
                      <ArrowLeft className="h-4 w-4" /> Perfil
                    </button>
                    <button onClick={() => setPanel(null)} aria-label="Cerrar">
                      <X />
                    </button>
                  </div>
                  <p className="mt-8 text-xs font-bold text-[#7ee2b8]">
                    Perfil &gt; Favoritos
                  </p>
                  <h2 className="mt-2 text-3xl font-black">Favoritos</h2>
                  <p className="mt-2 text-sm text-[#a7adb8]">
                    Tus restaurantes guardados con el corazón en este
                    dispositivo.
                  </p>
                  <div className="mt-6 space-y-3">
                    {favoriteRestaurants.length ? (
                      favoriteRestaurants.map(restaurant => (
                        <div
                          key={restaurant.id}
                          className="flex items-center gap-3 rounded-2xl border border-[#23262e] bg-[#12141a] p-3"
                        >
                          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#2b1710]">
                            <Heart
                              className="h-5 w-5 fill-red-600 text-red-600"
                              aria-hidden="true"
                            />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-extrabold">
                              {restaurant.name}
                            </p>
                            <p className="truncate text-xs text-[#a7adb8]">
                              {restaurant.cuisine || restaurant.category}
                            </p>
                          </div>
                          <button
                            onClick={() => {
                              window.dispatchEvent(
                                new CustomEvent("piki:open-restaurant", {
                                  detail: { id: restaurant.id },
                                })
                              );
                              setPanel(null);
                            }}
                            className="rounded-full bg-[#FFD72E] px-3 py-2 text-xs font-extrabold"
                          >
                            Ver carta
                          </button>
                          <button
                            onClick={() => toggleFavorite(restaurant.id)}
                            aria-label={`Quitar ${restaurant.name} de favoritos`}
                            className="grid h-9 w-9 place-items-center rounded-full border"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      ))
                    ) : (
                      <div className="rounded-2xl border border-dashed p-8 text-center">
                        <Heart
                          className="mx-auto h-8 w-8 text-[#ff7a59]"
                          aria-hidden="true"
                        />
                        <p className="mt-3 font-extrabold">
                          Aún no tienes favoritos
                        </p>
                        <p className="mt-1 text-sm text-[#a7adb8]">
                          Toca el corazón de un restaurante y lo encontrarás
                          aquí.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
            {panel === "orders" && (
              <OrdersPanel
                orders={accountOrders}
                loading={ordersFetching}
                onBack={() => setPanel("profile")}
                onOpen={id => {
                  setSelectedOrderId(id);
                  setPanel("order-detail");
                }}
                onReordered={() => setPanel(null)}
              />
            )}
            {panel === "order-detail" && selectedOrderId && (
              <OrderDetailPanel
                orderId={selectedOrderId}
                onBack={() => setPanel("orders")}
                onReordered={() => setPanel(null)}
                onTrack={order => {
                  window.dispatchEvent(
                    new CustomEvent("piki:open-order", {
                      detail: {
                        id: order.id,
                        shortOrderNumber: order.shortOrderNumber,
                        restaurant: order.restaurant,
                        totalCents: order.totalCents,
                        ...customerOrderPayment(order),
                      },
                    })
                  );
                  setPanel(null);
                }}
              />
            )}
            {panel === "payments" && (
              <PaymentMethodsPanel onBack={() => setPanel("account")} />
            )}
            {panel === "plus" && canAccessPlusClub && (
              <InfoPanel
                eyebrow="PIKI Plus"
                title="PIKI Plus"
                body="Gestiona tus ventajas de cliente desde PIKI."
                onBack={() => setPanel("profile")}
              >
                <p className="font-bold">
                  Las ventajas se aplicarán automáticamente cuando estén
                  activas.
                </p>
              </InfoPanel>
            )}
            {panel === "promos" && (
              <InfoPanel
                eyebrow="Promociones PIKI"
                title="Invita y gana 20 €"
                body="Una campaña única: cuando tu invitado complete su primer pedido entregado y pagado, puedes recibir cuatro bonos individuales de 5 €."
                onBack={() => setPanel("profile")}
              >
                <p className="font-bold">
                  El pedido de tu invitado debe alcanzar 15 € en productos. Cada bono también requiere al menos 15 € en productos y se aplica solo si PIKI lo confirma en la cotización. La recompensa está sujeta a validación y salvaguardas antifraude.
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" onClick={shareReferral} disabled={!referralUrl} className="rounded-xl bg-[#25D366] px-4 py-2.5 font-extrabold text-white disabled:opacity-50">Invitar por WhatsApp</button>
                  <button type="button" onClick={copyReferral} disabled={!referralUrl} className="rounded-xl border border-[#23262e] px-4 py-2.5 font-extrabold disabled:opacity-50">Copiar enlace</button>
                </div>
                {engagementError && <p role="alert" className="mt-4 text-sm">No se pudieron consultar tus bonos. No significa que no tengas bonos disponibles; vuelve a abrir este panel para reintentar.</p>}
                {referralCoupons.length > 0 && (
                  <div className="mt-5 rounded-xl border border-[#3a2a08] bg-[#2a2110] p-4">
                    <p className="font-extrabold">Tus bonos disponibles</p>
                    <ul className="mt-2 space-y-2 text-sm">
                      {referralCoupons.map(coupon => (
                        <li key={coupon.id} className="flex flex-wrap items-center justify-between gap-2"><span>{coupon.label || "Bono de referido"} · {Number(coupon.amount).toFixed(2).replace(".", ",")} €</span><code className="rounded bg-[#171a20] px-2 py-1 text-[#ffd72e]">{coupon.code}</code></li>
                      ))}
                    </ul>
                    <p className="mt-2 text-xs">Introduce un código al pagar; puedes usar un bono por pedido con al menos 15 € en productos.</p>
                  </div>
                )}
              </InfoPanel>
            )}
            {panel === "language" && (
              <InfoPanel
                eyebrow="Preferencias"
                title="Idioma"
                body="Guardamos tu idioma en este dispositivo. Lo que aún no está traducido se mostrará en español."
                onBack={() => setPanel("profile")}
              >
                <LanguageSelector panel />
              </InfoPanel>
            )}
            {panel === "auth" && (
              <div className="mx-auto max-w-md py-6">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[.16em] text-[#f5a623]">
                      PIKI
                    </p>
                    <h2 className="text-3xl font-black text-white">
                      {authMode === "login"
                        ? "Qué bueno verte"
                        : "Crea tu cuenta"}
                    </h2>
                  </div>
                  <button onClick={() => setPanel(null)}>
                    <X />
                  </button>
                </div>
                {authMode === "login" ? (
                  <>
                    <p className="mt-3 text-sm text-[#a7adb8]">
                      Entra en tu cuenta de cliente.
                    </p>
                    <div className="mt-6 space-y-4">
                      <label htmlFor="customer-login-email" className="block text-sm font-bold">Correo electrónico</label>
                      <input
                        id="customer-login-email"
                        value={email}
                        onChange={e => setEmail(e.target.value)}
                        type="email"
                        autoComplete="email"
                        placeholder="nombre@ejemplo.com"
                        className="w-full rounded-xl border border-[#2c2f36] bg-[#12141a] text-white placeholder:text-[#7d8593] px-3.5 py-3"
                      />
                      <PasswordField value={password} onChange={setPassword} />
                    </div>
                    <button
                      disabled={pending}
                      onClick={submitLogin}
                      className="mt-6 w-full rounded-xl bg-[#f5a623] py-3.5 font-extrabold text-[#171a20] hover:bg-[#ffb840]"
                    >
                      {pending ? (
                        <Loader2 className="mx-auto animate-spin" />
                      ) : (
                        "Iniciar sesión"
                      )}
                    </button>
                    <button
                      disabled={passkeyBusy}
                      onClick={loginWithPasskey}
                      className="mt-3 w-full rounded-xl border border-[#2c2f36] bg-[#171a20] py-3 font-extrabold text-white"
                    >
                      <ShieldCheck className="mr-2 inline h-4 w-4" />
                      Entrar con huella / Face ID
                    </button>
                    <button
                      onClick={() => setAuthMode("register")}
                      className="mt-5 w-full text-sm font-extrabold"
                    >
                      Crear cuenta
                    </button>
                  </>
                ) : (
                  <>
                    <div className="mt-6 space-y-4">
                      <input
                        value={referralCode}
                        onChange={e =>
                          setReferralCode(e.target.value.toUpperCase())
                        }
                        placeholder="Código de invitación (opcional)"
                        className="w-full rounded-xl border border-[#2c2f36] bg-[#12141a] text-white placeholder:text-[#7d8593] px-3.5 py-3"
                      />
                      <input
                        value={fullName}
                        onChange={e => setFullName(e.target.value)}
                        placeholder="Nombre completo"
                        autoComplete="name"
                        className="w-full rounded-xl border border-[#2c2f36] bg-[#12141a] text-white placeholder:text-[#7d8593] px-3.5 py-3"
                      />
                      <input
                        value={email}
                        onChange={e => setEmail(e.target.value)}
                        type="email"
                        placeholder="nombre@ejemplo.com"
                        autoComplete="email"
                        className="w-full rounded-xl border border-[#2c2f36] bg-[#12141a] text-white placeholder:text-[#7d8593] px-3.5 py-3"
                      />
                      <input
                        value={registerPhone}
                        onChange={e => setRegisterPhone(e.target.value)}
                        type="tel"
                        placeholder="Teléfono"
                        autoComplete="tel"
                        className="w-full rounded-xl border border-[#2c2f36] bg-[#12141a] text-white placeholder:text-[#7d8593] px-3.5 py-3"
                      />
                      <input
                        value={registerAddress}
                        onChange={e => setRegisterAddress(e.target.value)}
                        placeholder="Dirección de entrega"
                        autoComplete="street-address"
                        className="w-full rounded-xl border border-[#2c2f36] bg-[#12141a] text-white placeholder:text-[#7d8593] px-3.5 py-3"
                      />
                      <input
                        value={registerLocality}
                        onChange={e => setRegisterLocality(e.target.value)}
                        placeholder="Localidad"
                        autoComplete="address-level2"
                        className="w-full rounded-xl border border-[#2c2f36] bg-[#12141a] text-white placeholder:text-[#7d8593] px-3.5 py-3"
                      />
                      <PasswordField
                        value={password}
                        onChange={setPassword}
                        label="Contraseña segura"
                      />
                    </div>
                    <button
                      disabled={pending}
                      onClick={submitRegister}
                      className="mt-6 w-full rounded-xl bg-[#f5a623] py-3.5 font-extrabold text-[#171a20] hover:bg-[#ffb840]"
                    >
                      Crear cuenta
                    </button>
                    <button
                      onClick={() => setAuthMode("login")}
                      className="mt-5 w-full text-sm font-extrabold"
                    >
                      Ya tengo cuenta
                    </button>
                  </>
                )}
              </div>
            )}
            {panel === "account" && isAuthenticated && (
              <div className="-mx-5 -mt-5 min-h-[calc(100vh-2.5rem)] bg-[#0b0d12] p-5 text-white sm:-mx-8 sm:-mt-8 sm:p-10">
                <div className="mx-auto max-w-2xl">
                  <div className="flex items-center justify-between">
                    <button
                      onClick={() => setPanel("profile")}
                      className="flex items-center gap-2 text-sm font-extrabold text-[#7ee2b8]"
                    >
                      <ArrowLeft className="h-4 w-4" /> Perfil
                    </button>
                    <button
                      onClick={() => setPanel(null)}
                      aria-label="Cerrar cuenta"
                      className="grid h-9 w-9 place-items-center rounded-full border border-[#2c2f36] bg-[#171a20] text-white"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="mt-6 rounded-[1.75rem] bg-[#171715] p-5 text-white shadow-lg">
                    <p className="text-[11px] font-black uppercase tracking-[.22em] text-[#ffd72e]">
                      Perfil · Cuenta
                    </p>
                    <h2 className="mt-2 text-3xl font-black">Tu cuenta</h2>
                    <p className="mt-2 break-words text-sm text-[#e7e5dc]">
                      {user?.email}
                    </p>
                  </div>
                  {canAccessPlusClub && (
                    <div className="mt-4 rounded-2xl border border-[#3a2a08] bg-[#2a2110] p-4">
                      <p className="text-xs font-bold uppercase text-[#7ee2b8]">
                        PIKI Pass
                      </p>
                      <p className="mt-1 text-sm font-extrabold">
                        {engagement?.pass
                          ? `Activo hasta ${new Date(engagement.pass.expiresAt).toLocaleDateString("es-ES")}`
                          : "Ahorro de envíos"}
                      </p>
                      <p className="mt-1 text-2xl font-black">
                        {Number(engagement?.savings?.savedOnDelivery || 0)
                          .toFixed(2)
                          .replace(".", ",")}{" "}
                        €{" "}
                        <span className="text-xs font-bold text-[#a7adb8]">
                          ahorrados en entregas
                        </span>
                      </p>
                    </div>
                  )}
                  <section className="mt-4 rounded-[1.5rem] border border-[#23262e] bg-[#12141a] p-5 shadow-sm">
                    <p className="text-xs font-black uppercase tracking-[.16em] text-[#7ee2b8]">
                      Datos de entrega
                    </p>
                    <h3 className="mt-1 text-lg font-black">
                      Tu información habitual
                    </h3>
                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      <label className="text-xs font-bold text-[#a7adb8]">
                        Correo electrónico
                        <input
                          value={profileEmail}
                          onChange={e => setProfileEmail(e.target.value)}
                          type="email"
                          autoComplete="email"
                          className="mt-1 w-full rounded-xl border border-[#2c2f36] bg-[#171a20] px-3 py-2.5 text-sm text-white outline-none placeholder:text-[#7d8593] focus:border-[#f5a623]"
                        />
                      </label>
                      <label className="text-xs font-bold text-[#a7adb8]">
                        Teléfono
                        <input
                          value={profilePhone}
                          onChange={e => setProfilePhone(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-[#2c2f36] bg-[#171a20] px-3 py-2.5 text-sm text-white outline-none placeholder:text-[#7d8593] focus:border-[#f5a623]"
                        />
                      </label>
                      <label className="text-xs font-bold text-[#a7adb8]">
                        Localidad
                        <input
                          value={profileLocality} readOnly
                          aria-label="Localidad de perfil, solo lectura"
                          className="mt-1 w-full rounded-xl border border-[#2c2f36] bg-[#12141a] px-3 py-2.5 text-sm text-[#c8cdd6]"
                        />
                      </label>
                    </div>
                    <label className="mt-3 block text-xs font-bold text-[#a7adb8]">
                      Dirección habitual
                      <input
                        value={profileAddress} readOnly
                        aria-label="Dirección habitual, solo lectura"
                        className="mt-1 w-full rounded-xl border border-[#2c2f36] bg-[#12141a] px-3 py-2.5 text-sm text-[#c8cdd6]"
                      />
                    </label>
                    <p className="mt-2 text-xs text-[#a7adb8]">
                      La dirección se confirma desde el selector del mapa para
                      proteger la entrega.
                    </p>
                    <button
                      onClick={saveProfile}
                      className="mt-4 w-full rounded-xl bg-[#171715] py-3 text-xs font-extrabold text-white"
                    >
                      Guardar datos
                    </button>
                  </section>
                  <button
                    onClick={() => setPanel("payments")}
                    className="mt-4 flex w-full items-center justify-between rounded-[1.5rem] border border-[#23262e] bg-[#12141a] p-5 text-left shadow-sm"
                  >
                    <span>
                      <CreditCard className="mr-3 inline h-5 w-5 text-[#7ee2b8]" />
                      <span className="font-black">Métodos de pago</span>
                      <span className="mt-1 block pl-8 text-xs font-semibold text-[#a7adb8]">
                        Tarjetas protegidas por Stripe
                      </span>
                    </span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                  <section className="mt-4 rounded-[1.5rem] border border-[#23262e] bg-[#12141a] p-5 shadow-sm">
                    <div className="flex items-center gap-3">
                      <span className="grid h-10 w-10 place-items-center rounded-full bg-[#1f6b4a]">
                        <ShieldCheck className="h-5 w-5 text-[#7ee2b8]" />
                      </span>
                      <div>
                        <h3 className="font-black">Seguridad biométrica</h3>
                        <p className="mt-1 text-xs text-[#a7adb8]">
                          Huella, Face ID o PIN mediante WebAuthn.
                        </p>
                      </div>
                    </div>
                    <button
                      disabled={passkeyBusy || !webauthnSupported}
                      onClick={activatePasskey}
                      className="mt-4 w-full rounded-xl bg-[#171715] py-3 text-xs font-extrabold text-white"
                    >
                      {passkeyBusy
                        ? "Configurando…"
                        : webauthnSupported
                          ? "Activar inicio biométrico"
                          : "Abre Chrome para activar biometría"}
                    </button>
                  </section>
                  <button
                    onClick={() => {
                      void logout().then(() => {
                        try {
                          localStorage.removeItem("piki-customer-session");
                        } catch {}
                        setPanel(null);
                      });
                    }}
                    className="mt-5 w-full rounded-xl border border-[#2c2f36] bg-[#171a20] py-3.5 font-extrabold text-white"
                  >
                    <LogOut className="mr-2 inline h-4 w-4" />
                    Cerrar sesión
                  </button>
                </div>
              </div>
            )}
            {panel === "support" && (
              <div>
                <button
                  onClick={() => setPanel("profile")}
                  className="mb-5 flex items-center gap-2 text-sm font-extrabold text-[#7ee2b8]"
                >
                  <ArrowLeft className="h-4 w-4" /> Volver al perfil
                </button>
                <CustomerSupport />
              </div>
            )}
            {panel === "map" && (
              <div className="mt-6">
                <button
                  onClick={() => setPanel(null)}
                  className="mb-5 flex items-center gap-2 text-sm font-extrabold text-[#7ee2b8]"
                >
                  <ArrowLeft className="h-4 w-4" /> Volver
                </button>
                <div className="mb-4 rounded-2xl border border-[#3a2a08] bg-[#2a2110] p-4 font-extrabold text-[#ffd72e]">
                  Restaurantes en tu zona
                </div>
                <MapView
                  initialCenter={{ lat: 38.9908, lng: -0.5185 }}
                  initialZoom={14}
                  className="h-[420px]"
                  onMapReady={map => {
                    mapRef.current = map;
                  }}
                  points={restaurants
                    .slice(0, 6)
                    .map((restaurant, index) => ({
                      lat: 38.9908 + index * 0.0012,
                      lng: -0.5185 + index * 0.0015,
                      label: restaurant.name,
                      kind: "restaurant",
                    }))}
                />
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
