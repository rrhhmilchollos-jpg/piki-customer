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
    description: "Anima a tus familiares y amigos a registrarse en PIKI y a descubrir los comercios locales que te acercamos.",
    finePrint: "Las recompensas y condiciones se activarán y mostrarán aquí cuando la campaña esté habilitada.",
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
