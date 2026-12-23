import { describe, expect, it } from "vitest";
import { buildReferralUrl, buildWhatsAppReferralUrl, getShareableAppOrigin } from "./publicOrigin";

describe("public referral links", () => {
  it("replaces native/local origins with the canonical public domain", () => {
    expect(getShareableAppOrigin("https://localhost")).toBe("https://pikidelivery.com");
    expect(getShareableAppOrigin("http://127.0.0.1:5173")).toBe("https://pikidelivery.com");
    expect(getShareableAppOrigin("https://[::1]:5173")).toBe("https://pikidelivery.com");
  });

  it("preserves a valid public origin", () => {
    expect(getShareableAppOrigin("https://app.pikidelivery.com")).toBe("https://app.pikidelivery.com");
  });

  it("builds a safe referral URL and WhatsApp intent for mobile sharing", () => {
    const referralUrl = buildReferralUrl("PIKI-ABC123", "https://localhost");
    const whatsappUrl = buildWhatsAppReferralUrl(referralUrl);
    const parsed = new URL(whatsappUrl);

    expect(referralUrl).toBe("https://pikidelivery.com/?ref=PIKI-ABC123");
    expect(parsed.protocol).toBe("https:");
    expect(parsed.hostname).toBe("wa.me");
    expect(parsed.searchParams.get("text")).toContain("https://pikidelivery.com/?ref=PIKI-ABC123");
    expect(parsed.searchParams.get("text")).not.toContain("localhost");
    expect(parsed.searchParams.get("text")).toContain("cuatro bonos de 5 €");
    expect(parsed.searchParams.get("text")).toContain("primer pedido entregado y pagado");
    expect(parsed.searchParams.get("text")).toContain("al menos 15 € en productos");
  });

  it("does not produce a link without a referral code", () => {
    expect(buildReferralUrl(undefined, "https://localhost")).toBe("");
  });
});
