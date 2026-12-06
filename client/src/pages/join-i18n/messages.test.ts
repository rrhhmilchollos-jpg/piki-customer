import { describe, expect, it } from "vitest";
import {
  joinDictionaries, joinLanguages, joinTranslator, localiseJoinError,
  localiseJoinReceipt, normaliseJoinLanguage,
} from "./messages";

const placeholders = (value: string) => Array.from(value.matchAll(/\{\w+\}/g)).map(match => match[0]).sort();

describe("JoinPiki · corpus aprobado", () => {
  it.each(joinLanguages)("$code tiene las mismas 105 claves y parámetros, sin alterar identidad ni importes", ({ code }) => {
    const dictionary = joinDictionaries[code];
    expect(Object.keys(dictionary).sort()).toEqual(Object.keys(joinDictionaries.es).sort());
    expect(Object.keys(dictionary)).toHaveLength(105);
    for (const key of Object.keys(joinDictionaries.es) as Array<keyof typeof dictionary>) {
      expect(typeof dictionary[key]).toBe("string");
      expect(dictionary[key].length).toBeGreaterThan(0);
      expect(placeholders(dictionary[key])).toEqual(placeholders(joinDictionaries.es[key]));
    }
    expect(dictionary["join.partner.terms.body"]).toMatch(/25\s?%/);
    expect(dictionary["join.partner.terms.body"]).toContain("200 €");
    expect(dictionary["join.partner.terms.body"]).toContain("PDA");
    expect(dictionary["join.privacy.afterLink"]).toContain("STARTBOOKING, S.L.");
    expect(dictionary["join.areas.coverageNotice"]).toContain("Costera");
    expect(dictionary["join.partner.terms.body"].startsWith(" ")).toBe(true);
    expect(dictionary["join.status.receivedBody"].startsWith(" ")).toBe(true);
    expect(dictionary["join.privacy.afterLink"].startsWith(" ")).toBe(true);
  });

  it("ofrece exactamente seis autónimos y fallback español sin afectar ca/nl globales", () => {
    expect(joinLanguages.map(language => language.label)).toEqual(["Español (España)", "English", "Français", "Italiano", "Português", "Deutsch"]);
    expect(normaliseJoinLanguage("FR")).toBe("fr");
    for (const value of ["ca", "nl", "xx", null, undefined, 42]) expect(normaliseJoinLanguage(value)).toBe("es");
  });

  it.each(joinLanguages)("$code interpola texto visible sin convertir datos API", ({ code }) => {
    const t = joinTranslator(code);
    expect(t("join.areas.localityNationalInterestOption", { locality: "Xàtiva" })).toContain("Xàtiva");
    expect(t("join.validation.areaRequired", { target: t("join.areas.target.rider") })).not.toContain("{target}");
    expect(t("join.language.activeAriaLabel", { language: "Deutsch" })).toContain("Deutsch");
  });

  it.each(joinLanguages)("$code traduce cada error propio y conserva desconocidos con fallback entendible", ({ code }) => {
    const t = joinTranslator(code);
    for (const key of [
      "join.errors.submitTimeout", "join.errors.areasFallback", "join.errors.submitFallback",
      "join.areas.errors.connection", "join.areas.errors.http", "join.areas.errors.invalidResponse",
      "join.areas.errors.timeout", "join.receipt.errors.submit", "join.receipt.errors.unconfirmed",
    ] as const) {
      expect(localiseJoinError(joinDictionaries.es[key], t, "join.errors.submitFallback")).toBe(t(key));
    }
    expect(localiseJoinError("INVALID_RECRUITMENT_AREA", t, "join.errors.submitFallback"))
      .toBe(`${t("join.errors.submitFallback")} INVALID_RECRUITMENT_AREA`);
    expect(localiseJoinError("Ya existe una solicitud activa con este correo.", t, "join.errors.submitFallback"))
      .toContain(t("join.errors.submitFallback"));
    expect(localiseJoinError("", t, "join.errors.submitFallback")).toBe(t("join.errors.submitFallback"));
    expect(localiseJoinReceipt(joinDictionaries.es["join.rider.receiptFallback"], t, "join.rider.receiptFallback"))
      .toBe(t("join.rider.receiptFallback"));
  });
});
