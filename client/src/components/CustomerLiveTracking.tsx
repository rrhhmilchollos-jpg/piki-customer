import { MessageCircle, Phone } from "lucide-react";
import { customerRiderIdentity, type CustomerRiderIdentityInput } from "@shared/customerRiderIdentity";
import { IdentityPhoto } from "./IdentityPhoto";
import { MapView } from "./Map";
import { useEffect, useState } from "react";
import { CUSTOMER_GPS_STALE_MS, hasFreshCustomerGps } from "@/lib/customerTrackingRealtime";

export type CustomerTrackingView = CustomerRiderIdentityInput & { available?: boolean; vehicle?: string | null; phase?: string; etaMinutes?: number | null; latitude?: number | null; longitude?: number | null; destinationLatitude?: number | null; destinationLongitude?: number | null; restaurantLatitude?: number | null; restaurantLongitude?: number | null; restaurantName?: string | null; routeGeometry?: Array<{ lat: number; lng: number }> | null; routingDegraded?: boolean; accuracyMeters?: number | null; updatedAt?: number | null; riderLocality?: string | null };

/** ETA grande del diseño oficial solo con dato real del backend; nunca inventar minutos. */
export function liveTrackingEtaLabel(etaMinutes?: number | null): string | null {
  if (typeof etaMinutes !== "number" || !Number.isFinite(etaMinutes) || etaMinutes <= 0) return null;
  const minutes = Math.round(etaMinutes);
  if (minutes <= 2) return "Llega en 1–3 min";
  return `Llega en ${Math.max(1, minutes - 2)}–${minutes + 2} min`;
}

export function CustomerLiveTracking({ isAuthenticated, guestAccessVerified = false, tracking, loading, onOpenChat }: { isAuthenticated: boolean; guestAccessVerified?: boolean; tracking?: CustomerTrackingView | null; loading: boolean; onOpenChat?: () => void }) {
  const [, refreshClock] = useState(0);
  useEffect(() => {
    if ((!isAuthenticated && !guestAccessVerified) || typeof tracking?.updatedAt !== "number") return;
    const refresh = () => refreshClock(value => value + 1);
    const remaining = tracking.updatedAt + CUSTOMER_GPS_STALE_MS - Date.now();
    const timer = remaining > 0 && remaining <= CUSTOMER_GPS_STALE_MS ? window.setTimeout(refresh, remaining) : undefined;
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [tracking?.updatedAt, isAuthenticated, guestAccessVerified]);
  if (!isAuthenticated && !guestAccessVerified) return <div className="bg-[#0F1012] px-5 pb-24 pt-20 text-sm text-[#c8cdd6]">Usa el acceso invitado guardado en este dispositivo o la cuenta que realizó el pedido para ver su seguimiento.</div>;
  const rider = customerRiderIdentity(tracking);
  if (loading && !tracking) return <div aria-label="Cargando seguimiento" className="h-80 animate-pulse bg-[#15181d]" />;
  if (!rider) return <div className="bg-[#0F1012] px-5 pb-24 pt-20 text-sm text-[#8b93a3]">Todavía no hay un rider asignado confirmado para este pedido.</div>;
  const vehicle = tracking?.vehicle === "moto" ? "Moto eléctrica" : tracking?.vehicle === "car" ? "Coche" : tracking?.vehicle === "electric_scooter" ? "Patinete eléctrico" : tracking?.vehicle === "bike" ? "Bicicleta" : null;
  const etaLabel = liveTrackingEtaLabel(tracking?.etaMinutes);
  const heading = tracking?.phase === "going_to_customer"
    ? `Tu rider ${rider.name} está en camino`
    : tracking?.phase === "going_to_restaurant"
      ? `${rider.name} va al restaurante`
      : `${rider.name} está con tu pedido`;
  const riderCard = (
    <div className="mx-5 flex min-w-0 items-center gap-3 rounded-2xl border border-[#2A2D35] bg-[#0F1012] p-3">
      <IdentityPhoto key={`${rider.id}:${rider.photoUrl}`} name={rider.name} photoUrl={rider.photoUrl} className="h-12 w-12 border-2 border-[#F5A623]" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-base font-extrabold text-white">{rider.name} · Rider PIKI{tracking?.riderLocality ? ` ${tracking.riderLocality}` : ""}</p>
        <p className="text-xs text-[#8b93a3]">{vehicle || "En reparto"}</p>
      </div>
      <a href="tel:+34634038662" aria-label={`Llamar a Soporte PIKI sobre la entrega de ${rider.name}`} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#F5A623] text-[#171a20] transition hover:bg-[#ffb840]">
        <Phone aria-hidden="true" className="h-5 w-5" />
      </a>
      <button type="button" onClick={onOpenChat} disabled={!onOpenChat} aria-label={`Chat con ${rider.name}`} className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-[#2A2D35] bg-[#23262e] text-white transition hover:border-[#F5A623] disabled:opacity-50">
        <MessageCircle aria-hidden="true" className="h-5 w-5" />
      </button>
    </div>
  );
  const hasLocation = hasFreshCustomerGps(tracking);
  if (!hasLocation) return <section className="bg-[#0F1012] pb-8 pt-20">{riderCard}<p className="px-5 pt-4 text-xs text-[#8b93a3]">El seguimiento GPS aparecerá cuando haya una señal reciente; la ubicación solo se comparte durante la entrega.</p></section>;

  const restaurantPoint = typeof tracking?.restaurantLatitude === "number" && typeof tracking?.restaurantLongitude === "number"
    ? [{ lat: tracking.restaurantLatitude, lng: tracking.restaurantLongitude, label: tracking.restaurantName || "Restaurante", kind: "pickup" as const }]
    : [];
  const etaLine = tracking?.routingDegraded
    ? "Ruta vial temporalmente no disponible"
    : etaLabel || "Tiempo estimado actualizando…";
  const lastSignal = tracking?.updatedAt ? new Date(tracking.updatedAt).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }) : "sin fecha disponible";

  return (
    <section aria-label="Seguimiento en vivo" className="bg-[#0F1012]">
      <div className="relative">
        <MapView
          className="h-[52dvh] min-h-80 w-full"
          initialCenter={{ lat: tracking!.latitude!, lng: tracking!.longitude! }}
          initialZoom={15}
          interactive={false}
          followRider
          liveLabels
          route={tracking!.routeGeometry && tracking!.routeGeometry.length >= 2 ? tracking!.routeGeometry : []}
          points={[
            ...restaurantPoint,
            { lat: tracking!.latitude!, lng: tracking!.longitude!, label: `${rider.name} en ruta`, kind: "rider" },
            ...(typeof tracking!.destinationLatitude === "number" && typeof tracking!.destinationLongitude === "number" ? [{ lat: tracking!.destinationLatitude, lng: tracking!.destinationLongitude, label: "Tu casa", kind: "dropoff" as const }] : []),
          ]}
        />
        <p className="sr-only">{rider.name} · Ubicación actual. {heading}. {etaLine} · última señal {lastSignal}</p>
      </div>
      <div className="pb-2 pt-4">{riderCard}</div>
    </section>
  );
}
