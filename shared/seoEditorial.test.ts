import { afterEach, describe, expect, it } from "vitest";
import { getCitySeoMetadata, getRestaurantSeoTitle, getWelcomeSeoEditorial, WELCOME_SEO_VERIFIED } from "./seoEditorial";
import { promotionCampaigns } from "../client/src/lib/promotions";

const campaign = promotionCampaigns.find(item => item.code === "BIENVENIDA")!;
const original = { ...campaign };
const now = Date.parse("2026-11-29T12:00:00+01:00");
afterEach(() => { Object.assign(campaign, original); });

describe("SEO editorial · BIENVENIDA retirada", () => {
  it("no promete BIENVENIDA por defecto, tampoco en la antigua ventana", () => {
    expect(WELCOME_SEO_VERIFIED).toBe(false);
    expect(campaign.active).toBe(false);
    expect(getWelcomeSeoEditorial(now)).toBeNull();
    expect(getCitySeoMetadata("Xàtiva", true, now)).toMatchObject({ title: "Comida a domicilio en Xàtiva | PIKI Delivery local", welcome: null });
  });
  it("verificación editorial no reactiva la campaña en ninguno de sus límites históricos", () => {
    const start = Date.parse(campaign.startsAt!); const end = Date.parse(campaign.endsAt!);
    for (const time of [start - 1, start, now, end - 1, end, end + 1]) {
      expect(getWelcomeSeoEditorial(time, true)).toBeNull();
      expect(getCitySeoMetadata("Xàtiva", true, time, true).welcome).toBeNull();
    }
    expect(getCitySeoMetadata("Xàtiva", false, now, true).welcome).toBeNull();
  });
  it("mantiene fallback ante fechas ausentes, inválidas o invertidas", () => {
    for (const patch of [{ active: false }, { startsAt: undefined }, { endsAt: undefined }, { startsAt: "invalid" }, { endsAt: "invalid" }, { startsAt: original.endsAt, endsAt: original.startsAt }]) {
      Object.assign(campaign, original, patch);
      expect(getWelcomeSeoEditorial(now, true)).toBeNull();
      expect(getCitySeoMetadata("Canals", true, now, true).title).toBe("Comida a domicilio en Canals | PIKI Delivery local");
    }
    expect(getWelcomeSeoEditorial(Number.NaN, true)).toBeNull();
  });
  it("cambiar las fechas futuras no reinventa una promoción retirada", () => {
    campaign.startsAt = "2028-02-01T00:00:00+01:00"; campaign.endsAt = "2028-03-01T00:00:00+01:00";
    const future = Date.parse("2028-02-02T00:00:00+01:00");
    expect(campaign.active).toBe(false);
    expect(getWelcomeSeoEditorial(future, true)).toBeNull();
    expect(getCitySeoMetadata("Canals", true, future, true)).toMatchObject({ welcome: null, title: "Comida a domicilio en Canals | PIKI Delivery local" });
    expect(getWelcomeSeoEditorial(now, true)).toBeNull();
  });
  it("usa nombre y ciudad exactos sin detalles ni invitación a comprar en un comercio cerrado", () => {
    expect(getRestaurantSeoTitle("Kazoku Xàtiva", "Xàtiva")).toBe("Kazoku Xàtiva: carta y precios | PIKI Delivery");
    expect(getRestaurantSeoTitle("Kazoku Algemesí", "Algemesí")).toBe("Kazoku Algemesí: carta y precios | PIKI Delivery");
    expect(getRestaurantSeoTitle("Burger Canals", "Canals")).toBe("Burger Canals: carta y precios | PIKI Delivery");
    expect(getRestaurantSeoTitle("Kazoku", "Xàtiva", false)).toBe("Kazoku en Xàtiva a domicilio | PIKI Delivery");
  });
});
