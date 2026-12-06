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
  canUsePikiNetworkUpdateFallback,
  fetchPikiStaticRelease,
  getPikiWebTarget,
  markPikiTargetNavigation,
  pikiTargetNavigationUrl,
  readPikiActivatedTarget,
  readPikiUpdateProgress,
  shouldCheckPikiVersion,
  waitForPikiControllerChange,
  waitForPikiWaitingWorker,
  type PikiPwaTarget,
} from "./pikiPwaUpdate";
import { shouldShowPushConsent } from "./pushConsentPolicy";
import { nativePushSupported, syncNativeCustomerPush } from "./nativePush";
import { PikiReleaseCheckoutContext } from "./pikiReleaseAccess";

type GateState = "checking" | "ready" | "available" | "required" | "error";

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
    return registration;
  } catch {
    // La aplicación sigue funcionando aunque Android tarde en actualizar el SW.
    return null;
  }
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
  const publicCustomerHome = !Capacitor.isNativePlatform() && window.location.pathname === "/";
  const [securityCheckoutBlocked, setSecurityCheckoutBlocked] = useState(false);
  const [requiredVersion, setRequiredVersion] = useState("");
  const [detail, setDetail] = useState("");
  const [updating, setUpdating] = useState(false);
  const [updateProgress, setUpdateProgress] = useState(0);
  const [deferredUpdate, setDeferredUpdate] = useState(false);
  const [nativeSecurityUpdate, setNativeSecurityUpdate] = useState(false);
  const sensitiveActivityRef = useRef(false);
  const targetRef = useRef<PikiPwaTarget | null>(null);
  const activatedTargetRef = useRef<PikiPwaTarget | null>(null);
  const activationCheckRef = useRef(false);
  const registrationRef = useRef<Promise<ServiceWorkerRegistration | null> | null>(null);
  const checkInFlightRef = useRef<Promise<void> | null>(null);
  const lastCheckAtRef = useRef(0);
  const activationRequestedRef = useRef(false);
  const navigationStartedRef = useRef(false);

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
    if (navigationStartedRef.current) return true;
    if (!canApplyPwaUpdate(isSafeToReload())) {
      setDeferredUpdate(true);
      setUpdating(false);
      setDetail("Termina el formulario o la acción en curso antes de cargar la nueva versión.");
      return false;
    }
    let storage: Storage;
    try { storage = window.sessionStorage; }
    catch { setUpdating(false); setDetail("El navegador no permite guardar el control de actualización. No se recargará automáticamente."); return false; }
    if (!canNavigateToPikiTarget({ target, current: PIKI_RELEASE, online: navigator.onLine, safe: true, storage, manualRetry })) {
      setUpdating(false);
      setDetail(target ? "Este build ya se intentó cargar. Vuelve a intentarlo manualmente cuando termine el despliegue." : "No se ha confirmado un build web nuevo.");
      return false;
    }
    if (!markPikiTargetNavigation(storage, PIKI_RELEASE.surface, target!.buildId)) {
      setUpdating(false); setDetail("No se pudo guardar el control de actualización. Se conserva la sesión actual."); return false;
    }
    navigationStartedRef.current = true;
    window.location.replace(pikiTargetNavigationUrl(window.location.href, target!.buildId));
    return true;
  }, [isSafeToReload]);

  const fallbackToPublishedBuild = useCallback((target: PikiPwaTarget, message: string) => {
    const safe = canApplyPwaUpdate(isSafeToReload());
    if (!canUsePikiNetworkUpdateFallback({ target, current: PIKI_RELEASE, online: navigator.onLine, safe })) return false;
    setUpdateProgress(85);
    setDetail(message);
    return navigateToTarget(target, true);
  }, [isSafeToReload, navigateToTarget]);

  const check = useCallback(async (reason: "initial" | "focus" | "visible" | "interval" | "manual") => {
    if (!shouldCheckPikiVersion({ now: Date.now(), lastCheckedAt: lastCheckAtRef.current, visible: document.visibilityState === "visible", reason, needsDeferredActivation: deferredUpdate })) return;
    if (checkInFlightRef.current) return checkInFlightRef.current;
    const work = (async () => {
      lastCheckAtRef.current = Date.now();
      try {
        const policy = await fetchPolicy();
        if (!isValidReleasePolicy(policy, PIKI_RELEASE.surface)) throw new Error("La política de versión no es válida.");
        const securityRequired = apiRequiresPikiSecurityUpdate(policy, PIKI_RELEASE);
        setSecurityCheckoutBlocked(securityRequired);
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
    // SW registration must not depend on a successful API policy request or a
    // different static build: otherwise a retired worker can persist forever.
    if (!Capacitor.isNativePlatform()) void getRegistration().then(registration => {
      if (registration) void registration.update().catch(() => undefined);
    });
    void check("initial");
    const onFocus = () => void check("focus");
    const onVisible = () => { if (document.visibilityState === "visible") void check("visible"); };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    const timer = window.setInterval(() => void check("interval"), 5 * 60_000);
    const onWorkerMessage = (event: MessageEvent) => {
      const progress = readPikiUpdateProgress(event.data, targetRef.current?.buildId);
      if (progress !== null) setUpdateProgress(progress);
      if (Capacitor.isNativePlatform() || event.source !== navigator.serviceWorker?.controller) return;
      const announced = readPikiActivatedTarget(event.data, PIKI_RELEASE);
      if (!announced || activationCheckRef.current) return;
      activationCheckRef.current = true;
      // A distinct controller may be OLDER than the page. Confirm the exact
      // same-origin release before requesting a navigation; never roll back.
      void fetchPikiStaticRelease(window.fetch.bind(window), window.location.origin, PIKI_RELEASE.surface)
        .then(release => {
          const target = getPikiWebTarget(release, PIKI_RELEASE);
          if (!target || target.buildId !== announced.buildId) return;
          activatedTargetRef.current = target;
          targetRef.current = target;
          setRequiredVersion(`${target.version} · ${target.buildId}`);
          setState(previous => previous === "checking" || previous === "required" ? previous : "available");
          navigateToTarget(target);
        }).catch(() => undefined).finally(() => { activationCheckRef.current = false; });
    };
    if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", onWorkerMessage);
    return () => { window.removeEventListener("focus", onFocus); document.removeEventListener("visibilitychange", onVisible); window.clearInterval(timer); if ("serviceWorker" in navigator) navigator.serviceWorker.removeEventListener("message", onWorkerMessage); };
  }, [check, getRegistration, navigateToTarget]);

  const update = useCallback(async () => {
    if (Capacitor.isNativePlatform() || updating) return;
    const target = targetRef.current;
    if (!target) { setDetail("No se ha confirmado una nueva versión web para esta superficie."); return; }
    if (!canApplyPwaUpdate(isSafeToReload())) { setDeferredUpdate(true); setDetail("Termina el formulario o la acción en curso antes de actualizar PIKI."); return; }
    setUpdating(true); setUpdateProgress(0); setDetail("Actualización 0% · preparando la descarga…");
    try {
      const registration = await getRegistration();
      if (!registration) {
        if (fallbackToPublishedBuild(target, "No pudimos preparar la actualización; cargando la última versión…")) return;
        throw new Error("Este navegador no puede iniciar la actualización PWA.");
      }
      setUpdateProgress(15); setDetail("Actualización 15% · comprobando la nueva versión…");
      await Promise.race([registration.update().catch(() => undefined), new Promise<void>((resolve) => window.setTimeout(resolve, 10_000))]);
      setUpdateProgress(40); setDetail("Actualización 40% · descargando los recursos de la aplicación…");
      const waiting = await waitForPikiWaitingWorker(registration, 10_000);
      if (!waiting) {
        if (fallbackToPublishedBuild(target, "La actualización tarda más de lo normal; cargamos la última versión…")) return;
        throw new Error("La nueva versión no pudo instalarse por completo. Comprueba la conexión y vuelve a pulsar Actualizar.");
      }
      // The user may have started checkout while the worker was downloading.
      if (!canApplyPwaUpdate(isSafeToReload())) { setDeferredUpdate(true); setUpdating(false); setDetail("Actualización descargada. Termina la cesta o el pago antes de activarla."); return; }
      activationRequestedRef.current = true;
      const previous = navigator.serviceWorker.controller;
      const changed = waitForPikiControllerChange(navigator.serviceWorker, previous, 10_000);
      waiting.postMessage({ type: "SKIP_WAITING" });
      if (!(await changed)) {
        activationRequestedRef.current = false;
        if (fallbackToPublishedBuild(target, "No pudimos activar la actualización; cargando la última versión…")) return;
        throw new Error("La nueva versión se descargó, pero no pudimos activarla. Vuelve a intentarlo.");
      }
      activationRequestedRef.current = false;
      setUpdateProgress(98); setDetail("Actualización 98% · activando la nueva versión…");
      navigateToTarget(target, true);
    } catch (error) { activationRequestedRef.current = false; setUpdating(false); setDetail(error instanceof Error ? error.message : "No se pudo actualizar la PWA."); }
  }, [fallbackToPublishedBuild, getRegistration, isSafeToReload, navigateToTarget, updating]);

  useEffect(() => {
    const resumeActivatedUpdate = () => {
      if (activatedTargetRef.current && canApplyPwaUpdate(isSafeToReload())) navigateToTarget(activatedTargetRef.current);
    };
    const setSensitiveActivity = (event: Event) => {
      sensitiveActivityRef.current = Boolean((event as CustomEvent<{ active?: boolean }>).detail?.active);
      if (!sensitiveActivityRef.current && deferredUpdate && canApplyPwaUpdate(isSafeToReload())) {
        if (activatedTargetRef.current) resumeActivatedUpdate();
        else setState(securityCheckoutBlocked ? "required" : "available");
      }
    };
    const onControllerChange = () => {
      if (Capacitor.isNativePlatform()) return;
      navigator.serviceWorker.controller?.postMessage({ type: "GET_BUILD_ID" });
      if (activationRequestedRef.current) setUpdateProgress(95);
    };
    const onBlur = () => { queueMicrotask(resumeActivatedUpdate); };
    window.addEventListener("piki-sensitive-activity", setSensitiveActivity);
    window.addEventListener("focus", resumeActivatedUpdate);
    document.addEventListener("visibilitychange", resumeActivatedUpdate);
    document.addEventListener("focusout", onBlur);
    if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
    return () => { window.removeEventListener("piki-sensitive-activity", setSensitiveActivity); window.removeEventListener("focus", resumeActivatedUpdate); document.removeEventListener("visibilitychange", resumeActivatedUpdate); document.removeEventListener("focusout", onBlur); if ("serviceWorker" in navigator) navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange); };
  }, [deferredUpdate, isSafeToReload, navigateToTarget, securityCheckoutBlocked]);

  if (state === "checking" && !publicCustomerHome) return <main aria-live="polite" style={{ minHeight: "100vh", display: "grid", placeItems: "center", fontFamily: "system-ui", padding: "24px" }}>Comprobando la versión segura de PIKI…</main>;
  if (state === "required" || (state === "available" && nativeSecurityUpdate)) return <main aria-labelledby="piki-update-title" style={{ minHeight: "100vh", display: "grid", placeItems: "center", fontFamily: "system-ui", padding: "24px", background: "#f8fafc" }}><section role="dialog" aria-modal="true" style={{ maxWidth: "480px", padding: "28px", background: "white", borderRadius: "16px", boxShadow: "0 12px 40px rgba(15,23,42,.15)" }}><p style={{ fontWeight: 700, color: "#b45309" }}>PIKI · {nativeSecurityUpdate ? "ACTUALIZACIÓN DE APLICACIÓN" : state === "required" ? "ACTUALIZACIÓN NECESARIA" : "ACTUALIZACIÓN DISPONIBLE"}</p><h1 id="piki-update-title">{nativeSecurityUpdate ? "Actualiza la aplicación para continuar" : "Actualiza la PWA"}</h1><p>{nativeSecurityUpdate ? `La versión firmada ${requiredVersion} debe instalarse desde el canal de distribución autorizado por PIKI o Google Play si es el canal configurado. Los recursos embebidos no se actualizan desde una PWA.` : `La versión web ${requiredVersion} está disponible. La actualización conserva la sesión y los datos locales.`}</p>{detail && <p role="alert">{detail}</p>}{!nativeSecurityUpdate && <button type="button" onClick={() => void update()} disabled={updating} style={{ padding: "12px 16px", border: 0, borderRadius: "9px", background: "#111827", color: "white", fontWeight: 700 }}>{updating ? "Preparando actualización…" : "Actualizar PWA"}</button>}</section></main>;
  return <PikiReleaseCheckoutContext.Provider value={state !== "checking" && !securityCheckoutBlocked}>{state === "available" && !nativeSecurityUpdate && <div role="status" aria-live="polite" style={{ position: "fixed", zIndex: 9999, bottom: 16, left: 16, right: 16, maxWidth: 520, margin: "0 auto", padding: "12px 14px", borderRadius: 12, background: "#111827", color: "white", fontSize: 13, display: "grid", gap: 8, boxShadow: "0 8px 30px rgba(0,0,0,.25)" }}><div style={{ display: "flex", gap: 12, alignItems: "center", justifyContent: "space-between" }}><span>Hay una versión nueva de PIKI lista.</span>{!nativeSecurityUpdate && <button type="button" onClick={() => void update()} disabled={updating} style={{ padding: "8px 12px", border: 0, borderRadius: 8, background: "#f5d43a", color: "#111827", fontWeight: 700 }}>{updating ? "Actualizando…" : "Actualizar"}</button>}</div>{detail && <span role="alert" style={{ fontSize: 12, lineHeight: 1.4 }}>{detail}</span>}</div>}{state === "ready" && deferredUpdate && <div role="status" style={{ position: "fixed", zIndex: 9998, top: 0, left: 0, right: 0, padding: "8px", textAlign: "center", background: "#e8f4e5", color: "#24532b", fontSize: "13px" }}>Hay una nueva versión de la PWA pendiente. Se aplicará al terminar la acción en curso y con conexión.</div>}{children}</PikiReleaseCheckoutContext.Provider>;
}
