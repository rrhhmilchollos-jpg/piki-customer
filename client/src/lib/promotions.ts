export type PromotionCampaign = {
  id: string;
  active: boolean;
  eyebrow: string;
  title: string;
  description: string;
  finePrint: string;
  ctaLabel: string;
  startsAt?: string;
  endsAt?: string;
};

/**
 * Catálogo editorial de campañas de adquisición.
 *
 * `active` permite preparar campañas sin publicarlas. La aplicación muestra la
 * campaña, pero la recompensa económica debe validarse en backend antes de
 * anunciarla como canjeable o descontarla del checkout.
 */
export const promotionCampaigns: PromotionCampaign[] = [
  {
    id: "friends-next-delivery",
    active: true,
    eyebrow: "Comparte PIKI",
    title: "Invita a tu gente y preparad el próximo pedido",
    description: "Comparte tu código PIKI con familiares y amigos. Cuando una persona nueva se registre y complete su primer pedido, tendrás envío gratis en tu próximo pedido.",
    finePrint: "Una recompensa por cada referido válido. El beneficio se activa una sola vez y se consume automáticamente en el siguiente checkout.",
    ctaLabel: "Registrarme en PIKI",
  },
  {
    id: "launch-offers",
    active: true,
    eyebrow: "Oferta de lanzamiento · 28 oct–4 nov",
    title: "Envío gratis durante una semana",
    description: "Del 28 de octubre al 4 de noviembre, disfruta de envío gratis en los partners participantes de tu zona.",
    finePrint: "Después del 4 de noviembre se aplicará automáticamente la tarifa habitual de 2,99 €. Alibaba Kebab Xàtiva y Mr Rooster Kebab Xàtiva mantienen sus condiciones B2B Gold.",
    ctaLabel: "Ver comercios",
    startsAt: "2026-10-28T00:00:00+02:00",
    endsAt: "2026-11-04T00:00:00+01:00",
  },
];

const now = Date.now();
export const activePromotionCampaigns = promotionCampaigns.filter((campaign) => campaign.active && (!campaign.startsAt || now >= Date.parse(campaign.startsAt)) && (!campaign.endsAt || now < Date.parse(campaign.endsAt)));
