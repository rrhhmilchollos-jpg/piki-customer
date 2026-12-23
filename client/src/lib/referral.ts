import { identitySafeFetch, type CustomerIdentitySession } from "./customerIdentitySession";
import { customerSessionHeaders } from "./customerSessionHeaders";

const REFERRAL_KEY = "piki_referral_code";
const REFERRAL_PATTERN = /^[A-Za-z0-9_-]{4,32}$/;

export function normalizeReferralCode(value: string): string | null {
  const code = value.trim();
  const normalized = /^[A-Fa-f0-9]{6}$/.test(code) ? `PIKI-${code}` : code;
  return REFERRAL_PATTERN.test(normalized) ? normalized.toUpperCase() : null;
}

export function storeReferralCode(value: string): string | null {
  const code = normalizeReferralCode(value);
  if (!code) return null;
  try { localStorage.setItem(REFERRAL_KEY, code); } catch { /* Storage may be disabled. */ }
  return code;
}

export function captureReferralFromUrl(): string | null {
  if (typeof window === "undefined") return null;
  const code = new URLSearchParams(window.location.search).get("ref");
  return code ? storeReferralCode(code) : null;
}

export function getStoredReferralCode(): string | null {
  try {
    const code = localStorage.getItem(REFERRAL_KEY);
    return code ? normalizeReferralCode(code) : null;
  } catch { return null; }
}

/** Read the landing URL before AccountHub's first render, not in a parent effect. */
export function initialReferralCode(): string {
  return captureReferralFromUrl() || getStoredReferralCode() || "";
}

export function clearStoredReferralCode(expectedCode?: string): void {
  if (expectedCode && getStoredReferralCode() !== expectedCode) return;
  try { localStorage.removeItem(REFERRAL_KEY); } catch { /* Storage may be disabled. */ }
}

/** Only called after a fresh auth.me ACK; auth mutations may still be pending. */
export async function claimCustomerReferral(session: CustomerIdentitySession, value: string, scope: number): Promise<void> {
  const code = normalizeReferralCode(value);
  if (!code || !session.sameRequest(scope)) throw new Error("No se pudo verificar la invitación con la sesión actual.");
  const response = await identitySafeFetch(session, "/api/v1/customer/referrals/claim", {
    method: "POST",
    headers: customerSessionHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ code }),
  });
  const body = await response.json();
  if (!session.sameRequest(scope)) throw new Error("La sesión ha cambiado. No se ha confirmado la invitación.");
  if (!response.ok) {
    const messages: Record<string, string> = {
      AUTH_REQUIRED: "Vuelve a iniciar sesión para confirmar tu invitación.",
      INVALID_REFERRAL_CODE: "El código de invitación no es válido para esta cuenta.",
      REFERRAL_ALREADY_CLAIMED: "Esta cuenta ya tiene una invitación registrada; no se ha añadido otra.",
      REFERRAL_SUSPECTED: "No se pudo aceptar la invitación tras la validación de PIKI.",
      INVITER_REWARD_LIMIT_REACHED: "Esta invitación ya ha alcanzado el límite de la campaña.",
    };
    throw new Error(messages[body?.error] || "No se pudo confirmar la invitación. Conservamos el código para reintentar al acceder.");
  }
  if (response.status !== 201 || body?.referral?.status !== "pending" || body.referral.referralCode !== code || !body.referral._id) {
    throw new Error("PIKI no ha confirmado la invitación. Conservamos el código para reintentar al acceder.");
  }
  clearStoredReferralCode(code);
}
