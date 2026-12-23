import { z } from "zod";
import type { PartnerOrder } from "./partnerApi";

type KitchenTiming = Pick<PartnerOrder, "status" | "scheduledFor" | "kitchenReleaseAt" | "kitchenReleasedAt" | "type" | "orderType">;
const held = new Set(["scheduled", "reserved", "queued_for_open"]);
const timestamp = z.iso.datetime({ offset: true });
/** An instant must include an offset. Do not parse naive local dates in the
 * device zone or normalize malformed calendar dates into another day. */
export function partnerInstant(value: unknown): Date | null {
  if (typeof value !== "string" || !timestamp.safeParse(value).success) return null;
  const at = new Date(value);
  return Number.isFinite(at.getTime()) ? at : null;
}
export function isScheduledKitchenOrder(order: KitchenTiming) {
  return order.scheduledFor != null || order.kitchenReleaseAt != null || held.has(order.status) || held.has(order.type || "") || held.has(order.orderType || "");
}
/** A local clock passing releaseAt never authorizes sound, acceptance or print.
 * Only the durable API release marker can open a scheduled kitchen order. */
export function kitchenReleased(order: KitchenTiming) {
  if (held.has(order.status)) return false;
  if (!isScheduledKitchenOrder(order)) return true;
  return Boolean(partnerInstant(order.kitchenReleasedAt))
    && (order.scheduledFor == null || Boolean(partnerInstant(order.scheduledFor)))
    && (order.kitchenReleaseAt == null || Boolean(partnerInstant(order.kitchenReleaseAt)));
}
export function partnerCanAlert(order: KitchenTiming) { return order.status === "pending" && kitchenReleased(order); }
export function partnerCanPrint(order: KitchenTiming) { return ["accepted", "preparing", "ready_for_pickup"].includes(order.status) && kitchenReleased(order); }
export function formatPartnerInstant(value: unknown, zone: unknown) {
  const at = partnerInstant(value);
  if (!at) return "Horario pendiente de confirmar";
  if (typeof zone !== "string" || !zone.trim()) return `${at.toISOString()} · zona no publicada`;
  try {
    return `${new Intl.DateTimeFormat("es-ES", { timeZone: zone, dateStyle: "short", timeStyle: "short", hourCycle: "h23" }).format(at)} · ${zone}`;
  } catch { return `${at.toISOString()} · zona no válida`; }
}

/** One controller per verified identity + tenant + location. Pending held orders
 * never enter the ledger, so their later durable release is not lost. */
export function createPartnerAlertController(effects: { start: (order: PartnerOrder) => void; stop: (order: PartnerOrder) => void }) {
  const silenced = new Set<string>();
  let active: PartnerOrder | null = null;
  return {
    sync(orders: readonly PartnerOrder[], enabled: boolean) {
      const next = enabled ? orders.find(order => partnerCanAlert(order) && !silenced.has(order._id)) || null : null;
      if (active?._id !== next?._id) {
        if (active) effects.stop(active);
        active = next;
        if (active) effects.start(active);
      }
      return active;
    },
    silence(orderId: string) {
      silenced.add(orderId);
      if (active?._id === orderId) { effects.stop(active); active = null; }
    },
    stop() { if (active) effects.stop(active); active = null; },
  };
}
