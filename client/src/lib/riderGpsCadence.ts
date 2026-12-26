/**
 * Cadencia de subida GPS del rider según la fase del pedido.
 *
 * - En reparto (`picked_up` / `delivering`): cada 5 s, para que el cliente
 *   vea la moto moverse con continuidad (la interpolación adaptativa de
 *   `liveInterpolation.ts` reparte cada tramo en su tiempo real).
 * - En el resto del turno (en línea, yendo a recoger en `assigned`): cada
 *   20 s, como hasta ahora, para ahorrar batería y datos sin perder nada
 *   visible para el cliente.
 *
 * El GPS del dispositivo (`watchPosition`) ya estaba activo en ambos casos;
 * lo único que cambia es la frecuencia del POST de ubicación (~300 bytes).
 */

export const RIDER_GPS_UPLOAD_IDLE_MS = 20_000;
export const RIDER_GPS_UPLOAD_DELIVERING_MS = 5_000;

/** Estados del pedido activo durante los que el cliente ve al rider en vivo. */
export const RIDER_GPS_LIVE_STATUSES = ["picked_up", "delivering"] as const;

export function isRiderGpsLiveStatus(status: string | null | undefined) {
  return status === "picked_up" || status === "delivering";
}

/** Intervalo mínimo (ms) entre subidas de ubicación según el estado del pedido. */
export function riderGpsUploadIntervalMs(status: string | null | undefined) {
  return isRiderGpsLiveStatus(status) ? RIDER_GPS_UPLOAD_DELIVERING_MS : RIDER_GPS_UPLOAD_IDLE_MS;
}

/** ¿Toca subir una nueva posición, dado cuándo se subió la última? */
export function shouldUploadRiderLocation(
  status: string | null | undefined,
  lastSentAtMs: number,
  nowMs: number,
) {
  return nowMs - lastSentAtMs >= riderGpsUploadIntervalMs(status);
}
