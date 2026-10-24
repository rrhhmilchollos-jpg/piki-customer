import { describe, expect, it } from "vitest";
import { buildOAuthAuthorizationUrl } from "./oauthLaunch";

describe("inicio OAuth", () => {
  const callback = "https://pikidelivery.com/api/oauth/callback";

  it("construye authorization URL con appId, state y callback", () => {
    const value = buildOAuthAuthorizationUrl({
      portalUrl: "https://auth.piki.example/",
      appId: "piki-customer",
      redirectUri: callback,
      state: "signed-state-value",
    });
    const url = new URL(value);
    expect(url.origin).toBe("https://auth.piki.example");
    expect(url.pathname).toBe("/app-auth");
    expect(url.searchParams.get("appId")).toBe("piki-customer");
    expect(url.searchParams.get("redirectUri")).toBe(callback);
    expect(url.searchParams.get("state")).toBe("signed-state-value");
    expect(url.searchParams.get("type")).toBe("signIn");
  });

  it("falla de forma controlada si faltan variables o el portal es inválido", () => {
    expect(() => buildOAuthAuthorizationUrl({ portalUrl: undefined, appId: "piki", redirectUri: callback, state: "s" })).toThrow("OAUTH_CONFIG_MISSING");
    expect(() => buildOAuthAuthorizationUrl({ portalUrl: "https://auth.piki.example", appId: " ", redirectUri: callback, state: "s" })).toThrow("OAUTH_CONFIG_MISSING");
    expect(() => buildOAuthAuthorizationUrl({ portalUrl: "not a url", appId: "piki", redirectUri: callback, state: "s" })).toThrow("OAUTH_PORTAL_URL_INVALID");
    expect(() => buildOAuthAuthorizationUrl({ portalUrl: "http://auth.piki.example", appId: "piki", redirectUri: callback, state: "s" })).toThrow("OAUTH_PORTAL_HTTPS_REQUIRED");
    expect(() => buildOAuthAuthorizationUrl({ portalUrl: "http://localhost:4000", appId: "piki", redirectUri: callback, state: "s" })).toThrow("OAUTH_PORTAL_HTTPS_REQUIRED");
  });

  it("admite localhost HTTP solo para desarrollo", () => {
    const value = buildOAuthAuthorizationUrl({ portalUrl: "http://localhost:4000", appId: "piki", redirectUri: callback, state: "s", allowLocalhostHttp: true });
    expect(new URL(value).origin).toBe("http://localhost:4000");
  });
});
