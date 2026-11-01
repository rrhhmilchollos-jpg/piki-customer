import { describe, expect, it } from "vitest";
import { normalisePikiLanguage } from "./localization";

describe("PIKI language preference", () => {
  it("defaults to Spanish for missing or unsupported values", () => {
    expect(normalisePikiLanguage(undefined)).toBe("es");
    expect(normalisePikiLanguage("unsupported")).toBe("es");
  });

  it("keeps supported primary and expanded languages", () => {
    expect(normalisePikiLanguage("EN")).toBe("en");
    expect(normalisePikiLanguage("ca")).toBe("ca");
  });
});
