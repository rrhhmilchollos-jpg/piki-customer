/**
 * Customer-facing order references deliberately come from the database primary
 * key. `publicCode` remains the operational identifier used by API, payments,
 * rider workflows and delivery credentials.
 *
 * The three digits are a minimum width, not a modulo/truncation: after #999
 * the reference grows naturally, preserving uniqueness and avoiding collisions.
 */
export function shortOrderNumberFromServerId(orderId: unknown): string | null {
  if (
    typeof orderId !== "number" ||
    !Number.isSafeInteger(orderId) ||
    orderId < 1
  ) {
    return null;
  }

  return String(orderId).padStart(3, "0");
}

/** Returns a visible reference only when the server supplied a valid one. */
export function displayShortOrderNumber(
  shortOrderNumber: unknown
): string | null {
  if (
    typeof shortOrderNumber !== "string" ||
    !/^\d{3,}$/.test(shortOrderNumber)
  ) {
    return null;
  }

  return `#${shortOrderNumber}`;
}
