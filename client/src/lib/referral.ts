const REFERRAL_KEY = "piki_referral_code";
const REFERRAL_PATTERN = /^[A-Za-z0-9_-]{4,32}$/;

export function captureReferralFromUrl(): void {
  if (typeof window === "undefined") return;
  const code = new URLSearchParams(window.location.search).get("ref");
  if (!code || !REFERRAL_PATTERN.test(code)) return;
  try { localStorage.setItem(REFERRAL_KEY, code.toUpperCase()); } catch { /* Storage may be disabled. */ }
}

export function getStoredReferralCode(): string | null {
  try {
    const code = localStorage.getItem(REFERRAL_KEY);
    if (!code) return null;
    const normalized = /^[A-Fa-f0-9]{6}$/.test(code) ? `PIKI-${code}` : code;
    return REFERRAL_PATTERN.test(normalized) ? normalized.toUpperCase() : null;
  } catch { return null; }
}

export function clearStoredReferralCode(): void {
  try { localStorage.removeItem(REFERRAL_KEY); } catch { /* Storage may be disabled. */ }
}
