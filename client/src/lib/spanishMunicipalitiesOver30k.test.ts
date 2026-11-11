import { describe, expect, it } from "vitest";
import {
  sortedSpanishMunicipalitiesOver30k,
  spanishMunicipalitiesOver30k,
} from "./spanishMunicipalitiesOver30k";

describe("municipios españoles del selector de exploración", () => {
  it("incluye exactamente los municipios del corte INE 2025 por encima de 30.000", () => {
    expect(spanishMunicipalitiesOver30k).toHaveLength(275);
    expect(spanishMunicipalitiesOver30k.every((municipality) => municipality.population > 30_000)).toBe(true);
    expect(new Set(spanishMunicipalitiesOver30k.map((municipality) => municipality.code)).size).toBe(275);
  });

  it("incluye Xàtiva y conserva Algemesí fuera del selector por el umbral solicitado", () => {
    expect(spanishMunicipalitiesOver30k.find((municipality) => municipality.name === "Xàtiva")).toMatchObject({
      code: "46145",
      population: 31_008,
    });
    expect(spanishMunicipalitiesOver30k.some((municipality) => municipality.name === "Algemesí")).toBe(false);
  });

  it("ordena las opciones por nombre en español", () => {
    const names = sortedSpanishMunicipalitiesOver30k.map((municipality) => municipality.name);
    const sorted = [...names].sort((a, b) => a.localeCompare(b, "es-ES"));
    expect(names).toEqual(sorted);
  });
});
