import { OAUTH_STATE_COOKIE, encodeOAuthState } from "@shared/const";
import { getShareableAppOrigin } from "@/lib/publicOrigin";
import { buildOAuthAuthorizationUrl } from "./oauthLaunch";
import { toast } from "sonner";

export { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";

// Start the Manus OAuth login. Call this from an event handler or effect at the
// moment you want to navigate, e.g. `onClick={() => startLogin()}`.
//
// It has SIDE EFFECTS — it mints a one-time nonce, writes the __Host- state
// cookie, and navigates immediately — so the cookie nonce always matches the
// `state` it sends. Do NOT call it during render (no `href={startLogin()}` /
// `loginUrl={...}`): each call overwrites the cookie, so a stray render-phase
// call would desync it from an in-flight login and the callback would reject it
// with "invalid oauth state". It returns void by design, so there is no URL to
// stash across renders.
export const startLogin = () => {
  const redirectUri = `${getShareableAppOrigin()}/api/oauth/callback`;

  const nonce = crypto.randomUUID();
  const state = encodeOAuthState({ redirectUri, nonce });
  let authorizationUrl: string;
  try {
    authorizationUrl = buildOAuthAuthorizationUrl({
      portalUrl: import.meta.env.VITE_OAUTH_PORTAL_URL,
      appId: import.meta.env.VITE_APP_ID,
      redirectUri,
      state,
      allowLocalhostHttp: import.meta.env.DEV,
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "";
    const message = reason === "OAUTH_PORTAL_HTTPS_REQUIRED"
      ? "El proveedor de inicio de sesión debe usar HTTPS."
      : reason === "OAUTH_PORTAL_URL_INVALID"
        ? "La configuración del inicio de sesión no es válida. Contacta con soporte de PIKI."
        : "El inicio de sesión no está configurado. Contacta con soporte de PIKI.";
    toast.error(message);
    return;
  }
  document.cookie = `${OAUTH_STATE_COOKIE}=${nonce}; Path=/; Max-Age=600; SameSite=None; Secure`;
  window.location.href = authorizationUrl;
};
