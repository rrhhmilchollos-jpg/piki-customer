const CANONICAL_ORIGINS = new Set([
  "https://pikidelivery.com",
  "https://app.pikidelivery.com",
]);

function configuredOrigins(): Set<string> {
  const origins = new Set(CANONICAL_ORIGINS);
  for (const candidate of (process.env.CSRF_ALLOWED_ORIGINS ?? "").split(",")) {
    const value = candidate.trim();
    if (!value) continue;
    try {
      const parsed = new URL(value);
      if (parsed.origin === value && (parsed.protocol === "https:" || process.env.NODE_ENV !== "production")) {
        origins.add(parsed.origin);
      }
    } catch {
      // Ignore malformed entries; they must never broaden the allowlist.
    }
  }
  if (process.env.NODE_ENV !== "production") {
    origins.add("http://localhost:3000");
    origins.add("http://127.0.0.1:3000");
    origins.add("http://localhost:5173");
    origins.add("http://127.0.0.1:5173");
  }
  return origins;
}

export function isTrustedAppOrigin(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.origin === value && configuredOrigins().has(parsed.origin);
  } catch {
    return false;
  }
}

export function trustedCheckoutOrigin(value: string | string[] | undefined): string {
  if (value === "capacitor://localhost" || value === "ionic://localhost") {
    return "https://pikidelivery.com";
  }
  if (typeof value !== "string" || !isTrustedAppOrigin(value)) {
    throw new Error("ORIGIN_NOT_ALLOWED");
  }
  return value;
}

export function safeAppOrigin(value: string | string[] | undefined): string {
  if (typeof value === "string" && isTrustedAppOrigin(value)) return value;
  if (process.env.APP_URL) {
    try {
      const configuredOrigin = new URL(process.env.APP_URL).origin;
      if (isTrustedAppOrigin(configuredOrigin)) return configuredOrigin;
    } catch {
      // Keep the canonical origin when APP_URL is malformed.
    }
  }
  return "https://pikidelivery.com";
}
