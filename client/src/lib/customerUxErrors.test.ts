import { describe, expect, it } from "vitest";
import { customerAuthErrorMessage, customerPaymentErrorMessage, geolocationErrorMessage } from "./customerUxErrors";

describe("GPS opcional y recuperable", () => {
  it("denegación permite explorar y escribir dirección, sin insistir en conceder permiso", () => {
    expect(geolocationErrorMessage({ code: 1, message: "User denied Geolocation" })).toContain("sin GPS");
    expect(geolocationErrorMessage({ code: 1 })).toContain("seguir explorando");
  });
  it.each([[2, "activado"], [3, "tardado demasiado"]] as const)("explica código GPS %s", (code, text) => expect(geolocationErrorMessage({ code })).toContain(text));
  it("mantiene requisito de precisión y revisión del mapa", () => {
    expect(geolocationErrorMessage(new Error("Precisión GPS insuficiente (230 m)"))).toContain("no es suficientemente precisa");
    expect(geolocationErrorMessage(new Error("accuracy"))).toContain("revisa el punto");
  });
  it.each([null, undefined, "technical", new Error("SECRET_BACKEND_STACK")])("no expone error interno %s", error => {
    expect(geolocationErrorMessage(error)).not.toContain("SECRET_BACKEND_STACK");
    expect(geolocationErrorMessage(error)).toContain("seguir explorando");
  });
});

describe("errores de acceso y cobro", () => {
  it.each([["UNAUTHORIZED", "correo y contraseña"], ["CONFLICT", "ya tienes una cuenta"], ["TOO_MANY_REQUESTS", "Espera unos minutos"], ["BAD_REQUEST", "Revisa el correo"]])("convierte auth %s en acción comprensible", (code, text) => expect(customerAuthErrorMessage({ data: { code }, message: "SECRET_STACK" })).toContain(text));
  it("restauración desconocida conserva cesta y no pide repetir el pedido", () => {
    expect(customerAuthErrorMessage(new Error("SECRET_STACK"))).toContain("Tu cesta se conserva");
    expect(customerAuthErrorMessage(new Error("SECRET_STACK"))).not.toContain("SECRET_STACK");
  });
  it.each([{ data: { code: "UNAUTHORIZED" } }, { message: "Fuera de cobertura" }, { message: "QUOTE_CHANGED" }, { message: "STRIPE_UNAVAILABLE" }, new Error("SECRET_BACKEND_STACK"), null])("todo fallo de pago conserva la incertidumbre y evita repetir compra %j", error => {
    const copy = customerPaymentErrorMessage(error);
    expect(copy).toContain("pedido podría haberse creado");
    expect(copy).toContain("antes de repetir la compra");
    expect(copy).not.toContain("SECRET_BACKEND_STACK");
    expect(copy).not.toContain("No se ha creado");
  });
});
