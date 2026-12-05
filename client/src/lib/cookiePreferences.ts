export const COOKIE_CONSENT_KEY = "piki-cookie-consent-v1";
export const COOKIE_CONSENT_EVENT = "piki:cookie-consent";

export function optionalCookiesAccepted(): boolean {
  try { return window.localStorage.getItem(COOKIE_CONSENT_KEY) === "accepted"; }
  catch { return false; }
}
