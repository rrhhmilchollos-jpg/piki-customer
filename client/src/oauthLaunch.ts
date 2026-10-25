export function buildOAuthAuthorizationUrl(input: {
  portalUrl: string | undefined;
  appId: string | undefined;
  redirectUri: string;
  state: string;
  allowLocalhostHttp?: boolean;
}): string {
  const portalUrl = input.portalUrl?.trim();
  const appId = input.appId?.trim();
  if (!portalUrl || !appId) throw new Error("OAUTH_CONFIG_MISSING");
  let portal: URL;
  try {
    portal = new URL(portalUrl);
  } catch {
    throw new Error("OAUTH_PORTAL_URL_INVALID");
  }
  if (portal.protocol !== "https:" && !(input.allowLocalhostHttp && ["localhost", "127.0.0.1"].includes(portal.hostname))) {
    throw new Error("OAUTH_PORTAL_HTTPS_REQUIRED");
  }
  const authorization = new URL("/app-auth", portal);
  authorization.searchParams.set("appId", appId);
  authorization.searchParams.set("redirectUri", input.redirectUri);
  authorization.searchParams.set("state", input.state);
  authorization.searchParams.set("type", "signIn");
  return authorization.toString();
}
