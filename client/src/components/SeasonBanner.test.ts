import { describe, expect, it } from "vitest";
import { resolveSeason } from "./SeasonBanner";

describe("resolveSeason", () => {
  it("activa Navidad del 1 de diciembre al 7 de enero, inclusive", () => {
    expect(resolveSeason(new Date(2026, 9, 31, 12))).toBe("none");
    expect(resolveSeason(new Date(2026, 10, 30, 12))).toBe("christmas");
    expect(resolveSeason(new Date(2026, 11, 1, 12))).toBe("christmas");
    expect(resolveSeason(new Date(2027, 0, 4, 12))).toBe("christmas");
    expect(resolveSeason(new Date(2027, 0, 7, 12))).toBe("christmas");
    expect(resolveSeason(new Date(2027, 0, 8, 12))).toBe("none");
  });

  it("prioriza Reyes el 5 y 6 de enero", () => {
    expect(resolveSeason(new Date(2027, 0, 5, 12))).toBe("three_kings");
    expect(resolveSeason(new Date(2027, 0, 6, 12))).toBe("three_kings");
  });
});
