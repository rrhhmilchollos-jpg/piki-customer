import { describe, expect, it } from "vitest";
import { getActivePromotionCampaigns, isPromotionActive, promotionCampaigns } from "./promotions";

const welcome = promotionCampaigns.find((campaign) => campaign.id === "launch-offers")!;

describe("promoción de bienvenida", () => {
  it("mantiene fallback sin cifras, automático y condicionado a elegibilidad personal", () => {
    expect(welcome.code).toBe("BIENVENIDA");
    const text = `${welcome.title} ${welcome.description} ${welcome.finePrint} ${welcome.eyebrow}`;
    expect(text).toContain("se aplica automáticamente");
    expect(text).toContain("si tu cuenta y cesta cumplen las condiciones");
    expect(text).toContain("Comprueba el descuento en el resumen");
    expect(text).toContain("no garantiza tu elegibilidad personal");
    expect(text).toContain("sin pedidos previos");
    expect(text).toContain("31-12-2026");
    expect(text).not.toMatch(/€|gratis|PIKI1/i);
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
