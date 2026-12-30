import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { QueryClient, QueryClientProvider, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BellRing, Clock3, Loader2, Printer, ShieldCheck, Store, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { InstallAppBanner } from "@/components/InstallAppBanner";
import { callNative, type NativeOrderTicket } from "@/lib/nativeBridge";
import { createPartnerApi, PartnerApiError, partnerPermission, type PartnerApi, type PartnerEmployee, type PartnerLocation, type PartnerOrder, type PartnerReservation } from "@/lib/partnerApi";
import { connectPartnerRealtime, type PartnerRealtimeState } from "@/lib/partnerRealtime";
import { createPartnerAlertController, formatPartnerInstant, isScheduledKitchenOrder, kitchenReleased, partnerCanAlert, partnerCanPrint } from "@/lib/partnerKitchen";

const money = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });
type Session = { employee: PartnerEmployee; locations: PartnerLocation[] };
const message = (error: unknown) => error instanceof Error ? error.message : "No se pudo validar la respuesta de la API central.";

/** The Customer router intentionally does not mount this operational surface.
 * This module is ready for the authorized Partner entry point; it never falls
 * back to the local Drizzle router or a Customer account. */
export default function Partners() {
  const [api] = useState(() => createPartnerApi());
  const [client] = useState(() => new QueryClient());
  const [session, setSession] = useState<Session | null>(null);
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const unsubscribe = api.subscribe(() => { client.clear(); setSession(null); });
    return () => { unsubscribe(); api.clear(); client.clear(); };
  }, [api, client]);
  const login = async (event: FormEvent) => {
    event.preventDefault(); setPending(true); setError("");
    try { setSession(await api.login(identifier, password)); }
    catch (cause) { setError(message(cause)); }
    finally { setPassword(""); setPending(false); }
  };
  if (!session) return <main className="grid min-h-screen place-items-center bg-[#f7f3ed] p-5"><form onSubmit={event => void login(event)} className="w-full max-w-md space-y-5 rounded-3xl border border-[#e9dfd5] bg-white p-8">
    <ShieldCheck className="h-9 w-9 text-[#dc5c35]" /><h1 className="font-display text-3xl font-semibold">PIKI Partners</h1>
    <p className="text-sm text-[#68746a]">Accede con tu cuenta operativa autorizada. Los locales y permisos los valida la API central; una cuenta de cliente no concede acceso.</p>
    <label className="block text-sm font-bold">Correo o ID PIKI<input required autoComplete="username" value={identifier} onChange={event => setIdentifier(event.target.value)} className="mt-2 w-full rounded-xl border p-3" /></label>
    <label className="block text-sm font-bold">Contraseña<input required type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} className="mt-2 w-full rounded-xl border p-3" /></label>
    {error && <p role="alert" className="text-sm text-red-800">{error} No se ha habilitado ningún acceso alternativo.</p>}
    <button disabled={pending} className="w-full rounded-xl bg-[#FFD72E] p-3 font-extrabold disabled:opacity-50">{pending ? "Validando acceso…" : "Acceder"}</button>
    <a className="block text-sm underline" href="https://partners.pikidelivery.com/">Abrir portal Partner · recuperación y configuración</a>
  </form></main>;
  return <QueryClientProvider client={client}><PartnerConsole key={`${api.scope()}:${session.employee.id}:${session.employee.tenantId}`} api={api} session={session} /></QueryClientProvider>;
}

function PartnerConsole({ api, session }: { api: PartnerApi; session: Session }) {
  const [activeStoreId, setActiveStoreId] = useState(session.locations[0]?.id || "");
  const activeStore = session.locations.find(store => store.id === activeStoreId);
  return <div className="min-h-screen bg-[#f7f3ed] text-[#171715]">
    <header className="border-b bg-[#FFFDF5] px-5 py-4"><div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-widest text-[#dc5c35]">Centro partner</p><h1 className="font-display text-2xl font-semibold">PIKI Partners</h1></div><div className="flex items-center gap-4"><span className="text-sm">{session.employee.name || "Cuenta operativa"}</span><button className="rounded-xl border px-4 py-2 text-sm font-bold" onClick={() => void api.logout().catch(() => toast.error("Sesión local cerrada. No se pudo confirmar la revocación en la API."))}>Cerrar sesión</button></div></div></header>
    <main className="mx-auto max-w-7xl space-y-6 px-5 py-6">
      <InstallAppBanner service="partners" />
      <label className="block text-sm font-bold"><Store className="mr-2 inline h-4 w-4" />Establecimiento autorizado<select value={activeStoreId} onChange={event => setActiveStoreId(event.target.value)} className="mt-2 block w-full rounded-xl border bg-white p-3 sm:max-w-xl">{session.locations.map(store => <option key={store.id} value={store.id}>{store.name} · {store.locality}</option>)}</select></label>
      {!activeStore ? <p role="status">La API no ha asignado establecimientos a esta sesión. Contacta con Administración.</p> : <PartnerKitchen key={`${session.employee.tenantId}:${activeStore.id}`} api={api} employee={session.employee} store={activeStore} />}
      <p className="text-xs text-[#68746a]">La carta, el alta de locales y las alertas de fondo se gestionan en el <a href="https://partners.pikidelivery.com/" className="underline">portal Partner</a>. Esta integración no sustituye esas operaciones por datos locales ni registra dispositivos contra el servidor legacy.</p>
    </main>
  </div>;
}

function PartnerKitchen({ api, employee, store }: { api: PartnerApi; employee: PartnerEmployee; store: PartnerLocation }) {
  const client = useQueryClient();
  const scope = api.scope();
  const key = ["partner", scope, employee.id, employee.tenantId, store.id];
  const canRead = partnerPermission(employee, store, "orders:read") && store.ordersEnabled;
  const canAccept = partnerPermission(employee, store, "orders:write");
  const canPrepare = partnerPermission(employee, store, "orders:prepare");
  const [scheduledOffset, setScheduledOffset] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [now, setNow] = useState(Date.now());
  const [realtimeState, setRealtimeState] = useState<PartnerRealtimeState>("fallback");
  const audio = useRef<AudioContext | null>(null);
  const activeAlert = useRef<PartnerOrder | null>(null);
  const ordersQuery = useQuery({ queryKey: [...key, "orders"], queryFn: ({ signal }) => api.orders(store.id, signal), enabled: canRead, refetchInterval: 5000, refetchIntervalInBackground: true, retry: false });
  const scheduledQuery = useQuery({ queryKey: [...key, "scheduled", scheduledOffset], queryFn: ({ signal }) => api.scheduled(store.id, scheduledOffset, signal), enabled: canRead, refetchInterval: 5000, retry: false });
  // Realtime invalidates the same authoritative snapshot used by polling. Never
  // append an unverified payload, nor resurrect a nonempty stale SSE array after [] ACK.
  const visibleOrders = ordersQuery.data || [];
  const fresh = canRead && online && ordersQuery.isSuccess && !ordersQuery.isError && now - ordersQuery.dataUpdatedAt < 15_000 && realtimeState !== "denied";
  const playAlert = () => {
    const context = audio.current;
    if (!context || context.state === "closed") return;
    void context.resume().catch(() => undefined);
    const oscillator = context.createOscillator(), gain = context.createGain();
    oscillator.type = "square"; oscillator.frequency.setValueAtTime(880, context.currentTime);
    gain.gain.setValueAtTime(0.0001, context.currentTime); gain.gain.exponentialRampToValueAtTime(0.12, context.currentTime + 0.02); gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.42);
    oscillator.connect(gain); gain.connect(context.destination); oscillator.start(); oscillator.stop(context.currentTime + 0.45);
  };
  const alerts = useMemo(() => createPartnerAlertController({
    start(order) { activeAlert.current = order; playAlert(); void callNative({ action: "alert.start", orderCode: order.publicCode, restaurant: order.restaurant?.name || store.name, customerName: order.customer?.name || "Cliente" }).catch(() => undefined); },
    stop(order) { activeAlert.current = null; void callNative({ action: "alert.stop", orderCode: order.publicCode }).catch(() => undefined); },
  }), [store.id]);
  useEffect(() => { alerts.sync(visibleOrders, fresh && soundEnabled); }, [alerts, visibleOrders, fresh, soundEnabled]);
  useEffect(() => {
    const timer = window.setInterval(() => { setNow(Date.now()); if (activeAlert.current) playAlert(); }, 1800);
    const connected = () => setOnline(true), disconnected = () => setOnline(false);
    window.addEventListener("online", connected); window.addEventListener("offline", disconnected);
    return () => { clearInterval(timer); window.removeEventListener("online", connected); window.removeEventListener("offline", disconnected); alerts.stop(); void audio.current?.close().catch(() => undefined); };
  }, [alerts]);
  useEffect(() => {
    if (!canRead) return;
    return connectPartnerRealtime({ api, restaurantId: store.id, onState: setRealtimeState, onEvent: () => { void client.invalidateQueries({ queryKey: key }); } });
  }, [api, store.id, employee.id, canRead]);
  const printTicket = async (order: PartnerOrder) => {
    if (!api.current(scope) || !fresh || order.restaurantId !== store.id || order.tenantId !== employee.tenantId || !partnerCanPrint(order)) return toast.error("Ticket bloqueado hasta confirmar aceptación y liberación en la API.");
    const ticket: NativeOrderTicket = { orderCode: order.publicCode, restaurant: order.restaurant?.name || store.name, customerName: order.customer?.name || "Cliente", customerPhone: order.customer?.phone || "", address: order.deliveryAddress, pickupPin: order.pickupPin || "", pickupQrUrl: order.pickupQrUrl || "", printCustomerContactEnabled: order.printCustomerContactEnabled !== false, totalCents: order.totalCents, items: order.items };
    try {
      const result = await callNative<{ printed?: boolean }>({ action: "printer.ticket", ticket });
      if (!result) toast("Impresión disponible en el comandero SUNMI");
      else if (result.printed) toast.success("Ticket enviado a la impresora SUNMI");
    } catch { toast.error("No se pudo imprimir el ticket. Comprueba el comandero."); }
  };
  const updateOrder = useMutation({
    mutationFn: ({ order, status }: { order: PartnerOrder; status: "accepted" | "ready_for_pickup" }) => {
      if (!fresh || !kitchenReleased(order) || (status === "accepted" && !partnerCanAlert(order))) throw new PartnerApiError("ORDER_RESERVED_OR_STALE", 409);
      return api.updateOrder(store.id, order, status);
    },
    onSuccess(updated, { status }) {
      if (!api.current(scope)) return;
      alerts.silence(updated._id);
      // Printing follows the persisted accepted response, never the button click.
      if (status === "accepted") void printTicket(updated);
      void client.invalidateQueries({ queryKey: key });
    },
    onError(error) { toast.error("La API no confirmó el cambio", { description: message(error) }); void client.invalidateQueries({ queryKey: key }); },
  });
  const enableSound = () => {
    const AudioCtor = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtor && !audio.current) audio.current = new AudioCtor();
    void audio.current?.resume().catch(() => undefined);
    setSoundEnabled(value => !value);
  };
  if (!canRead) return <section className="rounded-2xl border bg-white p-6"><h2 className="font-bold">Operativa no habilitada por la API</h2><p className="mt-2 text-sm">Este local no tiene permiso de pedidos o no está operativo ({store.reason || "permiso no concedido"}). No se han elevado privilegios.</p></section>;
  return <>
    <section className="space-y-3 rounded-2xl bg-[#171715] p-5 text-white"><h2 className="font-display text-2xl font-semibold">Operativa de cocina · {store.name}</h2><p className="text-sm text-[#d8e4d3]">Los programados son consultivos hasta que la API confirma su liberación de cocina. No suenan ni se imprimen antes.</p>
      <div className="flex flex-wrap items-center gap-3"><button onClick={enableSound} aria-pressed={soundEnabled} className="flex items-center gap-2 rounded-xl bg-[#FFD72E] px-4 py-3 text-sm font-extrabold text-[#171715]"><Volume2 className="h-4 w-4" />{soundEnabled ? "Desactivar sonido" : "Activar sonido"}</button><span className="text-xs">{!online ? "Sin conexión" : realtimeState === "live" ? "Eventos en directo" : realtimeState === "denied" ? "Eventos: acceso rechazado" : "Respaldo por consulta cada 5 s"}</span></div>
      <p className="text-xs text-[#d8e4d3]">Última confirmación API: {ordersQuery.dataUpdatedAt ? new Date(ordersQuery.dataUpdatedAt).toLocaleTimeString("es-ES") : "pendiente"}. {fresh ? "Bandeja confirmada." : "Sin confirmación reciente: sonido y acciones bloqueados."}</p>
      <p className="text-xs text-[#d8e4d3]">Los avisos de esta vista requieren que esté abierta; no equivalen a Web Push ni garantizan sonido con el navegador cerrado.</p>
    </section>
    {ordersQuery.isError && <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800">No se ha podido consultar cocina: {message(ordersQuery.error)}. La última bandeja, si existe, es solo informativa.</p>}
    <PartnerIncomingOrders store={store} orders={visibleOrders} reservations={scheduledQuery.data?.orders || []} loading={ordersQuery.isPending} scheduledLoading={scheduledQuery.isPending} scheduledError={scheduledQuery.isError ? message(scheduledQuery.error) : null} fresh={fresh} updating={updateOrder.isPending} canAccept={canAccept} canPrepare={canPrepare}
      onAccept={order => updateOrder.mutate({ order, status: "accepted" })} onReady={order => updateOrder.mutate({ order, status: "ready_for_pickup" })} onPrint={order => void printTicket(order)} onSilence={order => alerts.silence(order._id)} />
    <div className="flex gap-3 text-sm"><button disabled={scheduledOffset === 0 || scheduledQuery.isFetching} onClick={() => setScheduledOffset(offset => Math.max(0, offset - 50))} className="rounded-xl border bg-white px-4 py-2 disabled:opacity-40">Programados anteriores</button><button disabled={scheduledQuery.isError || !scheduledQuery.data?.hasMore || scheduledQuery.isFetching} onClick={() => { const next = scheduledQuery.data?.nextOffset; if (next != null) setScheduledOffset(next); }} className="rounded-xl border bg-white px-4 py-2 disabled:opacity-40">Más programados</button><button disabled={scheduledQuery.isFetching} onClick={() => { setScheduledOffset(0); void client.invalidateQueries({ queryKey: [...key, "scheduled"] }); }} className="rounded-xl border bg-white px-4 py-2 disabled:opacity-40">Refrescar desde el inicio</button></div>
  </>;
}

export function PartnerIncomingOrders({ store, orders, reservations, loading, scheduledLoading, scheduledError, fresh, updating, canAccept, canPrepare, onAccept, onSilence, onPrint, onReady }: {
  store: { name: string }; orders: PartnerOrder[]; reservations: PartnerReservation[]; loading: boolean; scheduledLoading: boolean; scheduledError: string | null;
  fresh: boolean; updating: boolean; canAccept: boolean; canPrepare: boolean;
  onAccept: (order: PartnerOrder) => void; onSilence: (order: PartnerOrder) => void; onPrint: (order: PartnerOrder) => void; onReady: (order: PartnerOrder) => void;
}) {
  const [tab, setTab] = useState<"immediate" | "scheduled">("immediate");
  const immediate = orders.filter(order => kitchenReleased(order));
  return <section className="rounded-2xl border border-[#e9dfd5] bg-white p-5 sm:p-7" aria-labelledby="incoming-orders-title">
    <h3 id="incoming-orders-title" className="font-display text-3xl font-semibold">Pedidos entrantes</h3><p className="mt-1 text-sm text-[#68746a]">{store.name} · datos de la API central</p>
    <div role="tablist" aria-label="Tipo de pedido" className="mt-5 flex gap-2"><button role="tab" id="immediate-tab" aria-controls="partner-orders-panel" aria-selected={tab === "immediate"} onClick={() => setTab("immediate")} className={`rounded-xl px-4 py-3 text-sm font-bold ${tab === "immediate" ? "bg-[#FFD72E]" : "bg-[#f7f3ed]"}`}>Inmediatos ({immediate.length})</button><button role="tab" id="scheduled-tab" aria-controls="partner-orders-panel" aria-selected={tab === "scheduled"} onClick={() => setTab("scheduled")} className={`rounded-xl px-4 py-3 text-sm font-bold ${tab === "scheduled" ? "bg-[#FFD72E]" : "bg-[#f7f3ed]"}`}>Programados</button></div>
    <div role="tabpanel" id="partner-orders-panel" aria-labelledby={tab === "immediate" ? "immediate-tab" : "scheduled-tab"} className="mt-5 space-y-3">
      {tab === "immediate" ? loading ? <p role="status"><Loader2 className="mr-2 inline h-4 w-4 animate-spin" />Consultando cocina…</p> : immediate.length ? immediate.map(order => <article key={order._id} className="flex flex-wrap items-center gap-3 rounded-xl border border-[#ebe1d7] bg-[#fffdfa] p-4">
        <BellRing className="h-5 w-5" /><div className="min-w-0 flex-1"><p className="text-sm font-extrabold">{order.publicCode} · {order.customer?.name || "Cliente"}</p><p className="text-xs text-[#68746a]">{order.deliveryAddress} · {money.format(order.totalCents / 100)}</p><p className="text-xs text-[#68746a]">Teléfono: {order.customer?.phone || "No facilitado"}</p>{order.pickupPin && <p className="mt-1 text-xs font-bold text-[#8a5a00]">PIN de recogida del rider: {order.pickupPin}</p>}{isScheduledKitchenOrder(order) && <p className="mt-1 text-xs">Programado liberado por la API · {formatPartnerInstant(order.scheduledFor, order.scheduledTimeZone)}</p>}</div>
        {partnerCanAlert(order) ? <><button disabled={!fresh || updating || !canAccept} onClick={() => onAccept(order)} className="rounded-lg bg-[#FFD72E] px-3 py-2 text-xs font-extrabold disabled:opacity-40">Aceptar</button><button onClick={() => onSilence(order)} className="rounded-lg border px-3 py-2 text-xs font-bold">Silenciar</button></> : partnerCanPrint(order) ? <><button disabled={!fresh || updating} onClick={() => onPrint(order)} className="flex items-center gap-1 rounded-lg border px-3 py-2 text-xs font-bold disabled:opacity-40"><Printer className="h-3.5 w-3.5" />Ticket</button>{["accepted", "preparing"].includes(order.status) && <button disabled={!fresh || updating || !canPrepare} onClick={() => onReady(order)} className="rounded-lg bg-[#d7e8cf] px-3 py-2 text-xs font-bold disabled:opacity-40">Marcar listo</button>}</> : <span className="text-xs font-bold">{order.status === "ready_for_pickup" ? "Listo para rider" : "En reparto"}</span>}
      </article>) : <p className="text-sm text-[#68746a]">No hay pedidos liberados de cocina en la última respuesta.</p> : <>
        <p className="text-sm text-[#68746a]">Reservas de consulta. La hora local no autoriza aceptación, sonido ni impresión; la liberación se confirma en la bandeja Inmediatos.</p>
        {scheduledError ? <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800">Programados no disponibles: {scheduledError}. No se han sustituido por datos simulados.</p> : scheduledLoading ? <p role="status">Consultando reservas…</p> : reservations.length ? reservations.map(order => <article key={order.id} className="rounded-xl border border-[#ebe1d7] bg-[#fffdfa] p-4"><p className="text-sm font-extrabold"><Clock3 className="mr-2 inline h-4 w-4" />{order.publicCode} · {money.format(order.totalCents / 100)}</p><p className="mt-2 text-sm">Entrega: {formatPartnerInstant(order.scheduledFor, order.scheduledTimeZone)}</p><p className="mt-1 text-xs text-[#68746a]">Liberación prevista: {formatPartnerInstant(order.releaseAt, order.scheduledTimeZone)}</p><p className="mt-2 text-xs font-bold">{order.state === "overdue_release" ? "Hora vencida: esperando liberación de la API" : order.state === "missing_schedule" ? "Horario pendiente: requiere revisión" : order.state === "soon" ? "Próxima liberación; todavía sin aviso de cocina" : "En espera"}</p></article>) : <p className="text-sm text-[#68746a]">No hay reservas en esta página confirmada por la API.</p>}
      </>}
    </div>
  </section>;
}
