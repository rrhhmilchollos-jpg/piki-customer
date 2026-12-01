import { describe, expect, it } from "vitest";
import type { Restaurant } from "../../../server/catalog";
import { hasPublishedOrderAvailability, publishedDeliveryEstimate } from "./customerCardSignals";

const restaurant = (data: Partial<Restaurant> = {}): Restaurant => ({ id: "shop", name: "Comercio", menu: [{ id: "1", name: "A", description: "", price: 1 }], ...data });
describe("señales publicadas de tarjeta", () => {
  it("muestra solo estimaciones numéricas de la API para comercios que admiten pedidos", () => {
    expect(publishedDeliveryEstimate(restaurant({ canOrder: true, etaMinutes: [20, 35] }))).toBe("20–35 min");
    expect(publishedDeliveryEstimate(restaurant({ canOrder: true, eta: "25-40 min" }))).toBe("25–40 min");
    expect(publishedDeliveryEstimate(restaurant({ canOrder: true, eta: "20 minutos" }))).toBe("20 min");
    for (const eta of ["por confirmar", "pronto", "0 min", "40-20 min", "1000 min", ""]) expect(publishedDeliveryEstimate(restaurant({ canOrder: true, eta }))).toBeNull();
    expect(publishedDeliveryEstimate(restaurant({ canOrder: false, eta: "20 min" }))).toBeNull();
    expect(publishedDeliveryEstimate(restaurant())).toBeNull();
  });
  it("no convierte la compatibilidad legacy permisiva en una afirmación de disponibilidad", () => {
    expect(hasPublishedOrderAvailability(restaurant())).toBe(false);
    expect(hasPublishedOrderAvailability(restaurant({ canOrder: true }))).toBe(true);
    expect(hasPublishedOrderAvailability(restaurant({ canOrder: true, isOpen: false }))).toBe(false);
    expect(hasPublishedOrderAvailability(restaurant({ canOrder: true, listingType: "local_directory" }))).toBe(false);
  });
});
