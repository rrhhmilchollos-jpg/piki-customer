import {
  Capacitor,
  registerPlugin,
  type PluginListenerHandle,
} from "@capacitor/core";
import {
  PushNotifications,
  type ActionPerformed,
  type PushNotificationSchema,
} from "@capacitor/push-notifications";
import { PIKI_RELEASE } from "./release-meta";

const apiOrigin = (
  import.meta.env.VITE_API_URL ?? "https://api.pikidelivery.com"
).replace(/\/$/, "");
const networkTimeoutMs = 15_000;
const nativePreflightTimeoutMs = 5_000;
const tokenWaitTimeoutMs = 15_000;

export const nativePushMessages = {
  unsupported: "Esta instalación no admite avisos nativos.",
  firebaseConfigMissing:
    "Esta versión de Android no incluye la configuración Firebase necesaria para avisos. Actualiza la aplicación o contacta con PIKI.",
  preflightUnavailable:
    "No se pudo comprobar de forma segura la configuración de avisos de esta versión. Actualiza la aplicación o inténtalo de nuevo.",
  serviceNotConfigured: "Los avisos nativos todavía no están configurados.",
  permissionDenied: "No se concedió permiso para mostrar avisos. Puedes habilitarlos en los ajustes del sistema, dentro de las notificaciones de PIKI.",
  tokenTimeout:
    "La obtención del token FCM ha tardado demasiado. Inténtalo de nuevo.",
  configurationTimeout:
    "La comprobación de avisos ha tardado demasiado. Inténtalo de nuevo.",
  serviceTimeout:
    "La comprobación del servicio de avisos ha tardado demasiado. Inténtalo de nuevo.",
  saveTimeout:
    "No se pudo guardar el dispositivo a tiempo. Inténtalo de nuevo.",
  registrationFailed:
    "No se pudo registrar el dispositivo para avisos. Inténtalo de nuevo.",
  unexpected: "No se pudieron activar los avisos. Inténtalo de nuevo.",
} as const;

type NativePushPreflightResult = {
  configured: boolean;
  code?: "FIREBASE_CONFIG_MISSING" | "PREFLIGHT_UNAVAILABLE";
};

interface NativePushPreflightPlugin {
  checkConfiguration(): Promise<NativePushPreflightResult>;
}

const NativePushPreflight = registerPlugin<NativePushPreflightPlugin>(
  "NativePushPreflight"
);

type TokenWaiter = {
  promise: Promise<string>;
  timer: number;
  settled: boolean;
  resolve: (token: string) => void;
  reject: (error: Error) => void;
};

class PushUiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PushUiError";
  }
}

let listenersReady: Promise<void> | null = null;
let listenerHandles: PluginListenerHandle[] = [];
let tokenWaiter: TokenWaiter | null = null;
let latestToken = readStoredToken();
let tokenSaveInFlight: { token: string; promise: Promise<void> } | null = null;
let nativeSyncInFlight: Promise<string> | null = null;

export function nativePushSupported(): boolean {
  return Capacitor.isNativePlatform();
}

function readStoredToken(): string {
  try {
    return localStorage.getItem("piki-customer-fcm-token") || "";
  } catch {
    // El almacenamiento puede estar bloqueado por el WebView; el token sigue en memoria.
    return "";
  }
}

function rememberToken(token: string): void {
  latestToken = token;
  try {
    localStorage.setItem("piki-customer-fcm-token", token);
  } catch {
    // No convertir un registro remoto correcto en un fallo por caché local no disponible.
  }
}

function uiError(message: string): PushUiError {
  return new PushUiError(message);
}

function asUiError(error: unknown): PushUiError {
  if (error instanceof PushUiError) return error;
  return uiError(nativePushMessages.unexpected);
}

function runWithTimeout<T>(
  operation: () => Promise<T>,
  timeoutMs: number,
  timeoutMessage: string,
  onTimeout?: () => void
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const finish = (callback: () => void) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      callback();
    };
    const timer = window.setTimeout(() => {
      try {
        onTimeout?.();
      } catch {
        // El timeout ya ofrece un resultado seguro y recuperable a la UI.
      }
      finish(() => reject(uiError(timeoutMessage)));
    }, timeoutMs);

    try {
      void operation().then(
        value => finish(() => resolve(value)),
        (error: unknown) => finish(() => reject(error))
      );
    } catch (error) {
      finish(() => reject(error));
    }
  });
}

async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit,
  timeoutMessage: string
): Promise<Response> {
  const controller = new AbortController();
  return runWithTimeout(
    () => fetch(input, { ...init, signal: controller.signal }),
    networkTimeoutMs,
    timeoutMessage,
    () => controller.abort()
  );
}

function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-PIKI-Surface": "customer",
    "X-PIKI-Native-Container": "capacitor",
    "X-PIKI-Client-Version": PIKI_RELEASE.version,
    "X-PIKI-Client-Build": PIKI_RELEASE.buildId,
  };
  try {
    const token = localStorage.getItem("piki-customer-session");
    if (token) headers["X-PIKI-Session"] = token;
  } catch {
    // Sin almacenamiento local, el endpoint responderá 401 y la UI pedirá iniciar sesión.
  }
  return headers;
}

function orderCodeFromPushData(data: unknown): string {
  if (!data || typeof data !== "object") return "";
  const payload = data as Record<string, unknown>;
  const direct = String(payload.orderCode || payload.publicCode || "").trim();
  if (direct) return direct;
  const url = String(payload.url || "").trim();
  if (!url) return "";
  try {
    return (
      new URL(url, window.location.origin).searchParams.get("order_id") || ""
    );
  } catch {
    return "";
  }
}

function openOrderFromNotification(notification: PushNotificationSchema): void {
  try {
    const type = String(notification.data?.type || "").trim();
    if (type === "support.message") {
      // El tap abre la bandeja de Soporte dentro de la cuenta; nunca navega fuera de la SPA.
      window.dispatchEvent(
        new CustomEvent("piki:open-customer-support", {
          detail: {
            ticketId: String(notification.data?.ticketId || "").trim(),
          },
        })
      );
      return;
    }
    const id = orderCodeFromPushData(notification.data);
    if (!id) return;
    // El tap de una notificación comunica la intención a la SPA; nunca navega ni redirige por sí mismo.
    window.dispatchEvent(
      new CustomEvent("piki:open-order", {
        detail: { id, restaurant: "Pedido PIKI", stage: "confirmed" },
      })
    );
  } catch {
    // Una carga remota no válida no debe sacar la aplicación ni propagar una excepción del listener.
  }
}

async function ensureAndroidFirebaseConfiguration(): Promise<void> {
  if (Capacitor.getPlatform() !== "android") return;
  if (!Capacitor.isPluginAvailable("NativePushPreflight")) {
    throw uiError(nativePushMessages.preflightUnavailable);
  }

  try {
    const result = await runWithTimeout(
      () => NativePushPreflight.checkConfiguration(),
      nativePreflightTimeoutMs,
      nativePushMessages.configurationTimeout
    );
    if (result?.configured === true) return;
    if (result?.code === "FIREBASE_CONFIG_MISSING")
      throw uiError(nativePushMessages.firebaseConfigMissing);
    throw uiError(nativePushMessages.preflightUnavailable);
  } catch (error) {
    if (error instanceof PushUiError) throw error;
    throw uiError(nativePushMessages.preflightUnavailable);
  }
}

async function saveNativeToken(token: string): Promise<void> {
  const response = await fetchWithTimeout(
    `${apiOrigin}/api/v1/push/native-subscriptions`,
    {
      method: "POST",
      credentials: "include",
      headers: authHeaders(),
      body: JSON.stringify({
        token,
        platform: Capacitor.getPlatform() === "ios" ? "ios" : "android",
      }),
    },
    nativePushMessages.saveTimeout
  );
  if (response.ok) {
    rememberToken(token);
    return;
  }
  const body = (await response.json().catch(() => ({}))) as { error?: string };
  if (response.status === 401 || body.error === "AUTHENTICATION_REQUIRED")
    throw uiError("Inicia sesión antes de activar avisos.");
  if (body.error === "FCM_NOT_CONFIGURED")
    throw uiError(nativePushMessages.serviceNotConfigured);
  throw uiError(
    "No se pudo guardar el dispositivo para avisos. Inténtalo de nuevo."
  );
}

function saveNativeTokenOnce(token: string): Promise<void> {
  if (tokenSaveInFlight?.token === token) return tokenSaveInFlight.promise;
  const promise = saveNativeToken(token);
  const activeSave = { token, promise };
  tokenSaveInFlight = activeSave;
  void promise.then(
    () => {
      if (tokenSaveInFlight === activeSave) tokenSaveInFlight = null;
    },
    () => {
      if (tokenSaveInFlight === activeSave) tokenSaveInFlight = null;
    }
  );
  return promise;
}

function reportNativePushError(error: unknown): void {
  try {
    window.dispatchEvent(
      new CustomEvent("piki:native-push-error", {
        detail: { message: asUiError(error).message },
      })
    );
  } catch {
    // Un fallo de UI no puede volver a propagarse al callback nativo.
  }
}

function settleTokenWaiter(
  waiter: TokenWaiter,
  result: { token: string } | { error: Error }
): void {
  if (waiter.settled) return;
  waiter.settled = true;
  window.clearTimeout(waiter.timer);
  if (tokenWaiter === waiter) tokenWaiter = null;
  if ("token" in result) waiter.resolve(result.token);
  else waiter.reject(result.error);
}

function resolveToken(token: string): void {
  if (!token) return;
  rememberToken(token);
  const waiter = tokenWaiter;
  if (waiter) settleTokenWaiter(waiter, { token });
}

function rejectToken(): void {
  const waiter = tokenWaiter;
  if (waiter)
    settleTokenWaiter(waiter, {
      error: uiError(nativePushMessages.registrationFailed),
    });
}

function createTokenWaiter(): TokenWaiter {
  let resolvePromise!: (token: string) => void;
  let rejectPromise!: (error: Error) => void;
  const promise = new Promise<string>((resolve, reject) => {
    resolvePromise = resolve;
    rejectPromise = reject;
  });
  const waiter: TokenWaiter = {
    promise,
    timer: 0,
    settled: false,
    resolve: resolvePromise,
    reject: rejectPromise,
  };
  waiter.timer = window.setTimeout(() => {
    settleTokenWaiter(waiter, {
      error: uiError(nativePushMessages.tokenTimeout),
    });
  }, tokenWaitTimeoutMs);
  return waiter;
}

async function removeListenerHandles(
  handles: PluginListenerHandle[]
): Promise<void> {
  await Promise.all(
    handles.map(async handle => {
      try {
        await handle.remove();
      } catch {
        // La limpieza es defensiva: no debe ocultar el error de preparación original.
      }
    })
  );
}

async function prepareListeners(): Promise<void> {
  if (!nativePushSupported()) return;
  if (listenersReady) return listenersReady;

  const setup = (async () => {
    const newHandles: PluginListenerHandle[] = [];
    try {
      if (Capacitor.getPlatform() === "android") {
        await PushNotifications.createChannel({
          id: "piki_orders",
          name: "Pedidos PIKI",
          description: "Estado de tus pedidos y avisos de reparto",
          importance: 5,
          visibility: 1,
          sound: "default",
          vibration: true,
        });
      }
      newHandles.push(
        await PushNotifications.addListener("registration", ({ value }) => {
          if (!value) {
            rejectToken();
            return;
          }
          resolveToken(value);
          // También cubre una renovación FCM posterior. Si el clic que inició
          // este evento sigue activo, ambos caminos comparten el mismo POST.
          void saveNativeTokenOnce(value).catch(reportNativePushError);
        })
      );
      newHandles.push(
        await PushNotifications.addListener("registrationError", () =>
          rejectToken()
        )
      );
      newHandles.push(
        await PushNotifications.addListener(
          "pushNotificationReceived",
          notification => {
            openOrderFromNotification(notification);
            try {
              window.dispatchEvent(
                new CustomEvent("piki:customer-push", { detail: notification })
              );
            } catch {
              // Un listener de la aplicación no debe propagar una excepción al puente nativo.
            }
          }
        )
      );
      newHandles.push(
        await PushNotifications.addListener(
          "pushNotificationActionPerformed",
          (action: ActionPerformed) => {
            openOrderFromNotification(action.notification);
          }
        )
      );
      // Es un singleton de proceso: cuatro handles como máximo, no uno por pulsación/render.
      listenerHandles = newHandles;
    } catch (error) {
      await removeListenerHandles(newHandles);
      throw error;
    }
  })();

  listenersReady = setup;
  try {
    await setup;
  } catch (error) {
    if (listenersReady === setup) listenersReady = null;
    // No se conserva un handle parcial ni una promesa rechazada que impida un reintento.
    listenerHandles = [];
    throw error;
  }
}

async function nativeFcmEnabled(): Promise<boolean> {
  const response = await fetchWithTimeout(
    `${apiOrigin}/api/v1/push/config`,
    {
      cache: "no-store",
      headers: authHeaders(),
    },
    nativePushMessages.serviceTimeout
  );
  if (response.status === 401)
    throw uiError("Inicia sesión antes de activar avisos.");
  if (!response.ok)
    throw uiError(
      "No se pudo comprobar la disponibilidad de avisos. Inténtalo de nuevo."
    );
  const config = (await response.json()) as { nativeFcmEnabled?: boolean };
  return config.nativeFcmEnabled === true;
}

function requestRegistrationToken(): Promise<string> {
  if (latestToken) return Promise.resolve(latestToken);
  if (tokenWaiter) return tokenWaiter.promise;

  const waiter = createTokenWaiter();
  tokenWaiter = waiter;
  // No esperamos register(): el evento registration/registrationError es el contrato de Capacitor.
  // El waiter ya está armado, así que un puente nativo bloqueado no puede dejar el botón ocupado para siempre.
  void Promise.resolve()
    .then(() => PushNotifications.register())
    .catch(() =>
      settleTokenWaiter(waiter, {
        error: uiError(nativePushMessages.registrationFailed),
      })
    );
  return waiter.promise;
}

export async function syncNativeCustomerPush(
  requestPermission: boolean
): Promise<string> {
  if (nativeSyncInFlight) return nativeSyncInFlight;
  nativeSyncInFlight = (async () => {
    try {
      if (!nativePushSupported()) throw uiError(nativePushMessages.unsupported);
      // Antes de tocar PushNotifications.register(), comprueba que Android contiene los recursos
      // generados por el plugin Google Services. Sin ellos Firebase puede lanzar al inicializarse.
      await ensureAndroidFirebaseConfiguration();
      if (!(await nativeFcmEnabled()))
        throw uiError(nativePushMessages.serviceNotConfigured);
      let permission = await PushNotifications.checkPermissions();
      if (permission.receive !== "granted" && requestPermission)
        permission = await PushNotifications.requestPermissions();
      if (permission.receive !== "granted")
        throw uiError(nativePushMessages.permissionDenied);
      await prepareListeners();
      // Si ya había un token local, register() igualmente consulta a Firebase
      // para detectar una rotación ocurrida con la app cerrada. El listener
      // guarda el token nuevo; el cacheado se usa solo como respaldo inmediato.
      if (latestToken)
        void PushNotifications.register().catch(() => undefined);
      const token = latestToken || (await requestRegistrationToken());
      await saveNativeTokenOnce(token);
      return "Avisos nativos activados correctamente.";
    } catch (error) {
      throw asUiError(error);
    }
  })();
  try {
    return await nativeSyncInFlight;
  } finally {
    nativeSyncInFlight = null;
  }
}
