import { describe, expect, it } from "vitest";
import { getActivePromotionCampaigns, isPromotionActive, promotionCampaigns } from "./promotions";

const welcome = promotionCampaigns.find((campaign) => campaign.id === "launch-offers")!;

describe("promoción de bienvenida", () => {
  it("publica solo el código y condiciones conocidas, con beneficio desde el mínimo de 15 €", () => {
    expect(welcome.code).toBe("BIENVENIDA");
    const text = `${welcome.title} ${welcome.description} ${welcome.finePrint} ${welcome.eyebrow}`;
    expect(text).toContain("Tu primera cena con 5 € de regalo");
    expect(text).toContain("5 € de regalo y envío gratis en pedidos desde 15 €");
    expect(text).toContain("Pedido mínimo vigente: 15 €");
    expect(text).toContain("se aplica solo al pagar");
    expect(text).toContain("sin pedidos previos");
    expect(text).toContain("31-12-2026");
    expect(text).not.toMatch(/12 €|PIKI1/);
  });
  it("usa límites inclusivo/exclusivo de Madrid y no congela la fecha al importar", () => {
    expect(isPromotionActive(welcome, Date.parse("2026-11-21T22:59:59.999Z"))).toBe(false);
    expect(isPromotionActive(welcome, Date.parse("2026-11-21T23:00:00.000Z"))).toBe(true);
    expect(isPromotionActive(welcome, Date.parse("2026-12-31T22:59:59.999Z"))).toBe(true);
    expect(isPromotionActive(welcome, Date.parse("2026-12-31T23:00:00.000Z"))).toBe(false);
    expect(getActivePromotionCampaigns(Date.parse("2027-01-01T00:00:00Z"))).not.toContain(welcome);
    expect(isPromotionActive({ ...welcome, endsAt: "invalid" }, Date.now())).toBe(false);
  });
  it("mantiene desactivada y sin promesa económica la campaña de referido no verificada en checkout", () => {
    const referral = promotionCampaigns.find((campaign) => campaign.id === "friends-next-delivery")!;
    expect(referral.active).toBe(false);
    expect(`${referral.description} ${referral.finePrint}`).not.toMatch(/gratis|recompensa|beneficio|€/i);
    expect(getActivePromotionCampaigns(Date.parse("2026-11-23T00:00:00Z"))).not.toContain(referral);
  });
});
