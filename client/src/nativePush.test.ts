import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const listeners = new Map<string, (payload: any) => void>();
  const preflight = { checkConfiguration: vi.fn() };
  return {
    listeners,
    preflight,
    Capacitor: {
      getPlatform: vi.fn(),
      isNativePlatform: vi.fn(),
      isPluginAvailable: vi.fn(),
    },
    PushNotifications: {
      addListener: vi.fn(),
      checkPermissions: vi.fn(),
      createChannel: vi.fn(),
      register: vi.fn(),
      requestPermissions: vi.fn(),
    },
    registerPlugin: vi.fn(() => preflight),
  };
});

vi.mock("@capacitor/core", () => ({
  Capacitor: mocks.Capacitor,
  registerPlugin: mocks.registerPlugin,
}));

vi.mock("@capacitor/push-notifications", () => ({
  PushNotifications: mocks.PushNotifications,
}));

type StorageMock = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
};

let originalWindow: unknown;
let originalLocalStorage: unknown;
let originalFetch: unknown;

function installBrowserGlobals(): void {
  const values = new Map<string, string>();
  const storage: StorageMock = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
    removeItem: key => {
      values.delete(key);
    },
  };
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: storage,
  });
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      clearTimeout: globalThis.clearTimeout.bind(globalThis),
      dispatchEvent: vi.fn(),
      location: { origin: "https://customer.test" },
      setTimeout: globalThis.setTimeout.bind(globalThis),
    },
  });
}

function configuredServiceResponse(): Response {
  return {
    ok: true,
    status: 200,
    json: async () => ({ nativeFcmEnabled: true }),
  } as Response;
}

async function loadNativePush() {
  vi.resetModules();
  return import("./nativePush");
}

beforeEach(() => {
  originalWindow = (globalThis as Record<string, unknown>).window;
  originalLocalStorage = (globalThis as Record<string, unknown>).localStorage;
  originalFetch = globalThis.fetch;
  installBrowserGlobals();
  mocks.listeners.clear();
  vi.clearAllMocks();
  mocks.Capacitor.isNativePlatform.mockReturnValue(true);
  mocks.Capacitor.getPlatform.mockReturnValue("android");
  mocks.Capacitor.isPluginAvailable.mockReturnValue(true);
  mocks.preflight.checkConfiguration.mockResolvedValue({ configured: true });
  mocks.PushNotifications.createChannel.mockResolvedValue(undefined);
  mocks.PushNotifications.checkPermissions.mockResolvedValue({
    receive: "granted",
  });
  mocks.PushNotifications.requestPermissions.mockResolvedValue({
    receive: "granted",
  });
  mocks.PushNotifications.addListener.mockImplementation(
    async (eventName: string, listener: (payload: any) => void) => {
      mocks.listeners.set(eventName, listener);
      return { remove: vi.fn().mockResolvedValue(undefined) };
    }
  );
  mocks.PushNotifications.register.mockResolvedValue(undefined);
  globalThis.fetch = vi.fn().mockResolvedValue(configuredServiceResponse());
});

afterEach(() => {
  vi.useRealTimers();
  vi.resetModules();
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: originalWindow,
  });
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: originalLocalStorage,
  });
  globalThis.fetch = originalFetch as typeof fetch;
});

describe("native customer push safety", () => {
  it("reports missing Android Firebase configuration without requesting permission or starting Firebase registration", async () => {
    mocks.preflight.checkConfiguration.mockResolvedValue({
      configured: false,
      code: "FIREBASE_CONFIG_MISSING",
    });
    const { nativePushMessages, syncNativeCustomerPush } =
      await loadNativePush();

    await expect(syncNativeCustomerPush(true)).rejects.toThrow(
      nativePushMessages.firebaseConfigMissing
    );
    expect(globalThis.fetch).not.toHaveBeenCalled();
    expect(mocks.PushNotifications.checkPermissions).not.toHaveBeenCalled();
    expect(mocks.PushNotifications.register).not.toHaveBeenCalled();
  });

  it("keeps a denied notification permission as a visible recoverable error and never registers Firebase", async () => {
    mocks.PushNotifications.checkPermissions.mockResolvedValue({
      receive: "denied",
    });
    mocks.PushNotifications.requestPermissions.mockResolvedValue({
      receive: "denied",
    });
    const { nativePushMessages, syncNativeCustomerPush } =
      await loadNativePush();

    await expect(syncNativeCustomerPush(true)).rejects.toThrow(
      nativePushMessages.permissionDenied
    );
    expect(mocks.PushNotifications.requestPermissions).toHaveBeenCalledTimes(1);
    expect(mocks.PushNotifications.addListener).not.toHaveBeenCalled();
    expect(mocks.PushNotifications.register).not.toHaveBeenCalled();
  });

  it("converts a native registrationError event into a UI error instead of an unhandled bridge failure", async () => {
    mocks.PushNotifications.register.mockImplementation(async () => {
      mocks.listeners.get("registrationError")?.({ error: "FCM unavailable" });
    });
    const { nativePushMessages, syncNativeCustomerPush } =
      await loadNativePush();

    await expect(syncNativeCustomerPush(true)).rejects.toThrow(
      nativePushMessages.registrationFailed
    );
    expect(mocks.PushNotifications.register).toHaveBeenCalledTimes(1);
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  });

  it("synchronizes a valid registration token once when the registration listener and activation flow meet", async () => {
    mocks.PushNotifications.register.mockImplementation(async () => {
      mocks.listeners.get("registration")?.({ value: "refreshed-fcm-token" });
    });
    const { syncNativeCustomerPush } = await loadNativePush();

    await expect(syncNativeCustomerPush(true)).resolves.toBe(
      "Avisos nativos activados correctamente."
    );
    expect(mocks.PushNotifications.register).toHaveBeenCalledTimes(1);
    expect(globalThis.fetch).toHaveBeenCalledTimes(2);
  });

  it("releases the operation after the token timeout when neither registration event arrives", async () => {
    vi.useFakeTimers();
    installBrowserGlobals();
    mocks.PushNotifications.register.mockImplementation(
      () => new Promise<void>(() => undefined)
    );
    const { nativePushMessages, syncNativeCustomerPush } =
      await loadNativePush();

    const activation = syncNativeCustomerPush(true);
    const rejectedActivation = expect(activation).rejects.toThrow(
      nativePushMessages.tokenTimeout
    );
    await vi.advanceTimersByTimeAsync(0);
    expect(mocks.PushNotifications.register).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(15_000);

    await rejectedActivation;
  });

  it("does not request notification permission during a noninteractive sync", async () => {
    mocks.PushNotifications.checkPermissions.mockResolvedValue({ receive: "prompt" });
    const { nativePushMessages, syncNativeCustomerPush } = await loadNativePush();
    await expect(syncNativeCustomerPush(false)).rejects.toThrow(nativePushMessages.permissionDenied);
    expect(mocks.PushNotifications.requestPermissions).not.toHaveBeenCalled();
    expect(mocks.PushNotifications.register).not.toHaveBeenCalled();
  });

  it("does not ask for permissions when the remote FCM service is disabled", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ nativeFcmEnabled: false }) });
    const { nativePushMessages, syncNativeCustomerPush } = await loadNativePush();
    await expect(syncNativeCustomerPush(true)).rejects.toThrow(nativePushMessages.serviceNotConfigured);
    expect(mocks.PushNotifications.checkPermissions).not.toHaveBeenCalled();
    expect(mocks.PushNotifications.register).not.toHaveBeenCalled();
  });

  it("envía la sesión Customer al guardar el token FCM nativo", async () => {
    localStorage.setItem("piki-customer-session", "fixture-session");
    mocks.PushNotifications.register.mockImplementation(async () => {
      mocks.listeners.get("registration")?.({ value: "session-bound-token" });
    });
    const { syncNativeCustomerPush } = await loadNativePush();

    await expect(syncNativeCustomerPush(true)).resolves.toBe(
      "Avisos nativos activados correctamente."
    );
    const saveCall = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls.find(
      ([url]) => String(url).includes("/api/v1/push/native-subscriptions")
    );
    expect(saveCall?.[1]?.headers).toMatchObject({
      "X-PIKI-Session": "fixture-session",
      "X-PIKI-Surface": "customer",
    });
  });

  it("consulta Firebase al arrancar aunque exista un token cacheado", async () => {
    localStorage.setItem("piki-customer-fcm-token", "cached-token");
    localStorage.setItem("piki-customer-session", "fixture-session");
    const { syncNativeCustomerPush } = await loadNativePush();

    await expect(syncNativeCustomerPush(false)).resolves.toBe(
      "Avisos nativos activados correctamente."
    );
    expect(mocks.PushNotifications.register).toHaveBeenCalled();
  });
});
