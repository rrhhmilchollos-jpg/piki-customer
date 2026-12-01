/**
 * PIKI Club client.
 *
 * Everything the Cliente app needs to talk to the loyalty endpoints: the
 * wallet, the post-order wheel, the streak/badge panel and the PIKI Pass.
 * The session travels exactly like the rest of the Cliente app: cookies plus
 * the `X-PIKI-Session` header that the native shell stores in localStorage.
 */

export type WheelPrizeKind = "free_order" | "credit" | "free_delivery" | "coupon" | "challenge" | "none";

export type WheelState = {
  canSpin: boolean;
  eligibleOrders: number;
  requiredOrders: number;
  order: { id: string; publicCode: string; subtotalCents: number; deliveredAt: string | null } | null;
  prizes: Array<{ kind: WheelPrizeKind; weight: number; label: string }>;
  creditsCents: number;
  creditsExpiresAt: string | null;
};

export type Coupon = { id: string; label: string; percent: number; maxDiscount: number; minSubtotal: number; expiresAt: string; amount?: number; code?: string };
export type ShareChallenge = { id: string; token: string; prizeLabel: string; rewardCents: number; invitesRequired: number; invitesDone: number; expiresAt: string; shareUrl: string };
export type SpinResult = {
  success: boolean;
  rewardType: WheelPrizeKind;
  rewardLabel: string;
  amount: number;
  message: string;
  newBalance: number;
  expiresInHours: number;
  coupon?: Coupon | null;
  challenge?: ShareChallenge | null;
};

export type Badge = { badgeSlug: string; awardedAt: string; sourceOrderId?: string | null };

export type Engagement = {
  streak: { currentStreak: number; longestStreak: number; completedOrders: number; weekendStreak?: number; uniqueRestaurants?: number; nightOrders?: number };
  badges: Badge[];
  pass: any;
  savings: { savedOnDeliveryCents: number; orders: number; savedOnDelivery: number };
  coupons?: Coupon[];
  challenges?: ShareChallenge[];
};

export type PassPayload = {
  active: boolean;
  status: string;
  plan: "monthly" | "annual" | null;
  expiresAt: string | null;
  trialEndsAt: string | null;
  cancelAtPeriodEnd: boolean;
  priceCents: number;
  freeDeliveryMinSubtotalCents: number;
  savings: { grossSavedCents: number; subscriptionPaidCents: number; netSavedCents: number; orders: number };
  plans: Array<{ plan: "monthly" | "annual"; label: string; amountCents: number; interval: string; trialDays: number }>;
};

function sessionHeaders(extra: Record<string, string> = {}) {
  const headers = new Headers(extra);
  try {
    const token = localStorage.getItem("piki-customer-session");
    if (token) headers.set("X-PIKI-Session", token);
  } catch {
    // Private mode: cookies still carry the session.
  }
  return headers;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(path, { credentials: "include", ...init, headers: sessionHeaders((init.headers as Record<string, string>) || {}) });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(String((body as any)?.error || "PIKI_CLUB_REQUEST_FAILED"));
    (error as any).status = response.status;
    (error as any).payload = body;
    throw error;
  }
  return body as T;
}

export function fetchWheelState() {
  return request<WheelState>("/api/v1/customer/wheel");
}

export function spinWheel(orderId: string) {
  return request<SpinResult>(`/api/v1/orders/${encodeURIComponent(orderId)}/spin`, { method: "POST", headers: { "Content-Type": "application/json" } });
}

export function fetchCredits() {
  return request<{ creditsCents: number; credits: number; expiresAt: string | null; expired: boolean }>("/api/v1/customer/credits");
}

export function fetchCoupons() {
  return request<{ coupons: Coupon[] }>("/api/v1/customer/coupons");
}

export function fetchShareChallenges() {
  return request<{ challenges: ShareChallenge[] }>("/api/v1/customer/share-challenges");
}

export function registerShareVisit(token: string) {
  return request<{ counted: boolean; invitesDone: number; invitesRequired: number; completed: boolean; rewardCents: number }>(`/api/v1/share/${encodeURIComponent(token)}/visit`, { method: "POST", headers: { "Content-Type": "application/json" } });
}

export function claimShareChallenge(id: string) {
  return request<{ claimed: boolean; rewardCents: number }>(`/api/v1/customer/share-challenges/${encodeURIComponent(id)}/claim`, { method: "POST", headers: { "Content-Type": "application/json" } });
}

export function fetchEngagement() {
  return request<Engagement>("/api/v1/customer/engagement");
}

export function fetchPass() {
  return request<PassPayload>("/api/v1/customer/pass");
}

export function startPassCheckout(plan: "monthly" | "annual", mode: "subscription" | "one_off" = "subscription") {
  return request<{ checkoutUrl: string; sessionId: string }>("/api/v1/customer/pass/checkout", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ plan, mode, origin: window.location.origin }),
  });
}

export function openPassPortal() {
  return request<{ url: string }>("/api/v1/customer/pass/portal", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ origin: window.location.origin }),
  });
}

export const BADGE_CATALOG: Record<string, { name: string; description: string; emoji: string }> = {
  "first-order": { name: "Primer pedido", description: "Tu primera entrega PIKI.", emoji: "🌱" },
  "five-orders": { name: "Cliente habitual", description: "Cinco pedidos completados.", emoji: "⭐" },
  "streak-3": { name: "Racha de 3", description: "Tres días seguidos pidiendo.", emoji: "🔥" },
  "streak-7": { name: "Racha de 7", description: "Una semana entera sin fallar.", emoji: "🏆" },
  "explorador-local": { name: "Explorador Local", description: "Cinco restaurantes distintos.", emoji: "🧭" },
  noctambulo: { name: "Noctámbulo", description: "Tres pedidos después de las 22:00.", emoji: "🌙" },
  "piki-lover": { name: "PIKI Lover", description: "Cuatro fines de semana seguidos.", emoji: "💛" },
};

export function formatEuros(cents: number) {
  return `${(Math.max(0, Number(cents || 0)) / 100).toFixed(2).replace(".", ",")} €`;
}

/** Remaining time in a compact, human format for the 48-hour wallet. */
export function remainingLabel(expiresAt: string | null, now = Date.now()) {
  if (!expiresAt) return "";
  const diff = new Date(expiresAt).getTime() - now;
  if (Number.isNaN(diff) || diff <= 0) return "caducado";
  const hours = Math.floor(diff / 3_600_000);
  const minutes = Math.floor((diff % 3_600_000) / 60_000);
  return hours >= 1 ? `${hours} h ${minutes} min` : `${minutes} min`;
}

/**
 * Dependency-free confetti. It paints on a throwaway canvas above the wheel and
 * removes itself, so no animation library is added to the bundle for one
 * celebration.
 */
export function launchConfetti(host: HTMLElement | null, durationMs = 2_600) {
  if (!host || typeof window === "undefined") return () => undefined;
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:2147483000";
  document.body.appendChild(canvas);
  const context = canvas.getContext("2d");
  if (!context) {
    canvas.remove();
    return () => undefined;
  }
  const ratio = window.devicePixelRatio || 1;
  const resize = () => {
    canvas.width = window.innerWidth * ratio;
    canvas.height = window.innerHeight * ratio;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
  };
  resize();
  window.addEventListener("resize", resize);
  const colors = ["#FFD72E", "#16856f", "#FF8A3D", "#F4E9D8", "#171715"];
  const rect = host.getBoundingClientRect();
  const originX = rect.left + rect.width / 2;
  const originY = rect.top + rect.height / 2;
  const pieces = Array.from({ length: 140 }, () => {
    const angle = Math.random() * Math.PI * 2;
    const speed = 4 + Math.random() * 9;
    return {
      x: originX,
      y: originY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 3,
      size: 4 + Math.random() * 7,
      rotation: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 0.35,
      color: colors[Math.floor(Math.random() * colors.length)],
      life: 1,
    };
  });
  const startedAt = performance.now();
  let frame = 0;
  const tick = () => {
    const elapsed = performance.now() - startedAt;
    context.clearRect(0, 0, window.innerWidth, window.innerHeight);
    for (const piece of pieces) {
      piece.vy += 0.22;
      piece.vx *= 0.995;
      piece.x += piece.vx;
      piece.y += piece.vy;
      piece.rotation += piece.spin;
      piece.life = Math.max(0, 1 - elapsed / durationMs);
      context.save();
      context.translate(piece.x, piece.y);
      context.rotate(piece.rotation);
      context.globalAlpha = piece.life;
      context.fillStyle = piece.color;
      context.fillRect(-piece.size / 2, -piece.size / 2, piece.size, piece.size * 0.6);
      context.restore();
    }
    if (elapsed < durationMs) frame = window.requestAnimationFrame(tick);
    else cleanup();
  };
  const cleanup = () => {
    window.cancelAnimationFrame(frame);
    window.removeEventListener("resize", resize);
    canvas.remove();
  };
  frame = window.requestAnimationFrame(tick);
  return cleanup;
}
