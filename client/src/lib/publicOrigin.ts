const PUBLIC_APP_ORIGIN = "https://pikidelivery.com";

/**
 * Returns an origin that can be shared outside the current runtime.
 * Capacitor Android and local development use localhost, which is not reachable
 * by a referred user, so those origins must use the canonical public domain.
 */
export function getShareableAppOrigin(currentOrigin?: string): string {
  const origin = (currentOrigin ?? (typeof window !== "undefined" ? window.location.origin : "")).replace(/\/$/, "");
  try {
    const url = new URL(origin);
    if (url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname === "[::1]" || url.hostname === "::1") {
      return PUBLIC_APP_ORIGIN;
    }
    return url.origin;
  } catch {
    return PUBLIC_APP_ORIGIN;
  }
}

export { PUBLIC_APP_ORIGIN };

export function buildReferralUrl(referralCode: string | null | undefined, currentOrigin?: string): string {
  if (!referralCode) return "";
  return `${getShareableAppOrigin(currentOrigin)}/?ref=${encodeURIComponent(referralCode)}`;
}

export function buildWhatsAppReferralUrl(referralUrl: string): string {
  const text = `Invita y gana 20 € en PIKI: si tu invitado completa su primer pedido entregado y pagado de al menos 15 € en productos, puedes recibir cuatro bonos de 5 € para tus próximas compras. Cada bono requiere al menos 15 € en productos y está sujeto a las condiciones y validaciones de PIKI. ${referralUrl}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
