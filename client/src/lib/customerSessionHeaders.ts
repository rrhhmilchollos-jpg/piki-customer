import { COOKIE_NAME } from "@shared/const";

/** The same existing credentials used by tRPC, for private REST and fetch SSE. */
export function customerSessionHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const headers: Record<string, string> = { ...extra, "X-PIKI-Surface": "customer" };
  try {
    const token = localStorage.getItem("piki-customer-session");
    if (token) headers["X-PIKI-Session"] = token;
    const raw = sessionStorage.getItem("manus-cookie");
    const prefix = `${COOKIE_NAME}=`;
    const pair = raw?.split(";").find(item => item.trim().startsWith(prefix));
    const bearer = pair?.trim().slice(prefix.length);
    if (bearer) headers.Authorization = `Bearer ${bearer}`;
  } catch { /* Cookies can still authenticate when browser storage is unavailable. */ }
  return headers;
}

export const CUSTOMER_PRIVATE_AUTH_REQUIRED = "piki:realtime-auth-required";
export function notifyCustomerAuthRequired(status: number) {
  if (status === 401 || status === 403) {
    window.dispatchEvent(new CustomEvent(CUSTOMER_PRIVATE_AUTH_REQUIRED, { detail: { status } }));
  }
}
