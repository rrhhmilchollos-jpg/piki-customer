function decodeVapidKey(value: string) {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  return Uint8Array.from(Array.from(raw).map((character) => character.charCodeAt(0)));
}

function keyAsBase64(value: ArrayBuffer | null) {
  if (!value) throw new Error("PUSH_KEY_MISSING");
  let binary = "";
  Array.from(new Uint8Array(value)).forEach((byte) => { binary += String.fromCharCode(byte); });
  return window.btoa(binary);
}

export async function enableAdminPush() {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) throw new Error("PUSH_UNSUPPORTED");
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("PUSH_PERMISSION_DENIED");

  const configResponse = await fetch("/api/v1/push/config", {
    credentials: "include",
    headers: { "x-piki-surface": "admin", Accept: "application/json" },
    cache: "no-store",
  });
  if (!configResponse.ok) throw new Error("PUSH_CONFIG_UNAVAILABLE");
  const config = await configResponse.json() as { enabled?: boolean; vapidPublicKey?: string };
  if (!config.enabled || !config.vapidPublicKey) throw new Error("PUSH_NOT_CONFIGURED");

  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.getSubscription()
    || await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: decodeVapidKey(config.vapidPublicKey) });
  const payload = subscription.toJSON();
  if (!payload.endpoint || !payload.keys?.p256dh || !payload.keys.auth) throw new Error("PUSH_SUBSCRIPTION_INVALID");

  const saveResponse = await fetch("/api/v1/push/subscriptions", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", "x-piki-surface": "admin", Accept: "application/json" },
    body: JSON.stringify({
      subscription: {
        endpoint: payload.endpoint,
        expirationTime: payload.expirationTime ?? null,
        keys: { p256dh: payload.keys.p256dh, auth: payload.keys.auth },
      },
    }),
  });
  if (!saveResponse.ok) throw new Error((await saveResponse.json().catch(() => ({})) as { error?: string }).error || "PUSH_SUBSCRIPTION_SAVE_FAILED");
  return subscription;
}
