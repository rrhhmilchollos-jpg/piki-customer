import { z } from "zod";
import type { Restaurant } from "../../../server/catalog";
import { normalizeCatalogueText } from "../../../shared/catalogGeography";
import { isCustomerVisibleRestaurant } from "./customerCatalogPolicy";
import type { Municipality } from "./municipalities";

const interval = z.object({ open: z.string(), close: z.string(), endsNextDay: z.boolean().optional() });
const partnerInformationSchema = z.object({
  id: z.enum(["6af3dac6508226eb18543af6", "6af5b418579fe6af2a8bb834"]), slug: z.string().min(1), name: z.string().min(1),
  locality: z.string().min(1), province: z.string().nullable(), postalCode: z.string().nullable(), address: z.string().nullable(), phone: z.string().nullable(),
  cuisine: z.string().nullable(), category: z.string().nullable(), listingType: z.literal("official_partner"),
  informational: z.literal(true), canOrder: z.literal(false), orderable: z.literal(false), menuStatus: z.literal("pending_validation"), message: z.string(),
  deliveryFeeCents: z.number().int().nonnegative().nullable(),
  openingHours: z.object({ timeZone: z.string(), regular: z.record(z.string(), z.array(interval)), overrides: z.array(z.object({ date: z.string(), endDate: z.string().optional(), closed: z.boolean(), intervals: z.array(interval) })) }).nullable(),
  menuRevision: z.number().int().nonnegative().nullable(), sourceItemCount: z.number().int().nonnegative(), omittedItemIds: z.array(z.string()),
  menu: z.array(z.object({ id: z.string(), name: z.string(), description: z.string().nullable(), category: z.string().nullable(), price: z.number().nonnegative().nullable(), allergens: z.array(z.string()).nullable(), informationPending: z.boolean(), available: z.literal(false), orderable: z.literal(false) })),
});
export type CustomerAnnouncement = z.infer<typeof partnerInformationSchema> & { municipality: Municipality };

export function parsePartnerInformation(payload: unknown): CustomerAnnouncement[] {
  const parsed = z.object({ partners: z.array(partnerInformationSchema).max(2) }).parse(payload);
  if (new Set(parsed.partners.map(row => row.id)).size !== parsed.partners.length) throw new Error("Duplicate informational partner");
  if (new Set(parsed.partners.map(row => row.slug)).size !== parsed.partners.length) throw new Error("Duplicate informational partner slug");
  return parsed.partners.map(row => ({ ...row, municipality: { name: row.locality, ...(row.province ? { province: row.province } : {}) } }));
}
export async function loadPartnerInformation(apiUrl: string, signal?: AbortSignal): Promise<CustomerAnnouncement[]> {
  const response = await fetch(`${apiUrl}/api/v1/catalog/partner-information`, { signal, headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error("Partner information unavailable");
  return parsePartnerInformation(await response.json());
}
// Informational menus are never merged into published Restaurant[] or the basket.
export function visibleAnnouncements(published: readonly Restaurant[], locality: Municipality | null, query = "", category?: string, information: readonly CustomerAnnouncement[] = []): CustomerAnnouncement[] {
  return information.filter(a => !published.some(r => isCustomerVisibleRestaurant(r) && (r.id === a.id || r.slug === a.slug || (normalizeCatalogueText(r.name).includes("kazoku") && normalizeCatalogueText(r.locality) === normalizeCatalogueText(a.municipality.name)))) &&
    (!locality || normalizeCatalogueText(locality.name) === normalizeCatalogueText(a.municipality.name)) &&
    (!query || normalizeCatalogueText(`${a.name} ${a.municipality.name} ${a.cuisine || ""} ${a.category || ""}`).includes(normalizeCatalogueText(query))) &&
    (!category || category === "Todos" || normalizeCatalogueText(category) === normalizeCatalogueText(a.category || undefined) || normalizeCatalogueText(category) === normalizeCatalogueText(a.cuisine || undefined)));
}

// Browse labels only: informational partners never become Restaurant/cart inputs.
export function partnerCatalogueLocalities(publishedLabels: readonly string[], information: readonly CustomerAnnouncement[]): string[] {
  const localities = new Map(publishedLabels.map(label => [normalizeCatalogueText(label), label]));
  for (const announcement of information) {
    const label = announcement.municipality.name.trim();
    if (label && !localities.has(normalizeCatalogueText(label))) localities.set(normalizeCatalogueText(label), label);
  }
  return Array.from(localities.values()).sort((a, b) => a.localeCompare(b, "es-ES"));
}
