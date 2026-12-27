// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { LAST_DELIVERY_MAX_AGE_MS, LAST_DELIVERY_STORAGE_KEY, clearLastDeliveryAddress, readLastDeliveryAddress, writeLastDeliveryAddress } from "./lastDeliveryAddress";

const point = { latitude: 38.99, longitude: -0.52 };
const municipality = { code: "46145", name: "Xàtiva", province: "Valencia/València" };
const now = Date.UTC(2026, 11, 27, 12, 0, 0);

describe("última dirección recordada en el dispositivo (invitados)", () => {
  beforeEach(() => window.localStorage.clear());
  it("recuerda dirección, punto y municipio para el siguiente pedido", () => {
    writeLastDeliveryAddress({ address: "Calle Mayor 5, 46800, Xàtiva", point, municipality }, now);
    expect(readLastDeliveryAddress(now + 1000)).toEqual({ address: "Calle Mayor 5, 46800, Xàtiva", point, municipality, savedAt: now });
  });
  it("caduca a los 90 días y descarta datos manipulados", () => {
    writeLastDeliveryAddress({ address: "Calle Mayor 5, 46800, Xàtiva", point, municipality }, now);
    expect(readLastDeliveryAddress(now + LAST_DELIVERY_MAX_AGE_MS + 1)).toBeNull();
    window.localStorage.setItem(LAST_DELIVERY_STORAGE_KEY, JSON.stringify({ address: "Cay", point, savedAt: now }));
    expect(readLastDeliveryAddress(now)).toBeNull();
    window.localStorage.setItem(LAST_DELIVERY_STORAGE_KEY, JSON.stringify({ address: "Calle Mayor 5, 46800, Xàtiva", point: { latitude: "x" }, savedAt: now }));
    expect(readLastDeliveryAddress(now)).toBeNull();
    window.localStorage.setItem(LAST_DELIVERY_STORAGE_KEY, "{no-json");
    expect(readLastDeliveryAddress(now)).toBeNull();
  });
  it("rechaza fechas futuras o puntos fuera de rango y permite olvidarla", () => {
    window.localStorage.setItem(LAST_DELIVERY_STORAGE_KEY, JSON.stringify({ address: "Calle Mayor 5, 46800, Xàtiva", point, municipality, savedAt: now + 10 * 60_000 }));
    expect(readLastDeliveryAddress(now)).toBeNull();
    writeLastDeliveryAddress({ address: "Calle Mayor 5, 46800, Xàtiva", point: { latitude: 120, longitude: 0 }, municipality }, now);
    expect(readLastDeliveryAddress(now)).toBeNull();
    writeLastDeliveryAddress({ address: "Calle Mayor 5, 46800, Xàtiva", point, municipality }, now);
    clearLastDeliveryAddress();
    expect(readLastDeliveryAddress(now)).toBeNull();
  });
});
