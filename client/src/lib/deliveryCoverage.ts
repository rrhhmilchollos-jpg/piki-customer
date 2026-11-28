/**
 * Consulta de cobertura de reparto por punto exacto de la calle.
 * La fuente de verdad es `GET /api/v1/coverage` de la API central de PIKI: solo `covered === true`
 * permite decir «llegamos a tu puerta». Cualquier otra cosa (error de red, respuesta rara) nunca se
 * interpreta como cobertura.
 */
export type DeliveryCoverage = {
  covered: boolean;
  reason: string | null;
  localityName: string | null;
  deliveryFeeCents: number | null;
  minimumOrderCents: number | null;
};

const finiteOrNull = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : null);

export function parseCoveragePayload(payload: unknown): DeliveryCoverage {
  if (!payload || typeof payload !== "object") throw new Error("Respuesta de cobertura no válida.");
  const record = payload as Record<string, unknown>;
  if (typeof record.covered !== "boolean") throw new Error("Respuesta de cobertura sin veredicto.");
  return {
    covered: record.covered,
    reason: typeof record.reason === "string" ? record.reason : null,
    localityName: typeof record.localityName === "string" ? record.localityName : null,
    deliveryFeeCents: finiteOrNull(record.deliveryFeeCents),
    minimumOrderCents: finiteOrNull(record.minimumOrderCents),
  };
}

export async function fetchDeliveryCoverage(apiUrl: string, point: { latitude: number; longitude: number }, signal?: AbortSignal): Promise<DeliveryCoverage> {
  if (!Number.isFinite(point.latitude) || !Number.isFinite(point.longitude)) throw new Error("Punto de entrega no válido.");
  const url = new URL(`${apiUrl.replace(/\/$/, "")}/api/v1/coverage`, typeof window !== "undefined" ? window.location.origin : "https://pikidelivery.com");
  url.searchParams.set("latitude", String(point.latitude));
  url.searchParams.set("longitude", String(point.longitude));
  const response = await fetch(url, { headers: { Accept: "application/json" }, cache: "no-store", signal });
  if (!response.ok) throw new Error(`No se pudo comprobar la cobertura (${response.status}).`);
  return parseCoveragePayload(await response.json());
}
