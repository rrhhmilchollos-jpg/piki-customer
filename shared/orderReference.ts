/** Stable numeric order references shown to customers; publicCode remains operational. */
export function isValidOrderNumber(value: unknown): value is string {
  return typeof value === "string" && /^\d{12}$/.test(value);
}
export function pickupShortCodeFromOrderNumber(orderNumber: string): string {
  if (!isValidOrderNumber(orderNumber)) throw new Error("orderNumber debe tener exactamente 12 dígitos");
  return orderNumber.slice(-3);
}
export type CanonicalOrderIdentity = { orderNumber: string; pickupShortCode: string };
export function parseCanonicalOrderIdentity(payload: unknown): CanonicalOrderIdentity | null {
  if (!payload || typeof payload !== "object" || !("order" in payload)) return null;
  const order = (payload as { order?: unknown }).order;
  if (!order || typeof order !== "object") return null;
  const { orderNumber, pickupShortCode } = order as { orderNumber?: unknown; pickupShortCode?: unknown };
  if (!isValidOrderNumber(orderNumber) || pickupShortCode !== orderNumber.slice(-3)) return null;
  return { orderNumber, pickupShortCode };
}
/** Stable 12-digit fallback for legacy orders lacking a Core-assigned number. */
export function fallbackOrderNumber(identity: unknown): string {
  const input = String(identity ?? "").trim();
  if (/^\d{1,12}$/.test(input)) return input.padStart(12, "0");
  let hash = 0;
  for (let i = 0; i < input.length; i++) hash = (hash * 31 + input.charCodeAt(i)) % 1_000_000_000_000;
  return String(hash).padStart(12, "0");
}
export function orderReference(identity: unknown, supplied?: unknown) {
  const orderNumber = isValidOrderNumber(supplied) ? supplied : fallbackOrderNumber(identity);
  const pickupShortCode = pickupShortCodeFromOrderNumber(orderNumber);
  return { orderNumber, pickupShortCode, shortOrderNumber: pickupShortCode };
}
/** Legacy adapter retained for existing consumers. */
export function shortOrderNumberFromServerId(orderId: unknown): string | null {
  if (typeof orderId !== "number" || !Number.isSafeInteger(orderId) || orderId < 1) return null;
  return String(orderId).padStart(3, "0");
}
export function displayShortOrderNumber(shortOrderNumber: unknown): string | null {
  return typeof shortOrderNumber === "string" && /^\d{3,}$/.test(shortOrderNumber) ? shortOrderNumber : null;
}
