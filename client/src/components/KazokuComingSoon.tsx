import { Clock3, MapPin, Sparkles } from "lucide-react";
import type { Restaurant } from "../../../server/catalog";
import { isRestaurantOrderable } from "@shared/catalogAvailability";
import type { CustomerAnnouncement } from "../lib/customerAnnouncements";
import { ProductAllergens } from "./ProductAllergens";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";

const money = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });
const KAZOKU_LAUNCH_LOCALITIES = ["Xàtiva", "Algemesí"] as const;

function normalizeLocality(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es-ES").trim();
}

function KazokuLaunchTeaser({ locality }: { locality: string }) {
  return <article aria-label={`Kazoku en ${locality}, próxima apertura`} className="overflow-hidden rounded-[1.6rem] border border-[#e8dfd2] bg-[#fffdf5] shadow-[0_12px_28px_rgba(35,31,22,.07)]">
    <div className="min-h-40 bg-[#171715] p-5 text-white sm:p-6">
      <p className="inline-flex items-center gap-1.5 rounded-full bg-[#FFD72E] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.13em] text-[#171715]"><Sparkles className="h-3 w-3" aria-hidden="true" /> Nuevo partner PIKI</p>
      <h3 className="mt-4 font-display text-3xl font-semibold tracking-[-0.04em]">Kazoku</h3>
      <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-white/85"><MapPin className="h-4 w-4 text-[#FFD72E]" aria-hidden="true" /> {locality}</p>
      <span className="mt-3 inline-flex rounded-full border border-[#FFD72E]/55 bg-[#FFD72E]/10 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-[#FFE88A]">Próximamente</span>
    </div>
    <div className="flex items-start gap-3 p-5 sm:p-6"><Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-[#b95231]" aria-hidden="true" /><p className="text-sm leading-relaxed text-[#536055]">Ficha informativa. Aún no hay productos; no se admiten pedidos ni pagos.</p></div>
  </article>;
}

function KazokuPublishedRestaurantCard({ restaurant, onOpen }: { restaurant: Restaurant; onOpen: (restaurant: Restaurant) => void }) {
  const locality = restaurant.locality?.trim() || "Localidad por confirmar";
  const orderable = isRestaurantOrderable(restaurant);
  return <article className="overflow-hidden rounded-[1.6rem] border border-[#e8dfd2] bg-white shadow-[0_12px_28px_rgba(35,31,22,.07)]">
    <button type="button" onClick={() => onOpen(restaurant)} className="block w-full text-left" aria-label={`${orderable ? "Ver carta" : "Ver ficha"} de ${restaurant.name} · ${locality}`}>
      <div className="min-h-40 bg-[#171715] p-5 text-white sm:p-6">
        <p className="inline-flex items-center gap-1.5 rounded-full bg-[#FFD72E] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.13em] text-[#171715]"><Sparkles className="h-3 w-3" aria-hidden="true" /> Partner PIKI · {locality}</p>
        <h3 className="mt-4 font-display text-3xl font-semibold tracking-[-0.04em]">{restaurant.name}</h3>
        <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-white/85"><MapPin className="h-4 w-4 text-[#FFD72E]" aria-hidden="true" /> {locality}</p>
        <span className="mt-3 inline-flex rounded-full border border-[#FFD72E]/55 bg-[#FFD72E]/10 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-[#FFE88A]">{orderable ? "Carta activa" : "Ficha publicada"}</span>
      </div>
      <div className="flex items-start gap-3 p-5 sm:p-6"><Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-[#b95231]" aria-hidden="true" /><div><p className="text-sm leading-relaxed text-[#536055]">{orderable ? "Consulta la carta. La entrega se confirma según tu dirección y el horario." : "Ficha publicada; los pedidos dependen del estado operativo del local."}</p><p className="mt-2 text-sm font-bold">{orderable ? "Ver carta" : "Ver ficha"}</p></div></div>
    </button>
  </article>;
}

export function KazokuComingSoon({ announcements, activeRestaurants = [], catalogLoaded = true, onOpen, onOpenRestaurant }: {
  announcements: readonly CustomerAnnouncement[];
  activeRestaurants?: readonly Restaurant[];
  /** Do not infer a coming-soon state from a catalogue request still in flight or failed. */
  catalogLoaded?: boolean;
  onOpen: (announcement: CustomerAnnouncement) => void;
  onOpenRestaurant: (restaurant: Restaurant) => void;
}) {
  const kazokuRestaurants = activeRestaurants.filter(restaurant => normalizeLocality(`${restaurant.name} ${restaurant.slug || ""}`).includes("kazoku"));
  const knownLocalities = new Set([
    ...announcements.map(announcement => normalizeLocality(announcement.municipality.name)),
    ...kazokuRestaurants.map(restaurant => normalizeLocality(restaurant.locality || "")),
  ]);
  const teaserLocalities = catalogLoaded ? KAZOKU_LAUNCH_LOCALITIES.filter(locality => !knownLocalities.has(normalizeLocality(locality))) : [];
  const hasOrderableKazoku = kazokuRestaurants.some(isRestaurantOrderable);
  if (!announcements.length && !kazokuRestaurants.length && !teaserLocalities.length) return null;

  const title = hasOrderableKazoku ? "Kazoku · Xàtiva y Algemesí" : announcements.length ? "Kazoku · carta informativa" : kazokuRestaurants.length ? "Kazoku · ficha publicada" : "Kazoku llega a nuevas localidades";
  const description = hasOrderableKazoku
    ? "Xàtiva conserva una ficha de solo lectura; la carta de Algemesí está activa. La entrega se confirma al comprobar tu dirección."
    : kazokuRestaurants.length
      ? "Algemesí tiene una ficha publicada; los pedidos dependen de su estado operativo. Xàtiva se mantiene como ficha informativa."
      : announcements.length
        ? "Xàtiva es una ficha informativa de solo lectura. El estado de Algemesí se mostrará cuando cargue el catálogo operativo."
        : "Las fichas informativas no admiten pedidos ni pagos; el catálogo operativo determina cuándo se habilita cada carta.";

  return <section aria-labelledby="kazoku-partners-title" className="mb-12">
    <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
      <div><p className="mb-1 text-xs font-bold uppercase tracking-[0.18em] text-[#dc5c35]">Partners PIKI</p><h2 id="kazoku-partners-title" className="font-display text-3xl font-semibold tracking-[-0.04em] text-[#171715] sm:text-4xl">{title}</h2></div>
      <p className="max-w-xl text-sm leading-relaxed text-[#667267]">{description}</p>
    </div>
    <div className="grid gap-4 sm:grid-cols-2">
      {announcements.map(announcement => <article key={announcement.id} className="overflow-hidden rounded-[1.6rem] border border-[#e8dfd2] bg-[#fffdf5] shadow-[0_12px_28px_rgba(35,31,22,.07)]">
        <button type="button" onClick={() => onOpen(announcement)} className="block w-full text-left" aria-label={`Ver carta informativa de ${announcement.name} · ${announcement.municipality.name}`}>
          <div className="min-h-40 bg-[#171715] p-5 text-white sm:p-6">
            <p className="inline-flex items-center gap-1.5 rounded-full bg-[#FFD72E] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.13em] text-[#171715]"><Sparkles className="h-3 w-3" aria-hidden="true" /> Partner PIKI · {announcement.municipality.name}</p>
            <h3 className="mt-4 font-display text-3xl font-semibold tracking-[-0.04em]">{announcement.name}</h3>
            <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-white/85"><MapPin className="h-4 w-4 text-[#FFD72E]" aria-hidden="true" /> {announcement.municipality.name}</p>
          </div>
          <div className="flex items-start gap-3 p-5 sm:p-6"><Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-[#b95231]" aria-hidden="true" /><div><p className="text-sm leading-relaxed text-[#536055]">{announcement.message}</p><p className="mt-2 text-sm font-bold">Consultar carta · sólo lectura</p></div></div>
        </button>
      </article>)}
      {kazokuRestaurants.map(restaurant => <KazokuPublishedRestaurantCard key={restaurant.id} restaurant={restaurant} onOpen={onOpenRestaurant} />)}
      {teaserLocalities.map(locality => <KazokuLaunchTeaser key={locality} locality={locality} />)}
    </div>
  </section>;
}

export function InformationalCatalogueLinks({ announcements, onOpen }: { announcements: readonly CustomerAnnouncement[]; onOpen: (announcement: CustomerAnnouncement) => void }) {
  return <>{announcements.map(announcement => <button
    key={announcement.id}
    type="button"
    onClick={() => onOpen(announcement)}
    className="rounded-2xl border border-[#e9dfd5] bg-[#fff8d9] px-4 py-3 text-left shadow-sm"
    aria-label={`Ver carta informativa de ${announcement.name} · ${announcement.municipality.name}`}
  >
    <span className="block truncate text-[13px] font-extrabold text-[#1d2a22]">{announcement.name}</span>
    <span className="block text-[11px] font-semibold text-[#8a5a35]">{announcement.municipality.name} · Sólo lectura</span>
  </button>)}</>;
}

export function InformationalMenu({ announcement }: { announcement: CustomerAnnouncement }) {
  // Defence in depth: even an outdated API must not display the illegible product 43.
  const menu = announcement.menu.filter(item => item.id !== "kazoku-43");
  const categories = Array.from(new Set(menu.map(item => item.category)));
  return <>
    <p className="mt-4 rounded-xl bg-[#fff8d9] p-3 text-sm font-semibold">Pedidos todavía no habilitados. Carta de sólo lectura, pendiente de validación alimentaria y comercial. No confirma stock ni cobertura.</p>
    {announcement.address && <p className="mt-3 text-sm"><strong>Dirección:</strong> {announcement.address}</p>}
    {announcement.phone && <p className="mt-2 text-sm"><strong>Teléfono del local:</strong> {announcement.phone}</p>}
    <p className="mt-3 text-sm">Precios informativos PIKI. Reparto configurado: {announcement.deliveryFeeCents !== null ? money.format(announcement.deliveryFeeCents / 100) : "información pendiente"}; no implica servicio habilitado.</p>
    {announcement.openingHours && <details className="mt-3 text-sm"><summary className="cursor-pointer font-bold">Horario comunicado · {announcement.openingHours.timeZone}</summary><ul className="mt-2 space-y-1">{Object.entries(announcement.openingHours.regular).map(([day, intervals]) => <li key={day}>{day}: {intervals.length ? intervals.map(interval => `${interval.open}–${interval.close}${interval.endsNextDay ? " (día siguiente)" : ""}`).join(" / ") : "Cerrado"}</li>)}</ul>{announcement.openingHours.overrides.length > 0 && <ul className="mt-2">{announcement.openingHours.overrides.map((override, index) => <li key={`${override.date}-${index}`}>{override.date}{override.endDate ? `–${override.endDate}` : ""}: {override.closed ? "Cerrado" : override.intervals.map(interval => `${interval.open}–${interval.close}${interval.endsNextDay ? " (día siguiente)" : ""}`).join(" / ")}</li>)}</ul>}</details>}
    {(announcement.omittedItemIds.includes("kazoku-43") || announcement.menu.some(item => item.id === "kazoku-43")) && <p className="mt-4 text-sm text-[#8a5a35]">Producto 43 excluido de esta vista: texto ilegible pendiente de aclaración. El borrador original se conserva.</p>}
    <p className="mt-3 text-xs text-[#68746a]">{menu.length} referencias consultables de {announcement.sourceItemCount} en el borrador del local. La información de alérgenos desconocida está pendiente, no significa ausencia de alérgenos.</p>
    {!menu.length && <p className="mt-5 text-sm">Carta pendiente de información consultable.</p>}
    {categories.map(category => <section key={category || "uncategorized"} className="mt-6"><h3 className="font-display text-xl font-semibold">{category || "Sin categoría informada"}</h3><ul className="mt-3 divide-y divide-[#e8dfd2]">{menu.filter(item => item.category === category).map(item => <li key={item.id} className="py-4">
      <div className="flex justify-between gap-4"><h4 className="font-bold">{item.name}</h4><span className="shrink-0 text-sm font-semibold">{item.price !== null ? money.format(item.price) : "Precio pendiente"}</span></div>
      {item.description && <p className="mt-1 text-sm text-[#68746a]">{item.description}</p>}
      {item.informationPending && <p className="mt-2 text-xs font-semibold text-[#8a5a35]">Información alimentaria y alérgenos pendientes de validación; texto según la información del local.</p>}
      <ProductAllergens allergens={item.allergens} />
    </li>)}</ul></section>)}
  </>;
}
export function AnnouncementDetail({ announcement, onClose }: { announcement: CustomerAnnouncement; onClose: () => void }) {
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}><DialogContent className="max-h-[90dvh] overflow-y-auto rounded-[2rem] bg-[#FFFDF5] sm:max-w-3xl">
    <p className="text-xs font-bold uppercase text-[#dc5c35]">Partner PIKI · {announcement.municipality.name}</p>
    <DialogTitle className="font-display text-3xl font-semibold">{announcement.name} · {announcement.municipality.name}</DialogTitle>
    <DialogDescription>Carta informativa del local. Consulta sin carrito ni pedidos.</DialogDescription>
    <InformationalMenu announcement={announcement} />
    <button type="button" onClick={onClose} className="mt-6 w-full rounded-xl bg-[#171715] py-3 text-sm font-bold text-white">Volver al catálogo</button>
  </DialogContent></Dialog>;
}
