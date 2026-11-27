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
 * Catálogo editorial: la elegibilidad y los importes los confirma la API en la
 * cotización, nunca el cliente. El final es exclusivo en hora de Madrid.
 */
export const promotionCampaigns: PromotionCampaign[] = [
  {
    id: "launch-offers",
    active: true,
    eyebrow: "PIKI · Bienvenida · hasta el 31-12-2026",
    title: "5 € de descuento en tu primer pedido",
    description: "En tu primer pedido elegible: envío gratis y 5 € de descuento a partir de 15 € de pedido. Se aplica automáticamente si la cuenta es elegible.",
    finePrint: "Pedido mínimo vigente: 15 €. Un único uso para cuentas creadas entre el 22-11-2026 y el 31-12-2026, sin pedidos previos. El descuento se aplica solo en tu carrito al superar los 15 €.",
    ctaLabel: "Crear cuenta y pedir",
    code: "BIENVENIDA",
    startsAt: "2026-11-22T00:00:00+01:00",
    endsAt: "2027-01-01T00:00:00+01:00",
  },
  {
    id: "friends-next-delivery",
    // The canonical referral reward is not verified for the current checkout.
    active: false,
    eyebrow: "Comparte PIKI",
    title: "Invita a tu gente y preparad el próximo pedido",
    description: "Comparte PIKI con familiares y amigos.",
    finePrint: "",
    ctaLabel: "Registrarme en PIKI",
  },
];

export function isPromotionActive(campaign: PromotionCampaign, now = Date.now()): boolean {
  if (!campaign.active || !Number.isFinite(now)) return false;
  const start = campaign.startsAt ? Date.parse(campaign.startsAt) : -Infinity;
  const end = campaign.endsAt ? Date.parse(campaign.endsAt) : Infinity;
  return !Number.isNaN(start) && !Number.isNaN(end) && start < end && now >= start && now < end;
}

export function getActivePromotionCampaigns(now = Date.now()): PromotionCampaign[] {
  return promotionCampaigns.filter((campaign) => isPromotionActive(campaign, now));
}
