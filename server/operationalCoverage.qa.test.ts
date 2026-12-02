import { describe, expect, it } from "vitest";
import { calculateDeliveryQuote, radiusForAttempt } from "./operationalCore";

const realAddressFixtures = [
  { locality: "Xàtiva", address: "Plaça de la Seu, 1, 46800 Xàtiva", latitude: 38.9906, longitude: -0.5184, expectedZone: "COSTERA-CORREDOR" },
  { locality: "Canals", address: "Plaça Major, 1, 46650 Canals", latitude: 38.9627, longitude: -0.5841, expectedZone: "COSTERA-CORREDOR" },
  { locality: "l’Alcúdia de Crespins", address: "Plaça de la Constitució, 1, 46690 l’Alcúdia de Crespins", latitude: 38.9690, longitude: -0.5900, expectedZone: "COSTERA-CORREDOR" },
  { locality: "Algemesí", address: "Plaça Major, 1, 46680 Algemesí", latitude: 39.1904, longitude: -0.4352, expectedZone: "ALGEMESI" },
  { locality: "fuera de zona", address: "Plaça de l’Ajuntament, 1, 46002 València", latitude: 39.4699, longitude: -0.3763, expectedZone: null },
] as const;

describe("QA previo a activar zonas PostGIS", () => {
  it("mantiene coordenadas válidas y la separación Algemesí/La Costera en los fixtures", () => {
    expect(realAddressFixtures).toHaveLength(5);
    for (const fixture of realAddressFixtures) {
      expect(fixture.latitude).toBeGreaterThanOrEqual(-90);
      expect(fixture.latitude).toBeLessThanOrEqual(90);
      expect(fixture.longitude).toBeGreaterThanOrEqual(-180);
      expect(fixture.longitude).toBeLessThanOrEqual(180);
    }
    expect(realAddressFixtures.filter((x) => x.expectedZone === "COSTERA-CORREDOR")).toHaveLength(3);
    expect(realAddressFixtures.find((x) => x.locality === "Algemesí")?.expectedZone).toBe("ALGEMESI");
    expect(realAddressFixtures.find((x) => x.locality === "fuera de zona")?.expectedZone).toBeNull();
  });

  it("usa exactamente radios 3, 5 y 8 km y máximo tres intentos", () => {
    expect([1, 2, 3].map(radiusForAttempt)).toEqual([3, 5, 8]);
    expect(() => radiusForAttempt(4)).toThrow("dispatch_attempt_out_of_range");
  });

  it("aplica envío gratis desde config de base de datos sin cambiar código", () => {
    const rate = { baseFeeCents: 399, includedKm: 2, extraKmFeeCents: 100, config: { free_delivery_promotion: { enabled: true, code: "BIENVENIDA", minimum_subtotal_cents: 800 } } };
    expect(calculateDeliveryQuote(rate, { distanceKm: 3, subtotalCents: 800, promotionCode: "BIENVENIDA" })).toMatchObject({ deliveryCents: 0, originalDeliveryCents: 499, promotion: { applied: true, discountCents: 499 } });
    expect(calculateDeliveryQuote(rate, { distanceKm: 3, subtotalCents: 799, promotionCode: "BIENVENIDA" }).deliveryCents).toBe(499);
  });
});
