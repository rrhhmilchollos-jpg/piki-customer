export const RIDER_PRESENCE_OWNER_EMAIL = "administración@pikydelivery.com";
const PRESENCE_ENDPOINT = "/api/v1/internal/admin/riders/presence";

function normalizeOwnerEmail(value: string): string {
  return value.trim().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export type RiderPresenceEntry = {
  id: string;
  name: string;
  status: string;
  connectionState: "online" | "offline";
  shiftState: "started" | "scheduled" | "none";
  presenceState: "connected" | "gps_stale" | "missed_shift_start" | "offline_on_shift" | "scheduled" | "off_shift";
  alert: boolean;
  alertCode: string | null;
  lastLocationAt: string | null;
  gpsAgeSeconds: number | null;
  gpsState: "fresh" | "stale" | "missing";
  location: { coordinates?: unknown[] } | null;
  connection: {
    lastHeartbeatAt: string | null;
    heartbeatAgeSeconds: number | null;
    sessionStartedAt: string | null;
    connectedSecondsToday: number;
    connectedHoursToday: number;
  };
  slot: {
    id: string;
    date: string;
    startTime: string;
    endTime: string;
    zoneSlug: string;
    status: string;
    startedAt: string | null;
    stoppedAt: string | null;
  } | null;
};

export type RiderPresenceSnapshot = {
  refreshedAt: string;
  serverClock: unknown;
  thresholds: { freshGpsSeconds: number; missedStartGraceMinutes: number; connectionHeartbeatSeconds: number };
  summary: { total: number; connected: number; online: number; onShift: number; alerts: number };
  alerts: Array<{ riderId: string; riderName: string; code: string; detectedAt: string; message: string }>;
  riders: RiderPresenceEntry[];
};

export function isRiderPresenceOwner(user: { email?: string | null; role?: string | null } | null | undefined): boolean {
  return user?.role === "admin"
    && typeof user.email === "string"
    && normalizeOwnerEmail(user.email) === normalizeOwnerEmail(RIDER_PRESENCE_OWNER_EMAIL);
}

function apiOrigin(configured: string | undefined): string {
  if (!configured?.trim()) throw new Error("RIDER_PRESENCE_API_NOT_CONFIGURED");
  let parsed: URL;
  try { parsed = new URL(configured.trim()); }
  catch { throw new Error("RIDER_PRESENCE_API_INVALID"); }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.pathname !== "/" || parsed.search || parsed.hash) {
    throw new Error("RIDER_PRESENCE_API_INVALID");
  }
  return parsed.origin;
}

function parseSnapshot(value: unknown): RiderPresenceSnapshot {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("RIDER_PRESENCE_RESPONSE_INVALID");
  const body = value as Partial<RiderPresenceSnapshot>;
  if (typeof body.refreshedAt !== "string" || !body.summary || !Array.isArray(body.riders) || !Array.isArray(body.alerts)) {
    throw new Error("RIDER_PRESENCE_RESPONSE_INVALID");
  }
  return body as RiderPresenceSnapshot;
}

/** Fetches live rider data only from the central API, using a server-held secret. */
export async function fetchRiderPresence(
  fetchImpl: typeof fetch = fetch,
  configuredApiUrl = process.env.PIKI_API_URL,
  syncSecret = process.env.PIKI_CUSTOMER_SYNC_SECRET,
): Promise<RiderPresenceSnapshot> {
  const origin = apiOrigin(configuredApiUrl);
  if (!syncSecret?.trim()) throw new Error("RIDER_PRESENCE_SYNC_NOT_CONFIGURED");
  const response = await fetchImpl(`${origin}${PRESENCE_ENDPOINT}`, {
    method: "GET",
    headers: { "x-piki-customer-sync-secret": syncSecret.trim(), accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`RIDER_PRESENCE_UPSTREAM_${response.status}`);
  return parseSnapshot(await response.json());
}
