import { Navigation } from "lucide-react";
import { customerRiderIdentity, type CustomerRiderIdentityInput } from "@shared/customerRiderIdentity";
import { IdentityPhoto } from "./IdentityPhoto";
import { MapView } from "./Map";
import { useEffect, useState } from "react";
import { CUSTOMER_GPS_STALE_MS, hasFreshCustomerGps } from "@/lib/customerTrackingRealtime";

export type CustomerTrackingView = CustomerRiderIdentityInput & { available?: boolean; vehicle?: string | null; phase?: string; etaMinutes?: number | null; latitude?: number | null; longitude?: number | null; destinationLatitude?: number | null; destinationLongitude?: number | null; routeGeometry?: Array<{ lat: number; lng: number }> | null; routingDegraded?: boolean; accuracyMeters?: number | null; updatedAt?: number | null };
export function CustomerLiveTracking({ isAuthenticated, guestAccessVerified = false, tracking, loading }: { isAuthenticated: boolean; guestAccessVerified?: boolean; tracking?: CustomerTrackingView | null; loading: boolean }) {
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
  if (!isAuthenticated && !guestAccessVerified) return <div className="mt-4 rounded-2xl border bg-[#f5f8f3] p-4 text-xs">Usa el acceso invitado guardado en este dispositivo o la cuenta que realizó el pedido para ver su seguimiento.</div>;
  const rider = customerRiderIdentity(tracking);
  if (loading && !tracking) return <div aria-label="Cargando seguimiento" className="mt-4 h-28 animate-pulse rounded-2xl bg-[#edf2ea]" />;
  if (!rider) return <div className="mt-4 rounded-2xl border bg-[#f5f8f3] p-4 text-xs text-[#647166]">Todavía no hay un rider asignado confirmado para este pedido.</div>;
  const vehicle = tracking?.vehicle === "moto" ? "Moto" : tracking?.vehicle === "car" ? "Coche" : tracking?.vehicle === "electric_scooter" ? "Patinete eléctrico" : tracking?.vehicle === "bike" ? "Bicicleta" : null;
  const riderCard = <div className="mb-4 flex min-w-0 items-center gap-3 rounded-2xl border border-[#dbe5d7] bg-white p-3">
    <IdentityPhoto key={`${rider.id}:${rider.photoUrl}`} name={rider.name} photoUrl={rider.photoUrl} />
    <div className="min-w-0"><p className="text-xs font-bold uppercase text-[#718076]">Tu rider asignado</p><p className="whitespace-normal break-words text-base font-extrabold [overflow-wrap:anywhere]">{rider.name}</p>{vehicle && <p className="text-xs text-[#6c786e]">{vehicle}</p>}</div>
  </div>;
  const hasLocation = hasFreshCustomerGps(tracking);
  if (!hasLocation) return <section className="mt-4">{riderCard}<p className="rounded-2xl border bg-[#f5f8f3] p-4 text-xs text-[#647166]">El seguimiento GPS aparecerá cuando haya una señal reciente; la ubicación solo se comparte durante la entrega.</p></section>;
  return <section className="mt-4">{riderCard}<div className="overflow-hidden rounded-2xl border border-[#dbe5d7] bg-white">
    <div className="flex items-center gap-2 px-4 py-3"><Navigation aria-hidden="true" className="h-4 w-4 shrink-0" /><div className="min-w-0"><p className="break-words text-sm font-extrabold [overflow-wrap:anywhere]">{rider.name} · Ubicación actual</p><p className="text-xs text-[#6c786e]">{tracking?.phase === "going_to_customer" ? "Yendo a tu domicilio" : tracking?.phase === "going_to_restaurant" ? "Yendo al restaurante" : "Esperando que preparen tu pedido"}</p></div></div>
    <MapView className="h-52" initialCenter={{ lat: tracking!.latitude!, lng: tracking!.longitude! }} initialZoom={16} interactive={false} followRider route={tracking!.routeGeometry && tracking!.routeGeometry.length >= 2 ? tracking!.routeGeometry : []} points={[{ lat: tracking!.latitude!, lng: tracking!.longitude!, label: `${rider.name} · GPS`, kind: "rider" }, ...(typeof tracking!.destinationLatitude === "number" && typeof tracking!.destinationLongitude === "number" ? [{ lat: tracking!.destinationLatitude, lng: tracking!.destinationLongitude, label: "Tu domicilio", kind: "dropoff" as const }] : [])]} />
    <p className="px-4 py-3 text-[11px] text-[#748074]">{tracking?.routingDegraded ? "Ruta vial temporalmente no disponible" : `Tiempo estimado: ${tracking?.etaMinutes ? `${tracking.etaMinutes} min` : "actualizando…"}`} · última señal {tracking?.updatedAt ? new Date(tracking.updatedAt).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }) : "sin fecha disponible"}</p>
  </div></section>;
}
