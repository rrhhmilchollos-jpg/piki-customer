export type PromotionCampaign = {
  id: string;
  active: boolean;
  eyebrow: string;
  title: string;
  description: string;
  finePrint: string;
  ctaLabel: string;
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
    active: false,
    eyebrow: "Ofertas de lanzamiento",
    title: "Nuevos comercios, nuevas sorpresas",
    description: "Activa esta campaña cuando quieras destacar descuentos, envíos promocionales o ventajas para clientes registrados.",
    finePrint: "Campaña preparada para activarse desde este catálogo.",
    ctaLabel: "Ver comercios",
  },
];

export const activePromotionCampaigns = promotionCampaigns.filter((campaign) => campaign.active);
