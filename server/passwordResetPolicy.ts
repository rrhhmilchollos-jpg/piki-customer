export const PASSWORD_RESET_TTL_MINUTES = 5;
export const PASSWORD_RESET_TTL_MS = PASSWORD_RESET_TTL_MINUTES * 60 * 1000;

export function passwordResetExpiry(now = Date.now()) {
  return new Date(now + PASSWORD_RESET_TTL_MS);
}
