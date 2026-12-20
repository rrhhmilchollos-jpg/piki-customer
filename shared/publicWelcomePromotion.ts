/** Public editorial information only. Personal eligibility and discounts belong to the checkout quote. */
export type PublicWelcomePromotion = {
  code: "BIENVENIDA";
  currency: "EUR";
  configuredDiscountCents: number;
  minimumSubtotalCents: number;
  startsAt: string;
  endsAt: string;
  active: boolean;
  automatic: boolean;
  requiresAccount: boolean;
  firstEligibleOrderOnly: boolean;
  deliveryFeeDiscount: boolean;
  conditionsPath: "/condiciones-bienvenida";
  asOf: string;
};

export const WELCOME_PROMOTION_FALLBACK = "BIENVENIDA: consulta las condiciones de tu primer pedido elegible";
export const WELCOME_PROMOTION_HELP = "Se aplica automáticamente si tu cuenta y cesta cumplen los requisitos. Comprueba el descuento en el resumen antes de confirmar; no es una garantía personal.";
export const WELCOME_PROMOTION_FAQ = "No necesitas escribir el código: BIENVENIDA se aplica automáticamente al primer pedido elegible de una cuenta registrada que cumpla las fechas, el mínimo y las condiciones vigentes. No está disponible como invitado. Consulta las condiciones y comprueba el descuento en el resumen antes de confirmar; la información de la campaña no confirma tu elegibilidad personal.";

export function parsePublicWelcomePromotion(value: unknown): PublicWelcomePromotion | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  if (v.code !== "BIENVENIDA" || v.currency !== "EUR" || v.conditionsPath !== "/condiciones-bienvenida"
    || !Number.isSafeInteger(v.configuredDiscountCents) || Number(v.configuredDiscountCents) <= 0
    || !Number.isSafeInteger(v.minimumSubtotalCents) || Number(v.minimumSubtotalCents) <= 0
    || ["active", "automatic", "requiresAccount", "firstEligibleOrderOnly", "deliveryFeeDiscount"].some(key => typeof v[key] !== "boolean")
    || ["startsAt", "endsAt", "asOf"].some(key => typeof v[key] !== "string" || !Number.isFinite(Date.parse(v[key] as string)))) return null;
  if (Date.parse(v.startsAt as string) >= Date.parse(v.endsAt as string)) return null;
  // Project only the public contract; never forward arbitrary response fields.
  return { code: v.code, currency: v.currency, configuredDiscountCents: Number(v.configuredDiscountCents), minimumSubtotalCents: Number(v.minimumSubtotalCents),
    startsAt: v.startsAt as string, endsAt: v.endsAt as string, active: v.active as boolean, automatic: v.automatic as boolean,
    requiresAccount: v.requiresAccount as boolean, firstEligibleOrderOnly: v.firstEligibleOrderOnly as boolean, deliveryFeeDiscount: v.deliveryFeeDiscount as boolean,
    conditionsPath: v.conditionsPath, asOf: v.asOf as string };
}

export function activePublicWelcomePromotion(promotion: PublicWelcomePromotion | null | undefined, now = Date.now()): PublicWelcomePromotion | null {
  if (!promotion || !Number.isFinite(now) || !promotion.active || !promotion.automatic || !promotion.requiresAccount || !promotion.firstEligibleOrderOnly) return null;
  const asOf = Date.parse(promotion.asOf);
  // Fail neutral on stale/future snapshots, including a tab kept open after expiry.
  if (now - asOf > 5 * 60_000 || asOf - now > 60_000 || now < Date.parse(promotion.startsAt) || now >= Date.parse(promotion.endsAt)) return null;
  return promotion;
}

export function welcomePromotionCopy(promotion?: PublicWelcomePromotion | null, now = Date.now()): string {
  const active = activePublicWelcomePromotion(promotion, now);
  if (!active) return WELCOME_PROMOTION_FALLBACK;
  const amount = (cents: number) => new Intl.NumberFormat("es-ES", { style: "currency", currency: active.currency, maximumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100).replace(/\u00a0/g, " ");
  return `BIENVENIDA: ${amount(active.configuredDiscountCents)} de descuento${active.deliveryFeeDiscount ? " + descuento de los gastos de envío" : ""} desde ${amount(active.minimumSubtotalCents)} en tu primer pedido elegible`;
}

export function welcomePromotionConditions(promotion?: PublicWelcomePromotion | null, now = Date.now()): string {
  const active = activePublicWelcomePromotion(promotion, now);
  if (!active) return WELCOME_PROMOTION_HELP;
  const date = new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  return `${WELCOME_PROMOTION_HELP} Solo para cuentas registradas creadas desde ${date.format(new Date(active.startsAt))} hasta ${date.format(new Date(active.endsAt))}, fin exclusivo (Europe/Madrid). Un único uso por cuenta, sin pedidos previos válidos; no disponible como invitado.`;
}
