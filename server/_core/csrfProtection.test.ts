import { describe, expect, it } from "vitest";
import { mutationOriginAllowed } from "./csrfProtection";

describe("protección CSRF por Origin", () => {
  it("acepta mutaciones solo desde orígenes públicos exactos o WebView nativo", () => {
    expect(mutationOriginAllowed({ method: "POST", origin: "https://pikidelivery.com" })).toBe(true);
    expect(mutationOriginAllowed({ method: "PATCH", origin: "https://app.pikidelivery.com" })).toBe(true);
    expect(mutationOriginAllowed({ method: "POST", origin: "capacitor://localhost" })).toBe(true);
  });

  it("rechaza mutaciones sin Origin, desde un tercero o marcadas cross-site", () => {
    expect(mutationOriginAllowed({ method: "POST", origin: undefined })).toBe(false);
    expect(mutationOriginAllowed({ method: "POST", origin: "https://attacker.example" })).toBe(false);
    expect(mutationOriginAllowed({ method: "POST", origin: "https://pikidelivery.com", fetchSite: "cross-site" })).toBe(false);
  });

  it("no bloquea solicitudes de lectura", () => {
    expect(mutationOriginAllowed({ method: "GET", origin: undefined, fetchSite: "cross-site" })).toBe(true);
    expect(mutationOriginAllowed({ method: "OPTIONS", origin: undefined })).toBe(true);
  });
});
