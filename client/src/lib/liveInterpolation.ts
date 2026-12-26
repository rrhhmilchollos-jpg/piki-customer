/**
 * Duración adaptativa de la interpolación GPS del rider (seguimiento en vivo).
 *
 * Los 900 ms fijos anteriores hacían que, con la cadencia real de subida
 * (~20 s entre posiciones distintas), la moto se deslizara casi a velocidad
 * supersónica durante 0,9 s y luego se congelara. Esta fórmula escala la
 * duración al intervalo entre posiciones y a la distancia del tramo, para
 * que la velocidad visual se parezca a la real también con red lenta o
 * latencia alta (donde el intervalo entre muestras varía mucho).
 */

export interface RiderInterpolationInput {
  /** Instante (ms, performance.now()) de la última posición distinta del rider; null si no hay una previa. */
  lastDistinctAt: number | null;
  /** Instante (ms) en el que llega la posición nueva. */
  now: number;
  /** Distancia en metros entre la posición pintada y la nueva. */
  distanceMeters: number;
}

/** Duración mínima: conserva el tacto suave de siempre en tramos cortos/frecuentes. */
export const RIDER_INTERPOLATION_MIN_MS = 900;
/** Duración máxima de un tramo animado. */
export const RIDER_INTERPOLATION_MAX_MS = 8000;
/** Hueco entre posiciones a partir del cual se prefiere recolocar sin arrastrar. */
export const RIDER_INTERPOLATION_STALE_GAP_MS = 60_000;
/** Por debajo de esta distancia es jitter de GPS en parado: recolocar sin animar. */
export const RIDER_INTERPOLATION_SNAP_METERS = 12;
/** Velocidad visual máxima asumida (~80 km/h): limita tramos que llegarían demasiado rápido. */
export const RIDER_INTERPOLATION_MAX_SPEED_MPS = 22;

const EARTH_RADIUS_METERS = 6_371_000;

function toRadians(degrees: number) {
  return (degrees * Math.PI) / 180;
}

/** Distancia ortodrómica en metros entre dos coordenadas. */
export function haversineMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
) {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(h));
}

/**
 * Duración (ms) del tramo entre la posición pintada y la nueva.
 *
 * - Sin posición previa, sin desplazamiento o con jitter (< 12 m): 0 (snap).
 * - Hueco > 60 s (túnel, reconexión): 900 ms, no arrastrarse casi un minuto.
 * - En caso contrario: ~80 % del intervalo entre muestras, acotado a
 *   [900, 8000] ms y nunca más rápido que ~80 km/h visuales.
 */
export function riderInterpolationDurationMs({ lastDistinctAt, now, distanceMeters }: RiderInterpolationInput) {
  if (!Number.isFinite(distanceMeters) || distanceMeters <= RIDER_INTERPOLATION_SNAP_METERS) return 0;
  if (lastDistinctAt == null) return RIDER_INTERPOLATION_MIN_MS;
  const gapMs = now - lastDistinctAt;
  if (!Number.isFinite(gapMs) || gapMs <= 0) return RIDER_INTERPOLATION_MIN_MS;
  if (gapMs > RIDER_INTERPOLATION_STALE_GAP_MS) return RIDER_INTERPOLATION_MIN_MS;
  const byGap = Math.min(RIDER_INTERPOLATION_MAX_MS, Math.max(RIDER_INTERPOLATION_MIN_MS, gapMs * 0.8));
  const bySpeed = Math.min(RIDER_INTERPOLATION_MAX_MS, (distanceMeters / RIDER_INTERPOLATION_MAX_SPEED_MPS) * 1000);
  return Math.max(byGap, bySpeed);
}

/**
 * Easing según la duración del tramo: cúbico de salida para tramos cortos
 * (tacto anterior, frena al llegar) y easeInOut para tramos largos, para no
 * concentrar todo el movimiento al principio.
 */
export function riderInterpolationEasing(t: number, durationMs: number) {
  const clamped = Math.min(1, Math.max(0, t));
  if (durationMs <= 2000) return 1 - Math.pow(1 - clamped, 3);
  return clamped < 0.5 ? 4 * clamped * clamped * clamped : 1 - Math.pow(-2 * clamped + 2, 3) / 2;
}
