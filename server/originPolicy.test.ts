import { afterEach, describe, expect, it } from "vitest";
import { isTrustedAppOrigin, safeAppOrigin, trustedCheckoutOrigin } from "./originPolicy";

describe("política de orígenes de la aplicación", () => {
  const previousNodeEnv = process.env.NODE_ENV;
  const previousAppUrl = process.env.APP_URL;
  const previousAllowedOrigins = process.env.CSRF_ALLOWED_ORIGINS;

  afterEach(() => {
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
    if (previousAppUrl === undefined) delete process.env.APP_URL;
    else process.env.APP_URL = previousAppUrl;
    if (previousAllowedOrigins === undefined) delete process.env.CSRF_ALLOWED_ORIGINS;
    else process.env.CSRF_ALLOWED_ORIGINS = previousAllowedOrigins;
  });

  it("acepta únicamente orígenes de producción exactos, sin sufijos ni rutas", () => {
    expect(isTrustedAppOrigin("https://pikidelivery.com")).toBe(true);
    expect(isTrustedAppOrigin("https://app.pikidelivery.com")).toBe(true);
    expect(isTrustedAppOrigin("https://pikidelivery.com.attacker.example")).toBe(false);
    expect(isTrustedAppOrigin("https://pikidelivery.com/return")).toBe(false);
    expect(isTrustedAppOrigin("http://pikidelivery.com")).toBe(false);
  });

  it("rechaza Checkout con origen ausente o arbitrario y mapea Capacitor a la home canónica", () => {
    expect(() => trustedCheckoutOrigin(undefined)).toThrow("ORIGIN_NOT_ALLOWED");
    expect(() => trustedCheckoutOrigin("https://attacker.example")).toThrow("ORIGIN_NOT_ALLOWED");
    expect(trustedCheckoutOrigin("capacitor://localhost")).toBe("https://pikidelivery.com");
    expect(trustedCheckoutOrigin("https://app.pikidelivery.com")).toBe("https://app.pikidelivery.com");
  });

  it("usa un fallback canónico seguro cuando el Origin no es confiable o falta", () => {
    process.env.APP_URL = "https://attacker.example";
    delete process.env.CSRF_ALLOWED_ORIGINS;
    expect(safeAppOrigin("https://attacker.example")).toBe("https://pikidelivery.com");
    expect(safeAppOrigin(undefined)).toBe("https://pikidelivery.com");
  });

  it("solo añade un dominio externo cuando figura explícitamente en CSRF_ALLOWED_ORIGINS", () => {
    process.env.CSRF_ALLOWED_ORIGINS = "https://staging.piki.example";
    expect(isTrustedAppOrigin("https://staging.piki.example")).toBe(true);
    expect(isTrustedAppOrigin("https://staging.piki.example.attacker.test")).toBe(false);
  });

  it("solo permite localhost durante desarrollo", () => {
    process.env.NODE_ENV = "development";
    expect(isTrustedAppOrigin("http://localhost:5173")).toBe(true);
    process.env.NODE_ENV = "production";
    expect(isTrustedAppOrigin("http://localhost:5173")).toBe(false);
  });
});
