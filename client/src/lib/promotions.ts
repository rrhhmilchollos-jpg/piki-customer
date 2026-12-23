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
    // Retired by the backend: an old editorial date must not advertise eligibility.
    active: false,
    eyebrow: "PIKI · Promoción retirada",
    title: "BIENVENIDA ya no está disponible",
    description: "La promoción BIENVENIDA está retirada y no se aplica a cuentas nuevas ni antiguas.",
    finePrint: "Solo los descuentos confirmados por PIKI en la cotización del pedido pueden aplicarse.",
    ctaLabel: "Explorar restaurantes",
    code: "BIENVENIDA",
    startsAt: "2026-11-22T00:00:00+01:00",
    endsAt: "2027-01-01T00:00:00+01:00",
  },
  {
    id: "friends-next-delivery",
    // Only the API grants the reward after a qualifying delivered and paid order.
    active: true,
    eyebrow: "PIKI · Programa de referidos",
    title: "Invita y gana 20 €",
    description: "Cuando tu invitado complete su primer pedido entregado y pagado, puedes recibir cuatro bonos individuales de 5 € para tus siguientes compras.",
    finePrint: "El pedido de tu invitado y cada compra con bono requieren al menos 15 € en productos. La recompensa se valida con las condiciones y salvaguardas antifraude de PIKI; el descuento solo se confirma en la cotización.",
    ctaLabel: "Compartir mi invitación",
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
