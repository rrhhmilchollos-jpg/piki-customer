import { describe, expect, it } from "vitest";
import { coverageCopy, coverageState } from "./coverageStatus";

describe("aviso de cobertura de la calle", () => {
  it("no muestra nada hasta que el cliente elige un punto", () => {
    expect(coverageState({ hasPoint: false, loading: false, error: false, covered: true })).toBe("idle");
  });

  it("dice «llegamos» solo cuando la comprobación terminó y la API confirma cobertura en ese punto", () => {
    expect(coverageState({ hasPoint: true, loading: false, error: false, covered: true })).toBe("covered");
    expect(coverageCopy.covered.title).toBe("¡Sí, llegamos a tu puerta!");
  });

  it("no afirma cobertura mientras comprueba ni cuando aún no hay datos", () => {
    expect(coverageState({ hasPoint: true, loading: true, error: false, covered: true })).toBe("checking");
    expect(coverageState({ hasPoint: true, loading: false, error: false, covered: null })).toBe("checking");
  });

  it("avisa con claridad cuando no hay reparto o no se pudo comprobar", () => {
    expect(coverageState({ hasPoint: true, loading: false, error: false, covered: false })).toBe("not_covered");
    expect(coverageState({ hasPoint: true, loading: false, error: true, covered: true })).toBe("error");
    expect(coverageCopy.not_covered.tone).toBe("bad");
    expect(coverageCopy.error.title).not.toMatch(/llegamos a tu puerta/);
  });
});
