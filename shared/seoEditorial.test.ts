import { afterEach, describe, expect, it } from "vitest";
import { getCitySeoMetadata, getRestaurantSeoTitle, getWelcomeSeoEditorial, WELCOME_SEO_VERIFIED } from "./seoEditorial";
import { promotionCampaigns } from "../client/src/lib/promotions";

const campaign = promotionCampaigns.find(item => item.code === "BIENVENIDA")!;
const original = { ...campaign };
const now = Date.parse("2026-11-29T12:00:00+01:00");
afterEach(() => { Object.assign(campaign, original); });

describe("SEO welcome editorial verification and shared dates", () => {
  it("cannot promise BIENVENIDA by default even during the active campaign", () => {
    expect(WELCOME_SEO_VERIFIED).toBe(false);
    expect(getWelcomeSeoEditorial(now)).toBeNull();
    expect(getCitySeoMetadata("Xàtiva", true, now)).toMatchObject({ title: "Comida a domicilio en Xàtiva | PIKI Delivery", welcome: null });
  });

  it("uses the original campaign window exclusively after explicit verification", () => {
    const start = Date.parse(campaign.startsAt!);
    const end = Date.parse(campaign.endsAt!);
    expect(getWelcomeSeoEditorial(start - 1, true)).toBeNull();
    expect(getWelcomeSeoEditorial(start, true)?.endsAt).toBe(end);
    expect(getWelcomeSeoEditorial(end - 1, true)).not.toBeNull();
    expect(getWelcomeSeoEditorial(end, true)).toBeNull();
    expect(getCitySeoMetadata("Xàtiva", false, now, true).welcome).toBeNull();
  });

  it("falls back for editorial disablement, missing dates, invalid dates or reversed windows", () => {
    for (const patch of [{ active: false }, { startsAt: undefined }, { endsAt: undefined }, { startsAt: "invalid" }, { endsAt: "invalid" }, { startsAt: original.endsAt, endsAt: original.startsAt }]) {
      Object.assign(campaign, original, patch);
      expect(getWelcomeSeoEditorial(now, true)).toBeNull();
      expect(getCitySeoMetadata("Canals", true, now, true).title).toBe("Comida a domicilio en Canals | PIKI Delivery");
    }
    Object.assign(campaign, original);
    expect(getWelcomeSeoEditorial(Number.NaN, true)).toBeNull();
  });

  it("automatically follows future editorial date changes without copying them into SEO", () => {
    campaign.startsAt = "2028-02-01T00:00:00+01:00";
    campaign.endsAt = "2028-03-01T00:00:00+01:00";
    const future = getWelcomeSeoEditorial(Date.parse("2028-02-02T00:00:00+01:00"), true)!;
    expect(future.endsAt).toBe(Date.parse(campaign.endsAt));
    expect(future.conditions).toContain("01/02/2028");
    expect(future.conditions).toContain("29/02/2028");
    expect(getWelcomeSeoEditorial(now, true)).toBeNull();
  });

  it("uses the exact restaurant title without invented details or truncation", () => {
    expect(getRestaurantSeoTitle("Kazoku Xàtiva", "Xàtiva")).toBe("Kazoku Xàtiva a domicilio en Xàtiva | Pide online en PIKI");
  });
});
