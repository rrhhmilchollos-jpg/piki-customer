import type { Restaurant } from "../../../server/catalog";
import { normalizeCatalogueText } from "../../../shared/catalogGeography";
import { isCustomerVisibleRestaurant } from "./customerCatalogPolicy";
import type { Municipality } from "./municipalities";
export type CustomerAnnouncement = { slug: string; name: string; municipality: Municipality; message: string };
// Owner-confirmed partners, separate from API restaurants, menus and coverage.
// These informational records never supply a restaurant ID or checkout target.
export const kazokuAnnouncements: readonly CustomerAnnouncement[] = [
  { slug: "kazoku-xativa", name: "Kazoku", municipality: { code: "46145", name: "Xàtiva", province: "Valencia" }, message: "Pedidos todavía no habilitados. Carta pendiente de publicación." },
  { slug: "kazoku-algemesi", name: "Kazoku", municipality: { code: "46029", name: "Algemesí", province: "Valencia" }, message: "Pedidos todavía no habilitados. Carta pendiente de publicación." },
];
export function visibleAnnouncements(published: readonly Restaurant[], locality: Municipality | null, query = "", category?: string): CustomerAnnouncement[] {
  return kazokuAnnouncements.filter(a => !published.some(r => isCustomerVisibleRestaurant(r) && (r.slug === a.slug || (normalizeCatalogueText(r.name).includes("kazoku") && normalizeCatalogueText(r.locality) === normalizeCatalogueText(a.municipality.name)))) &&
    (!locality || (locality.code ? locality.code === a.municipality.code : normalizeCatalogueText(locality.name) === normalizeCatalogueText(a.municipality.name))) &&
    (!query || normalizeCatalogueText(`${a.name} ${a.municipality.name}`).includes(normalizeCatalogueText(query))) && (!category || category === "Todos"));
}
