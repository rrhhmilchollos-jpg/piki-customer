import { createHmac } from "node:crypto";

export type CustomerRegistrationSync = {
  sourceId: string;
  name: string;
  email: string;
  referralCode?: string | null;
  referredByCode?: string | null;
};

/**
 * Best-effort bridge from the Customer MySQL account to the central API/Admin
 * account directory. Only public profile fields are sent; password material is
 * deliberately never included in this request.
 */
export async function syncCustomerRegistration(input: CustomerRegistrationSync): Promise<boolean> {
  const baseUrl = String(process.env.PIKI_API_URL || process.env.PUBLIC_API_URL || "").replace(/\/$/, "");
  const secret = String(process.env.PIKI_CUSTOMER_SYNC_SECRET || "");
  if (!baseUrl || !secret) return false;

  const body = JSON.stringify({
    sourceId: input.sourceId,
    name: input.name,
    email: input.email.trim().toLowerCase(),
    referralCode: input.referralCode ?? null,
    referredByCode: input.referredByCode ?? null,
  });
  const timestamp = String(Date.now());
  const signature = createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");

  try {
    const response = await fetch(`${baseUrl}/api/v1/internal/customer-sync`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-piki-sync-timestamp": timestamp,
        "x-piki-sync-signature": signature,
      },
      body,
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) {
      console.warn(`[CustomerBridge] API sync failed with HTTP ${response.status}`);
      return false;
    }
    return true;
  } catch (error) {
    console.warn("[CustomerBridge] API sync unavailable", error instanceof Error ? error.message : "unknown error");
    return false;
  }
}
