import { describe, expect, it } from "vitest";
import { getActivePromotionCampaigns, isPromotionActive, promotionCampaigns, type PromotionCampaign } from "./promotions";

const welcome = promotionCampaigns.find((campaign) => campaign.id === "launch-offers")!;

describe("promoción de bienvenida retirada", () => {
  it("no anuncia elegibilidad, ahorro ni nuevos códigos al retirar BIENVENIDA", () => {
    expect(welcome.code).toBe("BIENVENIDA");
    expect(welcome.active).toBe(false);
    expect(welcome.description).toContain("retirada");
    expect(welcome.description).toContain("cuentas nuevas ni antiguas");
    expect(`${welcome.title} ${welcome.description} ${welcome.finePrint} ${welcome.eyebrow}`).not.toMatch(/se aplica automáticamente|primera compra|gratis|€|31-12-2026|PIKI1/i);
  });
  it.each(["2026-11-22T00:00:00+01:00", "2026-12-22T12:00:00+01:00", "2026-12-31T23:59:59+01:00", "2027-01-01T00:00:00+01:00"])("permanece retirada incluso dentro de la antigua ventana: %s", time => {
    expect(isPromotionActive(welcome, Date.parse(time))).toBe(false);
    expect(getActivePromotionCampaigns(Date.parse(time))).not.toContain(welcome);
  });
  it("mantiene límites inclusivo/exclusivo y rechaza fechas inválidas en campañas sintéticas", () => {
    const campaign: PromotionCampaign = { id: "synthetic-test-only", active: true, eyebrow: "Prueba", title: "Prueba", description: "Prueba", finePrint: "", ctaLabel: "Prueba", startsAt: "2026-11-22T00:00:00+01:00", endsAt: "2027-01-01T00:00:00+01:00" };
    expect(isPromotionActive(campaign, Date.parse("2026-11-21T22:59:59.999Z"))).toBe(false);
    expect(isPromotionActive(campaign, Date.parse("2026-11-21T23:00:00.000Z"))).toBe(true);
    expect(isPromotionActive(campaign, Date.parse("2026-12-31T22:59:59.999Z"))).toBe(true);
    expect(isPromotionActive(campaign, Date.parse("2026-12-31T23:00:00.000Z"))).toBe(false);
    expect(isPromotionActive({ ...campaign, endsAt: "invalid" }, Date.now())).toBe(false);
    expect(isPromotionActive(campaign, NaN)).toBe(false);
  });
  it("mantiene desactivada la campaña de referido no verificada en checkout", () => {
    const referral = promotionCampaigns.find((campaign) => campaign.id === "friends-next-delivery")!;
    expect(referral.active).toBe(false);
    expect(`${referral.description} ${referral.finePrint}`).not.toMatch(/gratis|recompensa|beneficio|€/i);
    expect(getActivePromotionCampaigns(Date.parse("2026-11-23T00:00:00Z"))).not.toContain(referral);
  });
});
