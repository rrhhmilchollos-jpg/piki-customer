import { Capacitor } from "@capacitor/core";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { PIKI_RELEASE } from "./release-meta";
import {
  canApplyPwaUpdate,
  isValidReleasePolicy,
  type ReleasePolicy,
} from "./pikiReleasePolicy";
import {
  apiRequiresPikiSecurityUpdate,
  canNavigateToPikiTarget,
  fetchPikiStaticRelease,
  getPikiWebTarget,
  markPikiTargetNavigation,
  pikiTargetNavigationUrl,
  shouldCheckPikiVersion,
  waitForPikiControllerChange,
  waitForPikiWaitingWorker,
  type PikiPwaTarget,
} from "./pikiPwaUpdate";
import { shouldShowPushConsent } from "./pushConsentPolicy";
import { nativePushSupported, syncNativeCustomerPush } from "./nativePush";

type GateState = "checking" | "ready" | "available" | "required" | "error";
type WorkerActivation = {
  activated: boolean;
  controllerChanged: boolean;
  hadController: boolean;
};

const apiOrigin = (
  import.meta.env.VITE_API_URL ?? "https://api.pikidelivery.com"
).replace(/\/$/, "");
const apiHost = new URL(apiOrigin, window.location.origin).origin;
const requestTimeoutMs = 15_000;

function isInstalledAndroidApp(): boolean {
  const standalone =
    window.matchMedia?.("(display-mode: standalone)").matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
  return (
    /Android/i.test(navigator.userAgent) &&
    (standalone || document.referrer.startsWith("android-app://"))
  );
}

async function registerWorker(): Promise<ServiceWorkerRegistration | null> {
  if (Capacitor.isNativePlatform() || !("serviceWorker" in navigator))
    return null;
  try {
    const registration = await navigator.serviceWorker.register("/sw.js", {
      updateViaCache: "none",
    });
    try {
      await registration.update();
    } catch {
      /* Un SW antiguo o una red móvil no debe bloquear la app. */
    }
    return registration;
  } catch {
    // La aplicación sigue funcionando aunque Android tarde en actualizar el SW.
    return null;
  }
}

async function waitForWaitingWorker(
  registration: ServiceWorkerRegistration
): Promise<ServiceWorker | null> {
  if (registration.waiting) return registration.waiting;
  try {
    await registration.update();
  } catch {
    return null;
  }
  if (registration.waiting) return registration.waiting;
  return await new Promise<ServiceWorker | null>(resolve => {
    let timer = 0;
    let installing: ServiceWorker | null = null;
    const finish = (worker: ServiceWorker | null) => {
      window.clearTimeout(timer);
      installing?.removeEventListener("statechange", onStateChange);
      registration.removeEventListener("updatefound", onUpdateFound);
      resolve(worker);
    };
    const onStateChange = () => {
      if (!installing) return;
      if (installing.state === "installed")
        finish(registration.waiting ?? null);
      if (installing.state === "redundant") finish(null);
    };
    const onUpdateFound = () => {
      installing = registration.installing;
      installing?.addEventListener("statechange", onStateChange);
      onStateChange();
    };
    timer = window.setTimeout(() => finish(null), 8_000);
    registration.addEventListener("updatefound", onUpdateFound);
    onUpdateFound();
  });
}

async function activateUpdatedWorker(
  registration: ServiceWorkerRegistration | null
): Promise<WorkerActivation> {
  if (!registration || !("serviceWorker" in navigator))
    return { activated: false, controllerChanged: false, hadController: false };
  const waiting = await waitForWaitingWorker(registration);
  if (!waiting)
    return {
      activated: false,
      controllerChanged: false,
      hadController: Boolean(navigator.serviceWorker.controller),
    };
  const previousController = navigator.serviceWorker.controller;
  return await new Promise<WorkerActivation>(resolve => {
    let settled = false;
    const finish = (controllerChanged: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      navigator.serviceWorker.removeEventListener(
        "controllerchange",
        onControllerChange
      );
      resolve({
        activated: controllerChanged,
        controllerChanged,
        hadController: Boolean(previousController),
      });
    };
    const onControllerChange = () =>
      finish(navigator.serviceWorker.controller !== previousController);
    const timeout = window.setTimeout(() => finish(false), 4_000);
    navigator.serviceWorker.addEventListener(
      "controllerchange",
      onControllerChange
    );
    waiting.postMessage({ type: "SKIP_WAITING" });
  });
}

export function installPikiReleaseHeaders(): void {
  const state = window as unknown as { __pikiReleaseFetchInstalled?: boolean };
  if (state.__pikiReleaseFetchInstalled) return;
  state.__pikiReleaseFetchInstalled = true;
  const nativeFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(
      typeof input === "string" || input instanceof URL ? input : input.url,
      window.location.origin
    );
    if (url.origin !== apiHost) return nativeFetch(input, init);
    const headers = new Headers(
      input instanceof Request ? input.headers : undefined
    );
    new Headers(init?.headers).forEach((value, key) => headers.set(key, value));
    headers.set("X-PIKI-Surface", PIKI_RELEASE.surface);
    headers.set("X-PIKI-Client-Version", PIKI_RELEASE.version);
    headers.set("X-PIKI-Client-Build", PIKI_RELEASE.buildId);
    if (Capacitor.isNativePlatform())
      headers.set("X-PIKI-Native-Container", "capacitor");
    if (input instanceof Request)
      return nativeFetch(new Request(input, { ...init, headers }));
    return nativeFetch(input, { ...init, headers });
  };
}

async function fetchPolicy(): Promise<ReleasePolicy> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), requestTimeoutMs);
  try {
    const query = new URLSearchParams({
      surface: PIKI_RELEASE.surface,
      clientVersion: PIKI_RELEASE.version,
      clientBuildId: PIKI_RELEASE.buildId,
    });
    const response = await fetch(`${apiOrigin}/api/v1/app-version?${query}`, {
      cache: "no-store",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`VERSION_CHECK_${response.status}`);
    return (await response.json()) as ReleasePolicy;
  } finally {
    window.clearTimeout(timeout);
  }
}

function base64UrlToUint8Array(value: string): Uint8Array {
  const padded = value
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(value.length / 4) * 4, "=");
  return Uint8Array.from(atob(padded), character => character.charCodeAt(0));
}

function storedEmployeeToken(): string | null {
  const key = `piki-${location.hostname}-api-token`;
  return sessionStorage.getItem(key) || localStorage.getItem(key);
}

function readPushPreference(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writePushPreference(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* El registro remoto sigue siendo la fuente de verdad. */
  }
}

function clearPushPreference(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    /* No debe sacar la aplicación si la caché del WebView no está disponible. */
  }
}

async function syncPushSubscription(
  showNotification: boolean
): Promise<string> {
  if (nativePushSupported()) return syncNativeCustomerPush(showNotification);
  if (
    !("serviceWorker" in navigator) ||
    !("PushManager" in window) ||
    !("Notification" in window)
  )
    throw new Error("Este navegador no admite notificaciones push.");
  const config = await fetch(`${apiOrigin}/api/v1/push/config`, {
    cache: "no-store",
    headers: { Accept: "application/json" },
  }).then(async response => {
    if (!response.ok)
      throw new Error("La configuración de avisos no está disponible.");
    return (await response.json()) as {
      enabled?: boolean;
      vapidPublicKey?: string;
    };
  });
  if (!config.enabled || !config.vapidPublicKey)
    throw new Error("Los avisos todavía no están habilitados.");
  const permission = showNotification
    ? await Notification.requestPermission()
    : Notification.permission;
  if (permission !== "granted")
    throw new Error("No se concedió permiso para mostrar avisos.");
  const registration = await navigator.serviceWorker.ready;
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: base64UrlToUint8Array(config.vapidPublicKey)
        .buffer as ArrayBuffer,
    }));
  const token = storedEmployeeToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-PIKI-Surface": PIKI_RELEASE.surface,
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${apiOrigin}/api/v1/push/subscriptions`, {
    method: "POST",
    credentials: "include",
    headers,
    body: JSON.stringify({ subscription: subscription.toJSON() }),
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as {
      error?: string;
    };
    throw new Error(
      body.error === "AUTHENTICATION_REQUIRED"
        ? "Inicia sesión antes de activar avisos."
        : body.error || "No se pudo guardar el dispositivo."
    );
  }
  return "Avisos activados correctamente.";
}

function PushConsentControl() {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [authEpoch, setAuthEpoch] = useState(0);
  const [supported] = useState(
    () =>
      nativePushSupported() ||
      ("serviceWorker" in navigator &&
        "PushManager" in window &&
        "Notification" in window)
  );
  const [visible, setVisible] = useState(false);
  const customerSurface: boolean = String(PIKI_RELEASE.surface) === "customer";
  const nativePush = nativePushSupported();
  const nativePreferenceKey = `piki-native-push-${PIKI_RELEASE.surface}-enabled`;
  const nativePendingKey = `piki-native-push-${PIKI_RELEASE.surface}-pending`;
  useEffect(() => {
    const wake = () => setAuthEpoch(value => value + 1);
    window.addEventListener("piki-authenticated", wake);
    return () => window.removeEventListener("piki-authenticated", wake);
  }, []);
  useEffect(() => {
    if (!nativePush) return;
    const showNativePushError = (event: Event) => {
      const message = (event as CustomEvent<{ message?: unknown }>).detail
        ?.message;
      setMessage(
        typeof message === "string" && message.trim()
          ? message
          : "No se pudieron activar los avisos."
      );
      setVisible(true);
    };
    window.addEventListener("piki:native-push-error", showNativePushError);
    return () =>
      window.removeEventListener("piki:native-push-error", showNativePushError);
  }, [nativePush]);
  useEffect(() => {
    let cancelled = false;
    const showPushError = (error: unknown) => {
      if (cancelled) return;
      setMessage(
        error instanceof Error
          ? error.message
          : "No se pudieron activar los avisos."
      );
      setVisible(true);
    };
    if (!supported)
      return () => {
        cancelled = true;
      };
    if (customerSurface && authEpoch === 0) {
      void fetch(`${apiOrigin}/api/trpc/auth.me`, { credentials: "include" })
        .then(async response => {
          if (!response.ok) return null;
          const payload = (await response.json()) as {
            result?: { data?: { json?: unknown } };
          };
          return payload.result?.data?.json ?? null;
        })
        .then(user => {
          if (!cancelled && user) setAuthEpoch(1);
        })
        .catch(() => undefined);
      setVisible(false);
      return () => {
        cancelled = true;
      };
    }
    const authenticated = customerSurface
      ? authEpoch > 0
      : Boolean(storedEmployeeToken());
    if (nativePush) {
      const alreadyEnabled = readPushPreference(nativePreferenceKey) === "true";
      const pendingRequest = readPushPreference(nativePendingKey) === "true";
      setVisible(authenticated && !alreadyEnabled);
      if (authenticated && (alreadyEnabled || pendingRequest))
        void syncPushSubscription(false)
          .then(() => {
            if (cancelled) return;
            writePushPreference(nativePreferenceKey, "true");
            clearPushPreference(nativePendingKey);
            setVisible(false);
          })
          .catch(error => {
            if (cancelled) return;
            clearPushPreference(nativePreferenceKey);
            if (pendingRequest) clearPushPreference(nativePendingKey);
            showPushError(error);
            console.warn("No se pudo resincronizar FCM.");
          });
      return () => {
        cancelled = true;
      };
    }
    const permission =
      "Notification" in window ? Notification.permission : "default";
    if (!shouldShowPushConsent({ supported, authenticated, permission })) {
      setVisible(false);
      if (authenticated && permission === "granted")
        void syncPushSubscription(false).catch(error => {
          showPushError(error);
          console.warn("No se pudo sincronizar la suscripción de avisos.");
        });
      return () => {
        cancelled = true;
      };
    }
    setVisible(true);
    return () => {
      cancelled = true;
    };
  }, [authEpoch, customerSurface, nativePush, supported]);
  const enable = useCallback(async () => {
    setBusy(true);
    setMessage("");
    try {
      if (nativePush) writePushPreference(nativePendingKey, "true");
      await syncPushSubscription(true);
      if (nativePush) {
        writePushPreference(nativePreferenceKey, "true");
        clearPushPreference(nativePendingKey);
      }
      setMessage("");
      setVisible(false);
    } catch (error) {
      if (nativePush) {
        clearPushPreference(nativePendingKey);
      }
      // Todo rechazo, incluidos permiso denegado, preflight, registro o timeout,
      // se convierte en una explicación visible y recuperable; nunca navega la app.
      setMessage(
        error instanceof Error
          ? error.message
          : "No se pudieron activar los avisos."
      );
      setVisible(true);
    } finally {
      setBusy(false);
    }
  }, [nativePendingKey, nativePreferenceKey, nativePush]);
  useEffect(() => {
    if (!supported || nativePush) return;
    const listener = (event: MessageEvent) => {
      if (
        event.data?.type === "PIKI_PUSH_SUBSCRIPTION_CHANGED" &&
        Notification.permission === "granted" &&
        (!customerSurface || authEpoch > 0)
      )
        void syncPushSubscription(false).catch(error => {
          console.warn(
            "No se pudo resincronizar la suscripción de avisos.",
            error
          );
          setMessage("");
          setVisible(false);
        });
    };
    navigator.serviceWorker.addEventListener("message", listener);
    return () =>
      navigator.serviceWorker.removeEventListener("message", listener);
  }, [supported, customerSurface, authEpoch, nativePush]);
  if (!supported || !visible) return null;
  return (
    <aside
      aria-live="polite"
      style={{
        position: "fixed",
        right: "16px",
        bottom: "16px",
        zIndex: 9999,
        maxWidth: "320px",
        padding: "12px",
        borderRadius: "12px",
        background: "#111827",
        color: "white",
        boxShadow: "0 10px 30px rgba(0,0,0,.25)",
      }}
    >
      <button
        type="button"
        onClick={() => setVisible(false)}
        aria-label="Cerrar aviso de PIKI"
        style={{
          float: "right",
          border: 0,
          background: "transparent",
          color: "white",
          fontSize: "20px",
          lineHeight: 1,
          cursor: "pointer",
        }}
      >
        ×
      </button>
      <strong style={{ display: "block", marginBottom: "6px" }}>
        Avisos de PIKI
      </strong>
      <p style={{ fontSize: "13px", margin: "0 24px 10px 0" }}>
        Activa notificaciones para recibir avisos operativos y de pedidos en
        este dispositivo.
      </p>
      <button
        type="button"
        onClick={() => void enable()}
        disabled={busy}
        style={{
          padding: "8px 10px",
          borderRadius: "8px",
          border: 0,
          fontWeight: 700,
          cursor: "pointer",
        }}
      >
        {busy ? "Activando…" : "Activar avisos"}
      </button>
      {message && (
        <p style={{ fontSize: "12px", margin: "8px 0 0" }}>{message}</p>
      )}
    </aside>
  );
}

export function PikiReleaseGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<GateState>("checking");
  const [requiredVersion, setRequiredVersion] = useState("");
  const [detail, setDetail] = useState("");
  const [updating, setUpdating] = useState(false);
  const [deferredUpdate, setDeferredUpdate] = useState(false);
  const [nativeSecurityUpdate, setNativeSecurityUpdate] = useState(false);
  const sensitiveActivityRef = useRef(false);
  const targetRef = useRef<PikiPwaTarget | null>(null);
  const registrationRef = useRef<Promise<ServiceWorkerRegistration | null> | null>(null);
  const checkInFlightRef = useRef<Promise<void> | null>(null);
  const lastCheckAtRef = useRef(0);
  const activationRequestedRef = useRef(false);

  const isSafeToReload = useCallback(() => ({
    online: navigator.onLine,
    visible: document.visibilityState === "visible",
    hasSensitiveActivity: sensitiveActivityRef.current || Boolean(document.querySelector("[data-piki-sensitive-activity='true'], form :focus, input:focus, textarea:focus, select:focus, [contenteditable='true']:focus")),
  }), []);

  const getRegistration = useCallback(async () => {
    if (!registrationRef.current) registrationRef.current = registerWorker();
    const registration = await registrationRef.current;
    if (!registration) registrationRef.current = null;
    return registration;
  }, []);

  const navigateToTarget = useCallback((target: PikiPwaTarget | null, manualRetry = false) => {
    if (!canApplyPwaUpdate(isSafeToReload())) {
      setDeferredUpdate(true);
      setDetail("Termina el formulario o la acción en curso antes de cargar la nueva versión PWA.");
      return false;
    }
    if (!canNavigateToPikiTarget({ target, current: PIKI_RELEASE, online: navigator.onLine, safe: true, storage: sessionStorage, manualRetry })) {
      setUpdating(false);
      setDetail(target ? "Este build ya se intentó cargar. Vuelve a intentarlo manualmente cuando termine el despliegue." : "No se ha confirmado un build web nuevo.");
      return false;
    }
    markPikiTargetNavigation(sessionStorage, PIKI_RELEASE.surface, target!.buildId);
    window.location.replace(pikiTargetNavigationUrl(window.location.href, target!.buildId));
    return true;
  }, [isSafeToReload]);

  const check = useCallback(async (reason: "initial" | "focus" | "visible" | "interval" | "manual") => {
    if (!shouldCheckPikiVersion({ now: Date.now(), lastCheckedAt: lastCheckAtRef.current, visible: document.visibilityState === "visible", reason, needsDeferredActivation: deferredUpdate })) return;
    if (checkInFlightRef.current) return checkInFlightRef.current;
    const work = (async () => {
      lastCheckAtRef.current = Date.now();
      try {
        const policy = await fetchPolicy();
        if (!isValidReleasePolicy(policy, PIKI_RELEASE.surface)) throw new Error("La política de versión no es válida.");
        const securityRequired = apiRequiresPikiSecurityUpdate(policy, PIKI_RELEASE);
        const label = `${String(policy.version || policy.minimumVersion)} · ${String(policy.buildId || "")}`;
        if (Capacitor.isNativePlatform()) {
          targetRef.current = null;
          setNativeSecurityUpdate(securityRequired);
          setRequiredVersion(label);
          setState(securityRequired ? "required" : "ready");
          return;
        }
        const release = await fetchPikiStaticRelease(window.fetch.bind(window), window.location.origin, PIKI_RELEASE.surface);
        const target = getPikiWebTarget(release, PIKI_RELEASE);
        targetRef.current = target;
        setNativeSecurityUpdate(false);
        setRequiredVersion(target ? `${target.version} · ${target.buildId}` : label);
        if (securityRequired) {
          if (!canApplyPwaUpdate(isSafeToReload())) { setDeferredUpdate(true); setState("ready"); }
          else setState("required");
        } else if (target) {
          setDeferredUpdate(false);
          setState("available");
          void getRegistration();
        } else {
          setDeferredUpdate(false);
          setDetail("");
          setState("ready");
        }
      } catch (error) {
        setDetail(error instanceof Error ? error.message : "No se pudo comprobar la versión.");
        setState("error");
      }
    })();
    checkInFlightRef.current = work;
    try { await work; } finally { checkInFlightRef.current = null; }
  }, [deferredUpdate, getRegistration, isSafeToReload]);

  useEffect(() => {
    installPikiReleaseHeaders();
    void check("initial");
    const onFocus = () => void check("focus");
    const onVisible = () => { if (document.visibilityState === "visible") void check("visible"); };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    const timer = window.setInterval(() => void check("interval"), 5 * 60_000);
    return () => { window.removeEventListener("focus", onFocus); document.removeEventListener("visibilitychange", onVisible); window.clearInterval(timer); };
  }, [check]);

  const update = useCallback(async () => {
    if (Capacitor.isNativePlatform() || updating) return;
    const target = targetRef.current;
    if (!target) { setDetail("No se ha confirmado una nueva versión web para esta superficie."); return; }
    if (!canApplyPwaUpdate(isSafeToReload())) { setDeferredUpdate(true); setDetail("Termina el formulario o la acción en curso antes de actualizar la PWA."); return; }
    setUpdating(true); setDetail("");
    try {
      const registration = await getRegistration();
      if (!registration) throw new Error("Este navegador no puede iniciar la actualización PWA.");
      await Promise.race([registration.update().catch(() => undefined), new Promise<void>((resolve) => window.setTimeout(resolve, 10_000))]);
      const waiting = await waitForPikiWaitingWorker(registration, 10_000);
      if (!waiting) { navigateToTarget(target, true); return; }
      activationRequestedRef.current = true;
      const previous = navigator.serviceWorker.controller;
      const changed = waitForPikiControllerChange(navigator.serviceWorker, previous, 10_000);
      waiting.postMessage({ type: "SKIP_WAITING" });
      if (await changed) navigateToTarget(target, true);
      else if (!navigateToTarget(target, true)) setUpdating(false);
    } catch (error) { setUpdating(false); setDetail(error instanceof Error ? error.message : "No se pudo actualizar la PWA."); }
  }, [getRegistration, isSafeToReload, navigateToTarget, updating]);

  useEffect(() => {
    const setSensitiveActivity = (event: Event) => {
      sensitiveActivityRef.current = Boolean((event as CustomEvent<{ active?: boolean }>).detail?.active);
      if (!sensitiveActivityRef.current && deferredUpdate && canApplyPwaUpdate(isSafeToReload())) setState("required");
    };
    const onControllerChange = () => { if (activationRequestedRef.current) void navigateToTarget(targetRef.current, true); };
    window.addEventListener("piki-sensitive-activity", setSensitiveActivity);
    if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
    return () => { window.removeEventListener("piki-sensitive-activity", setSensitiveActivity); if ("serviceWorker" in navigator) navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange); };
  }, [deferredUpdate, isSafeToReload, navigateToTarget]);

  if (state === "checking") return <main aria-live="polite" style={{ minHeight: "100vh", display: "grid", placeItems: "center", fontFamily: "system-ui", padding: "24px" }}>Comprobando la versión segura de PIKI…</main>;
  if (state === "required" || state === "available") return <main aria-labelledby="piki-update-title" style={{ minHeight: "100vh", display: "grid", placeItems: "center", fontFamily: "system-ui", padding: "24px", background: "#f8fafc" }}><section role="dialog" aria-modal="true" style={{ maxWidth: "480px", padding: "28px", background: "white", borderRadius: "16px", boxShadow: "0 12px 40px rgba(15,23,42,.15)" }}><p style={{ fontWeight: 700, color: "#b45309" }}>PIKI · {nativeSecurityUpdate ? "ACTUALIZACIÓN DE APLICACIÓN" : state === "required" ? "ACTUALIZACIÓN NECESARIA" : "ACTUALIZACIÓN DISPONIBLE"}</p><h1 id="piki-update-title">{nativeSecurityUpdate ? "Actualiza la aplicación para continuar" : "Actualiza la PWA"}</h1><p>{nativeSecurityUpdate ? `La versión firmada ${requiredVersion} debe instalarse desde el canal de distribución autorizado por PIKI o Google Play si es el canal configurado. Los recursos embebidos no se actualizan desde una PWA.` : `La versión web ${requiredVersion} está disponible. La actualización conserva la sesión y los datos locales.`}</p>{detail && <p role="alert">{detail}</p>}{!nativeSecurityUpdate && <button type="button" onClick={() => void update()} disabled={updating} style={{ padding: "12px 16px", border: 0, borderRadius: "9px", background: "#111827", color: "white", fontWeight: 700 }}>{updating ? "Preparando actualización…" : "Actualizar PWA"}</button>}</section></main>;
  return <>{state === "error" && <div role="status" style={{ position: "fixed", zIndex: 9998, top: 0, left: 0, right: 0, padding: "8px", textAlign: "center", background: "#fef3c7", color: "#78350f", fontSize: "13px" }}>No se ha podido comprobar la versión: {detail}</div>}{state === "ready" && deferredUpdate && <div role="status" style={{ position: "fixed", zIndex: 9998, top: 0, left: 0, right: 0, padding: "8px", textAlign: "center", background: "#e8f4e5", color: "#24532b", fontSize: "13px" }}>Hay una nueva versión de la PWA pendiente. Se aplicará al terminar la acción en curso y con conexión.</div>}{children}<PushConsentControl /></>;
}
