import { describe, expect, it } from "vitest";
import { localOrderWritesDisabled } from "./orderAuthority";

describe("localOrderWritesDisabled", () => {
  it("mantiene el ciclo local por defecto para desarrollo y rollback", () => {
    expect(localOrderWritesDisabled(undefined)).toBe(false);
    expect(localOrderWritesDisabled("")).toBe(false);
    expect(localOrderWritesDisabled("enabled")).toBe(false);
  });

  it("solo se desactiva con el valor explícito disabled", () => {
    expect(localOrderWritesDisabled("disabled")).toBe(true);
    expect(localOrderWritesDisabled(" DISABLED ")).toBe(true);
    expect(localOrderWritesDisabled("false")).toBe(false);
    expect(localOrderWritesDisabled("0")).toBe(false);
  });
});
