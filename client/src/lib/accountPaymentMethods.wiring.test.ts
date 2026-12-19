import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../components/AccountHub.tsx", import.meta.url), "utf8");

describe("Cuenta · métodos de pago", () => {
  it("no captura ni persiste datos sensibles de tarjeta en el navegador", () => {
    expect(source).not.toContain("cardNumber");
    expect(source).not.toContain("autoComplete=\"cc-number\"");
    expect(source).not.toContain("autoComplete=\"cc-exp\"");
    expect(source).not.toContain("autoComplete=\"cc-csc\"");
    expect(source).not.toContain("piki-payment-methods");
    expect(source).not.toContain("last4: digits");
  });

  it("mantiene el lenguaje de seguridad y los bloques de la referencia visual", () => {
    expect(source).toContain("Perfil · Cuenta");
    expect(source).toContain("Tus datos de entrega");
    expect(source).toContain("Añadir nueva tarjeta");
    expect(source).toContain("Pago rápido y protegido");
    expect(source).toContain("Seguridad biométrica");
    expect(source).toContain("Cerrar sesión");
    expect(source).toContain("SetupIntent de Stripe");
  });
});
