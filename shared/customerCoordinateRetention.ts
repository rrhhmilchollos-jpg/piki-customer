export type DeliveryCoordinateSource = "google_places" | "google_geocoding" | "non_google" | "legacy_unknown";

/** Keep Google Maps coordinates for fewer than the EEA 30-day maximum. */
export const GOOGLE_COORDINATE_RETENTION_DAYS = 29;
export const GOOGLE_COORDINATE_RETENTION_MS = GOOGLE_COORDINATE_RETENTION_DAYS * 24 * 60 * 60 * 1000;

export function deliveryCoordinateExpiry(source: DeliveryCoordinateSource, now = new Date()): Date | null {
  if (source !== "google_places" && source !== "google_geocoding") return null;
  return new Date(now.getTime() + GOOGLE_COORDINATE_RETENTION_MS);
}

export function isExpiredGoogleDeliveryCoordinate(
  source: string | null | undefined,
  expiresAt: Date | string | null | undefined,
  now = new Date(),
): boolean {
  if ((source !== "google_places" && source !== "google_geocoding") || expiresAt == null) return false;
  const timestamp = expiresAt instanceof Date ? expiresAt.getTime() : Date.parse(expiresAt);
  return Number.isFinite(timestamp) && timestamp <= now.getTime();
}
