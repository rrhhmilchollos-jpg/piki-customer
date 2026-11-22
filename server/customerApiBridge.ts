import { createHmac, randomUUID } from "node:crypto";

export type CustomerRegistrationSync = {
  sourceId: string;
  name: string;
  email: string;
  referralCode?: string | null;
  referredByCode?: string | null;
};

export type QuadrantRead = {
  zones: Array<{ slug: string; name: string; city?: string | null }>;
  riders: Array<{ id: string; name: string; riderCode: string; city: string; updatedAt: string | null; zoneSlugs: string[]; status: string; lifecycleStatus: string }>;
  shifts: Array<{ id: string; riderId: string; zoneSlug: string; date: string; startTime: string; endTime: string; maxConcurrentOrders: number; status: string }>;
};
type QuadrantBase = { operation: string; actorEmail: string; portalRole: string };
export type QuadrantOperation =
  | (QuadrantBase & { operation: "quadrant.read"; date: string })
  | (QuadrantBase & { operation: "shift.create"; riderId: string; zoneSlug: string; date: string; startTime: string; endTime: string; maxConcurrentOrders: 1 | 2; notes?: string })
  | (QuadrantBase & { operation: "shift.update"; shiftId: string; riderId: string; zoneSlug: string; date: string; startTime: string; endTime: string; maxConcurrentOrders: 1 | 2; notes?: string })
  | (QuadrantBase & { operation: "shift.cancel"; shiftId: string })
  | (QuadrantBase & { operation: "rider.coverage.update"; riderId: string; updatedAt: string; zoneSlugs: string[] });

export async function callCustomerQuadrant<T = unknown>(payload: QuadrantOperation): Promise<T> {
  const baseUrl = String(process.env.PIKI_API_URL || process.env.PUBLIC_API_URL || "").replace(/\/$/, "");
  const secret = String(process.env.PIKI_CUSTOMER_SYNC_SECRET || "");
  if (!baseUrl || !secret) throw new Error("Bridge del cuadrante no configurado: falta PIKI_API_URL/PUBLIC_API_URL o PIKI_CUSTOMER_SYNC_SECRET.");
  const body = JSON.stringify(payload);
  const timestamp = String(Date.now());
  const nonce = randomUUID();
  const signature = createHmac("sha256", secret).update(`${timestamp}.${nonce}.${body}`).digest("hex");
  let response: Response;
  try {
    response = await fetch(`${baseUrl}/api/v1/internal/fleet/quadrant`, { method: "POST", headers: { "content-type": "application/json", "x-piki-sync-timestamp": timestamp, "x-piki-sync-nonce": nonce, "x-piki-sync-signature": signature }, body, signal: AbortSignal.timeout(8000) });
  } catch (error) {
    throw new Error(`Bridge del cuadrante no disponible: ${error instanceof Error ? error.message : "error de conexión"}`);
  }
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Bridge del cuadrante rechazó la solicitud (HTTP ${response.status})${detail ? `: ${detail.slice(0, 240)}` : ""}`);
  }
  return await response.json() as T;
}

/** Best-effort bridge; only public profile fields are sent, never password material. */
export async function syncCustomerRegistration(input: CustomerRegistrationSync): Promise<boolean> {
  const baseUrl = String(process.env.PIKI_API_URL || process.env.PUBLIC_API_URL || "").replace(/\/$/, "");
  const secret = String(process.env.PIKI_CUSTOMER_SYNC_SECRET || "");
  if (!baseUrl || !secret) return false;
  const body = JSON.stringify({ sourceId: input.sourceId, name: input.name, email: input.email.trim().toLowerCase(), referralCode: input.referralCode ?? null, referredByCode: input.referredByCode ?? null });
  const timestamp = String(Date.now());
  const nonce = randomUUID();
  const signature = createHmac("sha256", secret).update(`${timestamp}.${nonce}.${body}`).digest("hex");
  try {
    const response = await fetch(`${baseUrl}/api/v1/internal/customer-sync`, { method: "POST", headers: { "content-type": "application/json", "x-piki-sync-timestamp": timestamp, "x-piki-sync-nonce": nonce, "x-piki-sync-signature": signature }, body, signal: AbortSignal.timeout(5000) });
    if (!response.ok) { console.warn(`[CustomerBridge] API sync failed with HTTP ${response.status}`); return false; }
    return true;
  } catch (error) { console.warn("[CustomerBridge] API sync unavailable", error instanceof Error ? error.message : "unknown error"); return false; }
}
