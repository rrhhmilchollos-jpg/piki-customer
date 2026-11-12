import type { Restaurant } from "../../../server/catalog";
import { normalizeCatalogueText } from "../../../shared/catalogGeography";
import type { Municipality } from "./municipalities";
export type CustomerAnnouncement = { slug: string; name: string; municipality: Municipality; message: string };
// Existing public announcements, not restaurants, partners, menus or coverage.
export const kazokuAnnouncements: readonly CustomerAnnouncement[] = [
  { slug: "kazoku-xativa", name: "Kazoku", municipality: { code: "46145", name: "Xàtiva", province: "Valencia" }, message: "Ficha informativa. Aún no se muestran productos ni se admiten pedidos o pagos." },
  { slug: "kazoku-algemesi", name: "Kazoku", municipality: { code: "46029", name: "Algemesí", province: "Valencia" }, message: "Ficha informativa. Aún no se muestran productos ni se admiten pedidos o pagos." },
];
export function visibleAnnouncements(published: readonly Restaurant[], locality: Municipality | null, query = "", category?: string): CustomerAnnouncement[] {
  return kazokuAnnouncements.filter(a => !published.some(r => r.slug === a.slug || (normalizeCatalogueText(r.name).includes("kazoku") && normalizeCatalogueText(r.locality) === normalizeCatalogueText(a.municipality.name))) &&
    (!locality || (locality.code ? locality.code === a.municipality.code : normalizeCatalogueText(locality.name) === normalizeCatalogueText(a.municipality.name))) &&
    (!query || normalizeCatalogueText(`${a.name} ${a.municipality.name}`).includes(normalizeCatalogueText(query))) && (!category || category === "Todos"));
}
