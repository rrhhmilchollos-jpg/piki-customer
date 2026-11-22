export type PromotionCampaign = {
  id: string;
  active: boolean;
  eyebrow: string;
  title: string;
  description: string;
  finePrint: string;
  ctaLabel: string;
  code?: string;
  startsAt?: string;
  endsAt?: string;
};

/**
 * Catálogo editorial de campañas de adquisición.
 * La recompensa se valida en el servidor; el cliente nunca decide la elegibilidad
 * ni calcula por sí mismo el descuento que se aplica al checkout.
 */
export const promotionCampaigns: PromotionCampaign[] = [
  {
    id: "launch-offers",
    active: true,
    eyebrow: "PIKI · Bienvenida a PIKI · hasta el 31-12-2026",
    title: "5 € de descuento en tu primer pedido",
    description: "BIENVENIDA ofrece envío gratis desde 12 € y 5 € de descuento en pedidos desde 15 € a cuentas nuevas elegibles. El pedido mínimo actual es 15 € y el servidor aplica la promoción automáticamente.",
    finePrint: "Un único uso para cuentas creadas entre el 22-11-2026 y el 31-12-2026, sin pedidos previos. El servidor verifica la elegibilidad y aplica la oferta automáticamente.",
    ctaLabel: "Crear cuenta y pedir",
    code: "BIENVENIDA",
    startsAt: "2026-11-22T00:00:00+01:00",
    endsAt: "2027-01-01T00:00:00+01:00",
  },
  {
    id: "friends-next-delivery",
    active: true,
    eyebrow: "Comparte PIKI",
    title: "Invita a tu gente y preparad el próximo pedido",
    description: "Comparte tu código PIKI con familiares y amigos. Cuando una persona nueva se registre y complete su primer pedido, tendrás envío gratis en tu próximo pedido.",
    finePrint: "Una recompensa por cada referido válido. El beneficio se activa una sola vez y se consume automáticamente en el siguiente checkout.",
    ctaLabel: "Registrarme en PIKI",
  },
];

const now = Date.now();
export const activePromotionCampaigns = promotionCampaigns.filter((campaign) => campaign.active && (!campaign.startsAt || now >= Date.parse(campaign.startsAt)) && (!campaign.endsAt || now < Date.parse(campaign.endsAt)));
