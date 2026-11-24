import { describe, expect, it } from "vitest";
import {
  deliveryCoordinateExpiry,
  GOOGLE_COORDINATE_RETENTION_DAYS,
  isExpiredGoogleDeliveryCoordinate,
} from "../shared/customerCoordinateRetention";

describe("retención de coordenadas de entrega", () => {
  const now = new Date("2026-11-23T12:00:00.000Z");

  it("expira coordenadas Places/Geocoding antes del máximo de 30 días del EEE", () => {
    for (const source of ["google_places", "google_geocoding"] as const) {
      const expiresAt = deliveryCoordinateExpiry(source, now)!;
      expect(expiresAt.getTime() - now.getTime()).toBe(GOOGLE_COORDINATE_RETENTION_DAYS * 24 * 60 * 60 * 1000);
      expect(GOOGLE_COORDINATE_RETENTION_DAYS).toBeLessThan(30);
      expect(isExpiredGoogleDeliveryCoordinate(source, expiresAt, now)).toBe(false);
      expect(isExpiredGoogleDeliveryCoordinate(source, expiresAt, new Date(expiresAt.getTime() + 1))).toBe(true);
    }
  });

  it("no asigna expiración Google a coordenadas no Google o heredadas sin procedencia", () => {
    expect(deliveryCoordinateExpiry("non_google", now)).toBeNull();
    expect(deliveryCoordinateExpiry("legacy_unknown", now)).toBeNull();
    expect(isExpiredGoogleDeliveryCoordinate("non_google", now, new Date(now.getTime() + 40 * 86400000))).toBe(false);
    expect(isExpiredGoogleDeliveryCoordinate("legacy_unknown", now, new Date(now.getTime() + 40 * 86400000))).toBe(false);
  });

  it("no trata como caducidad una fecha inválida o ausente", () => {
    expect(isExpiredGoogleDeliveryCoordinate("google_places", null, now)).toBe(false);
    expect(isExpiredGoogleDeliveryCoordinate("google_places", "fecha-invalida", now)).toBe(false);
  });
});
