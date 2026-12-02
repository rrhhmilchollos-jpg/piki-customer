/**
 * PIKI Customer cutover switch.
 *
 * Production web already proxies `/api/trpc` and `/api/v1` to
 * https://api.pikidelivery.com. The local tRPC order handlers are a legacy
 * fallback, but they still write a second MySQL copy of an order. Setting
 * `PIKI_CUSTOMER_LOCAL_ORDERS=disabled` rejects those local mutations instead
 * of silently creating or moving a second lifecycle.
 *
 * Default remains enabled so local development and an emergency rollback keep
 * working. Enable the guard in production once the central API is confirmed.
 */
export function localOrderWritesDisabled(
  configured = process.env.PIKI_CUSTOMER_LOCAL_ORDERS,
): boolean {
  return String(configured ?? "").trim().toLowerCase() === "disabled";
}
