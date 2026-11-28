import { hasPersistedCustomerOrderId } from "./checkoutSafety";

/** These records must come from the current, verified customer's orders response. */
export function hasVerifiedCustomerOrder(orders: unknown, verified: boolean): boolean {
  return verified && Array.isArray(orders) && orders.some(order =>
    order && typeof order === "object" && hasPersistedCustomerOrderId(order.id));
}

export function checkoutRecipient(name: string, phone: string): { name: string; phone: string } | null {
  const cleanName = name.trim();
  const cleanPhone = phone.trim();
  const digits = cleanPhone.replace(/\D/g, "");
  if (!cleanName || cleanName.length > 160 || /[\u0000-\u001f\u007f]/.test(cleanName)) return null;
  if (cleanPhone.length > 40 || !/^\+?[\d\s().-]+$/.test(cleanPhone) || digits.length < 7 || digits.length > 15) return null;
  // Spanish mobile numbers, including international +34/0034 notation.
  // International numbers retain the existing 7–15 digit contract.
  const national = digits.startsWith("0034") ? digits.slice(4) : digits.startsWith("34") && digits.length === 11 ? digits.slice(2) : digits;
  if ((!cleanPhone.startsWith("+") && !digits.startsWith("00")) || digits.startsWith("34") || digits.startsWith("0034")) {
    if (!/^[67]\d{8}$/.test(national)) return null;
  }
  return { name: cleanName, phone: cleanPhone };
}
