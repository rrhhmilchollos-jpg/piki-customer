import { Clock3, MapPin, Phone, Star, Truck, X } from "lucide-react";
import type { OpeningHoursDay, Restaurant } from "../../../server/catalog";
import { isRestaurantOrderable, getRestaurantUnavailableLabel } from "../../../shared/catalogAvailability";

type RestaurantInfoModalProps = {
  restaurant: Restaurant;
  onClose: () => void;
};

function openingHoursLabel(day: OpeningHoursDay) {
  if (day.closed) return "Cerrado";
  const slots = [day.morning, day.afternoon, day.evening]
    .filter((slot) => slot && !slot.closed && (slot.open || slot.close))
    .map((slot) => `${slot?.open || "—"} – ${slot?.close || "—"}`);
  return slots.length ? slots.join(" · ") : `${day.open || "—"} – ${day.close || "—"}`;
}

export function RestaurantInfoModal({ restaurant, onClose }: RestaurantInfoModalProps) {
  const profile = restaurant.partnerProfile;
  const openingHours = profile?.openingHours;
  const dayNames = [["lunes", "monday"], ["martes", "tuesday"], ["miércoles", "wednesday"], ["jueves", "thursday"], ["viernes", "friday"], ["sábado", "saturday"], ["domingo", "sunday"]] as const;
  const normalizeDay = (value: string) => value.toLocaleLowerCase("es-ES").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const openingEntries = dayNames.flatMap(([label, english]) => {
    const regularKey = Object.keys(profile?.regularHours || {}).find((key) => normalizeDay(key) === normalizeDay(label) || normalizeDay(key) === english);
    const legacyKey = Object.keys(openingHours || {}).find((key) => {
      const normalized = normalizeDay(key);
      return normalized === normalizeDay(label) || normalized === english;
    });
    if (regularKey) {
      const intervals = profile?.regularHours?.[regularKey] || [];
      return [[label, intervals.length ? intervals.map((interval) => `${interval.open}–${interval.close}`).join(" · ") : "Cerrado"] as const];
    }
    const legacy = legacyKey ? openingHours?.[legacyKey] : undefined;
    return legacy ? [[label, openingHoursLabel(legacy)] as const] : [];
  });
  const hasReviews = Number(restaurant.reviews) >= 3 && typeof restaurant.rating === "number" && Number.isFinite(restaurant.rating);
  const orderable = isRestaurantOrderable(restaurant);

  return (
    <div className="fixed inset-0 z-[65] grid place-items-center bg-black/70 p-4 backdrop-blur-sm" onMouseDown={onClose}>
      <section role="dialog" aria-modal="true" aria-label={`Información de ${restaurant.name}`} onMouseDown={event => event.stopPropagation()} className="max-h-[90vh] w-full max-w-lg overflow-hidden rounded-[2rem] border border-[#23262e] bg-[#0b0d12] text-white shadow-2xl">
        <header className="flex items-start justify-between gap-4 border-b border-[#23262e] p-5 sm:p-7">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-[.16em] text-[#f5a623]">Información del establecimiento</p>
            <h2 className="mt-1 font-display text-3xl font-semibold tracking-[-.05em] text-white">{restaurant.name}</h2>
            <p className="mt-1 text-sm text-[#a7adb8]">{orderable ? "Carta, horario y condiciones de entrega." : `${getRestaurantUnavailableLabel(restaurant)} · Consulta la carta y programa tu pedido para una franja publicada.`}</p>
          </div>
          <button onClick={onClose} className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-[#2c2f36] bg-[#171a20] text-white" aria-label="Cerrar información"><X className="h-5 w-5" /></button>
        </header>
        <div className="max-h-[68vh] overflow-y-auto p-5 sm:p-7">
          <div className="grid gap-3 sm:grid-cols-3">
            {hasReviews ? <div className="rounded-2xl bg-[#12141a] p-4 ring-1 ring-[#23262e]"><Star className="h-5 w-5 fill-[#f5aa31] text-[#f5aa31]" /><p className="mt-3 text-lg font-extrabold">{restaurant.rating!.toFixed(1)}</p><p className="text-xs text-[#a7adb8]">{restaurant.reviews} reseñas</p></div> : <div className="rounded-2xl bg-[#12141a] p-4 ring-1 ring-[#23262e]"><p className="mt-3 text-sm font-extrabold text-[#7ee2b8]">★ Nuevo</p><p className="text-xs text-[#a7adb8]">Aún reuniendo reseñas</p></div>}
            {orderable && (restaurant.eta || restaurant.etaMinutes) && <div className="rounded-2xl bg-[#12141a] p-4 ring-1 ring-[#23262e]"><Clock3 className="h-5 w-5 text-[#f5a623]" /><p className="mt-3 text-lg font-extrabold">{restaurant.eta || `${restaurant.etaMinutes?.[0]}–${restaurant.etaMinutes?.[1]} min`}</p><p className="text-xs text-[#a7adb8]">Tiempo estimado</p></div>}
            <div className="rounded-2xl bg-[#12141a] p-4 ring-1 ring-[#23262e]"><Truck className="h-5 w-5 text-[#7ee2b8]" /><p className="mt-3 text-lg font-extrabold">{orderable ? "Según tu dirección" : "Programable"}</p><p className="text-xs text-[#a7adb8]">El coste y la cobertura exactos se confirman antes de pagar.</p></div>
          </div>
          {restaurant.tagline && <div className="mt-5 rounded-2xl bg-[#2a2110] p-4 text-sm leading-relaxed text-[#c8cdd6]"><strong className="text-white">Sobre el establecimiento</strong><p className="mt-1">{restaurant.tagline}</p></div>}
          <div className="mt-5 space-y-3 rounded-2xl border border-[#23262e] bg-[#12141a] p-4">
            <h3 className="font-extrabold text-white">Dónde encontrarlo</h3>
            {restaurant.address && <p className="flex items-start gap-2 text-sm text-[#a7adb8]"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#f5a623]" />{restaurant.address}</p>}
            {restaurant.phone && <p className="flex items-center gap-2 text-sm text-[#a7adb8]"><Phone className="h-4 w-4 shrink-0 text-[#7ee2b8]" />{restaurant.phone}</p>}
            {!restaurant.address && !restaurant.phone && <p className="text-sm text-[#a7adb8]">La dirección exacta y el contacto operativo se muestran cuando el establecimiento los publica en PIKI.</p>}
          </div>
          <div className="mt-5 rounded-2xl border border-[#23262e] bg-[#12141a] p-4">
            <h3 className="font-extrabold text-white">Horario de apertura</h3>
            {profile?.hasInvalidOpeningHours ? <p className="mt-2 text-sm leading-relaxed text-[#a7adb8]">Horario no disponible: los datos publicados están incompletos o son ilegibles.</p> : openingEntries.length ? <div className="mt-3 space-y-2">{openingEntries.map(([day, value]) => <div key={day} className="flex justify-between gap-4 text-sm"><span className="capitalize text-[#a7adb8]">{day}</span><span className="font-bold text-white">{value}</span></div>)}</div> : <p className="mt-2 text-sm leading-relaxed text-[#a7adb8]">Horario no publicado. No confirma apertura ni disponibilidad.</p>}
            {profile?.timeZone && <p className="mt-3 text-xs text-[#a7adb8]">Zona horaria del comercio: {profile.timeZone}</p>}
            {!profile?.hasInvalidOpeningHours && profile?.hourOverrides?.length ? <div className="mt-4 border-t border-[#23262e] pt-3"><p className="text-xs font-extrabold uppercase tracking-wide text-[#a7adb8]">Excepciones publicadas</p><div className="mt-2 space-y-1.5">{profile.hourOverrides.map((override) => <p key={`${override.date}-${override.endDate || ""}`} className="text-sm text-[#c8cdd6]">{override.date}{override.endDate && override.endDate !== override.date ? ` – ${override.endDate}` : ""}: {override.closed ? "Cerrado" : override.intervals.map((interval) => `${interval.open}–${interval.close}`).join(" · ") || "Sin franjas"}</p>)}</div></div> : null}
          </div>
        </div>
        <footer className="border-t border-[#23262e] bg-[#0b0d12] p-5 sm:p-7"><button onClick={onClose} className="w-full rounded-xl bg-[#f5a623] py-3.5 text-sm font-extrabold text-[#171a20] hover:bg-[#ffb840]">{orderable ? "Volver a la carta" : "Consultar carta y programar"}</button></footer>
      </section>
    </div>
  );
}
