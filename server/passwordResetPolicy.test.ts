import { describe, expect, it } from "vitest";
import { PASSWORD_RESET_TTL_MINUTES, PASSWORD_RESET_TTL_MS, passwordResetExpiry } from "./passwordResetPolicy";

describe("password reset expiry policy", () => {
  it("expires reset links exactly five minutes after issuance", () => {
    const now = Date.parse("2026-11-28T12:00:00.000Z");
    expect(PASSWORD_RESET_TTL_MINUTES).toBe(5);
    expect(PASSWORD_RESET_TTL_MS).toBe(5 * 60 * 1000);
    expect(passwordResetExpiry(now).toISOString()).toBe("2026-11-28T12:05:00.000Z");
  });
});
