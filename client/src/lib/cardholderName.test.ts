import { describe, expect, it } from "vitest";
import { hasFirstAndLastName } from "./cardholderName";

describe("hasFirstAndLastName", () => {
  it("acepta nombre y apellido separados por espacios", () => {
    expect(hasFirstAndLastName("Ana García")).toBe(true);
  });

  it("acepta varios nombres y apellidos y limpia espacios", () => {
    expect(hasFirstAndLastName("  María  del  Carmen López  ")).toBe(true);
  });

  it("rechaza un único nombre", () => {
    expect(hasFirstAndLastName("Ana")).toBe(false);
  });

  it("rechaza una cadena vacía o con espacios", () => {
    expect(hasFirstAndLastName("   ")).toBe(false);
  });
});
