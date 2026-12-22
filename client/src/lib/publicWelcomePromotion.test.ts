import { afterEach, describe, expect, it, vi } from "vitest";
import { activePublicWelcomePromotion, parsePublicWelcomePromotion, welcomePromotionCopy, welcomePromotionConditions, WELCOME_PROMOTION_FALLBACK, WELCOME_PROMOTION_HELP } from "@shared/publicWelcomePromotion";
import { loadPublicWelcomePromotion } from "./publicWelcomePromotion";

const NOW = Date.parse("2026-12-20T12:00:00+01:00");
const fixture = { code: "BIENVENIDA", currency: "EUR", configuredDiscountCents: 500, minimumSubtotalCents: 800,
  startsAt: "2026-11-22T00:00:00+01:00", endsAt: "2027-01-01T00:00:00+01:00", active: true,
  automatic: true, requiresAccount: true, firstEligibleOrderOnly: true, deliveryFeeDiscount: true,
  conditionsPath: "/condiciones-bienvenida", asOf: new Date(NOW).toISOString() };
afterEach(() => vi.unstubAllGlobals());

describe("BIENVENIDA pública, nunca elegibilidad personal", () => {
  it("proyecta sólo el contrato público verificado y no datos ajenos", () => {
    const parsed = parsePublicWelcomePromotion({ ...fixture, customerEmail: "not-for-client@example.invalid", eligibility: true });
    expect(parsed).toEqual(fixture);
    expect(welcomePromotionCopy(parsed, NOW)).toBe(WELCOME_PROMOTION_FALLBACK);
    expect(WELCOME_PROMOTION_HELP).toContain("está retirada");
    expect(WELCOME_PROMOTION_HELP).toContain("no se aplica a cuentas nuevas ni antiguas");
    expect(welcomePromotionConditions(parsed, NOW)).toBe(WELCOME_PROMOTION_HELP);
    expect(welcomePromotionCopy(parsed, NOW)).not.toMatch(/usa el código|envío gratis/i);
  });
  it.each([null, {}, { ...fixture, active: "true" }, { ...fixture, configuredDiscountCents: -1 }, { ...fixture, configuredDiscountCents: 5.5 },
    { ...fixture, minimumSubtotalCents: null }, { ...fixture, deliveryFeeDiscount: "free" }, { ...fixture, conditionsPath: "https://example.invalid" },
    { ...fixture, startsAt: "bad" }, { ...fixture, startsAt: fixture.endsAt }, { ...fixture, asOf: "bad" }])("malformed data fails neutral: %j", value => {
    expect(parsePublicWelcomePromotion(value)).toBeNull();
    expect(welcomePromotionCopy(parsePublicWelcomePromotion(value), NOW)).toBe(WELCOME_PROMOTION_FALLBACK);
    expect(WELCOME_PROMOTION_FALLBACK).not.toMatch(/\d|gratis|€/);
  });
  it.each([{ active: false }, { automatic: false }, { requiresAccount: false }, { firstEligibleOrderOnly: false },
    { startsAt: new Date(NOW + 1000).toISOString() }, { endsAt: new Date(NOW).toISOString() },
    { asOf: new Date(NOW - 300_001).toISOString() }, { asOf: new Date(NOW + 60_001).toISOString() }])("no stale, expired or incompatible campaign claims: %j", patch => {
    const parsed = parsePublicWelcomePromotion({ ...fixture, ...patch });
    expect(activePublicWelcomePromotion(parsed, NOW)).toBeNull();
    expect(welcomePromotionCopy(parsed, NOW)).toBe(WELCOME_PROMOTION_FALLBACK);
  });
  it("conserva importes del contrato público sin anunciarlos como beneficios de una campaña retirada", () => {
    const parsed = parsePublicWelcomePromotion({ ...fixture, configuredDiscountCents: 250, minimumSubtotalCents: 1000, deliveryFeeDiscount: false });
    expect(parsed).toMatchObject({ configuredDiscountCents: 250, minimumSubtotalCents: 1000, deliveryFeeDiscount: false });
    expect(welcomePromotionCopy(parsed, NOW)).toBe(WELCOME_PROMOTION_FALLBACK);
    expect(welcomePromotionConditions(parsed, NOW)).toBe(WELCOME_PROMOTION_HELP);
    expect(activePublicWelcomePromotion(parsed, NaN)).toBeNull();
  });
  it("checks exclusive end even in an open tab, inclusive start and fresh asOf", () => {
    const at = (time: string) => { const now = Date.parse(time); const parsed = parsePublicWelcomePromotion({ ...fixture, asOf: new Date(now).toISOString() });
      expect(welcomePromotionCopy(parsed, now)).toBe(WELCOME_PROMOTION_FALLBACK);
      expect(welcomePromotionConditions(parsed, now)).toBe(WELCOME_PROMOTION_HELP);
      return activePublicWelcomePromotion(parsed, now); };
    expect(at("2026-11-21T22:59:59.999Z")).toBeNull();
    expect(at("2026-11-21T23:00:00.000Z")).toMatchObject({ configuredDiscountCents: 500 });
    expect(at("2026-12-31T22:59:59.999Z")).toMatchObject({ configuredDiscountCents: 500 });
    expect(at("2026-12-31T23:00:00.000Z")).toBeNull();
  });
  it("GET is anonymous, no-store, cancellable and contains no account or basket input", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify(fixture)));
    vi.stubGlobal("fetch", fetcher);
    const controller = new AbortController();
    expect(await loadPublicWelcomePromotion("https://api.example.invalid/", controller.signal)).toEqual(fixture);
    const [url, options] = fetcher.mock.calls[0];
    expect(url).toBe("https://api.example.invalid/api/v1/public/promotions/welcome");
    expect(options).toMatchObject({ credentials: "omit", cache: "no-store", headers: { Accept: "application/json" } });
    expect(options.body).toBeUndefined();
    controller.abort(); expect(options.signal.aborted).toBe(true);
  });
  it("HTTP absence and invalid JSON never manufacture a promotion", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("missing", { status: 404 })));
    expect(await loadPublicWelcomePromotion("", new AbortController().signal)).toBeNull();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("not JSON")));
    await expect(loadPublicWelcomePromotion("", new AbortController().signal)).rejects.toThrow();
  });
});
