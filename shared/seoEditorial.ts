import { isPromotionActive, promotionCampaigns } from "../client/src/lib/promotions.js";

/** FAIL CLOSED. Read-only audit (2026-11-29): customerCompat overwrites the
 * welcome discount with applyFreeDeliveryOffer.promoDiscountCents = 0, and
 * resolveLaunchPromo excludes delivery tariffs <= 0. The 5 € benefit is not
 * verified end to end. Change only after independent quote/checkout QA confirms
 * the actual benefit; this editorial flag never changes backend eligibility.
 */
export const WELCOME_SEO_VERIFIED = false;

/** Editorial only: never computes eligibility, a quote, or a discount. */
export function getWelcomeSeoEditorial(now = Date.now(), verified = WELCOME_SEO_VERIFIED) {
  if (!verified) return null;
  const campaign = promotionCampaigns.find(item => item.code === "BIENVENIDA");
  if (!campaign || !campaign.startsAt || !campaign.endsAt || !isPromotionActive(campaign, now)) return null;
  const date = (value: string) => new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(value));
  const end = Date.parse(campaign.endsAt);
  return {
    code: campaign.code!,
    endsAt: end,
    conditions: `BIENVENIDA: 5 € de descuento y envío gratis en el primer pedido con un subtotal mínimo de 8 €. Solo para cuentas creadas del ${date(campaign.startsAt)} al ${date(new Date(end - 1).toISOString())}, sin pedidos previos válidos y un único uso por cuenta; no disponible como invitado. Requiere un pedido con reparto cuya tarifa antes de esta promoción sea mayor que 0 €; no aplica a recogida ni a pedidos sin gastos de reparto. Si cumples las condiciones, la API lo aplica automáticamente, sin necesidad de introducir el código. El beneficio no está confirmado hasta que aparezca en la cotización y el desglose antes de pagar. Vigente hasta el ${date(new Date(end - 1).toISOString())}.`,
  };
}

export function getCitySeoMetadata(city: string, offerPossible = true, now = Date.now(), verified = WELCOME_SEO_VERIFIED) {
  const welcome = offerPossible ? getWelcomeSeoEditorial(now, verified) : null;
  return welcome ? {
    title: `Comida a domicilio en ${city} | 5 € de regalo y Envío Gratis - PIKI Delivery`,
    description: `Pide comida a domicilio en ${city} de tus restaurantes favoritos: sushi, burgers, pizzas y más. Entrega rápida local y 5 € de descuento en tu primer pedido con el código BIENVENIDA.`,
    welcome,
  } : {
    title: `Comida a domicilio en ${city} | PIKI Delivery local`,
    description: `Pide a domicilio con PIKI en las zonas operativas de ${city}: comercios locales, riders PIKI y seguimiento del pedido. Envío gratis en pedidos superiores a 20 €; tasa de servicio siempre visible antes de pagar. Comprueba tu dirección.`,
    welcome: null,
  };
}

export function getRestaurantSeoTitle(restaurant: string, city: string, hasMenu = true): string {
  const sameCity = restaurant.toLocaleLowerCase("es-ES").endsWith(city.toLocaleLowerCase("es-ES"));
  const base = sameCity ? restaurant : `${restaurant} en ${city}`;
  return hasMenu ? `${base}: carta y precios | PIKI Delivery` : `${base} a domicilio | PIKI Delivery`;
}
