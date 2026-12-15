// @vitest-environment jsdom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PikiReleaseGate } from "./pikiRelease";
import { usePikiReleaseCheckoutReady } from "./pikiReleaseAccess";
import { PIKI_RELEASE } from "./release-meta";

const platform = vi.hoisted(() => ({ native: false }));
vi.mock("@capacitor/core", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@capacitor/core")>();
  return { ...actual, Capacitor: { ...actual.Capacitor, isNativePlatform: () => platform.native, getPlatform: () => platform.native ? "android" : "web", isPluginAvailable: () => false } };
});

let container: HTMLDivElement;
let root: Root;
let resolvePolicy: (policy: unknown) => void;
const compatible = { ...PIKI_RELEASE, forceUpdate: false, updateRequired: false };

function Storefront() {
  const ready = usePikiReleaseCheckoutReady();
  const [basketCount, setBasketCount] = useState(0);
  return <main><h1>Restaurantes</h1><button onClick={() => setBasketCount(value => value + 1)}>Añadir a la cesta</button><span data-basket>{basketCount}</span><button data-payment disabled={!ready}>Pagar</button></main>;
}

beforeEach(() => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  platform.native = false;
  history.replaceState(null, "", "/");
  vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
  delete (window as Window & { __pikiReleaseFetchInstalled?: boolean }).__pikiReleaseFetchInstalled;
  const policy = new Promise<Response>(resolve => { resolvePolicy = value => resolve(new Response(JSON.stringify(value), { status: 200 })); });
  vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL) => String(input).includes("/app-version?") ? policy : Promise.resolve(new Response(JSON.stringify(PIKI_RELEASE), { status: 200 }))));
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => { resolvePolicy(compatible); await Promise.resolve(); });
  await act(async () => root.unmount());
  container.remove();
  delete (window as Window & { __pikiTestReload?: () => void }).__pikiTestReload;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function renderGate() {
  await act(async () => root.render(<PikiReleaseGate><Storefront /></PikiReleaseGate>));
}

function workerContainer() {
  const controller = { postMessage: vi.fn() };
  const waiting = { postMessage: vi.fn() };
  const registration = { update: vi.fn(async () => undefined), waiting, installing: null };
  const serviceWorker = Object.assign(new EventTarget(), { controller, register: vi.fn(async () => registration) });
  vi.stubGlobal("navigator", { serviceWorker, onLine: true, userAgent: "test" });
  const announce = async (buildId: string, source: unknown = controller) => {
    await act(async () => {
      serviceWorker.dispatchEvent(new MessageEvent("message", { data: { type: "PIKI_SW_ACTIVATED", buildId }, source: source as MessageEventSource }));
      await Promise.resolve();
    });
  };
  return { controller, registration, waiting, serviceWorker, announce };
}

describe("safe automatic service-worker takeover", () => {
  it("registers and updates even while the API policy is unresolved and the static release matches", async () => {
    const sw = workerContainer();
    await renderGate();
    expect(sw.serviceWorker.register).toHaveBeenCalledWith("/sw.js", { updateViaCache: "none" });
    expect(sw.registration.update).toHaveBeenCalledOnce();
    expect(container.querySelector<HTMLButtonElement>("[data-payment]")!.disabled).toBe(true);
    await sw.announce(PIKI_RELEASE.buildId);
    expect(container.querySelector("[data-basket]")).not.toBeNull();
  });

  it("manual update sends SKIP_WAITING and reloads without checking form focus", async () => {
    const sw = workerContainer();
    const next = { ...PIKI_RELEASE, buildId: "manual-reload-next" };
    const reload = vi.fn();
    (window as Window & { __pikiTestReload?: () => void }).__pikiTestReload = reload;
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL) => String(input).includes("/release.json")
      ? Promise.resolve(new Response(JSON.stringify(next), { status: 200 }))
      : Promise.resolve(new Response(JSON.stringify({ ...compatible, buildId: next.buildId }), { status: 200 }))));
    await renderGate();
    await sw.announce(next.buildId);
    const input = document.createElement("input");
    document.body.append(input);
    input.focus();
    await act(async () => {
      Array.from(container.querySelectorAll("button")).find(button => button.textContent === "Actualizar")?.click();
      await Promise.resolve();
    });
    expect(sw.controller.postMessage).toHaveBeenCalledWith({ type: "SKIP_WAITING" });
    expect(sw.waiting.postMessage).toHaveBeenCalledWith({ type: "SKIP_WAITING" });
    expect(reload).toHaveBeenCalledOnce();
    input.remove();
  });

  it("blocks automatic takeover only while the Stripe checkout modal is open", async () => {
    const sw = workerContainer();
    const next = { ...PIKI_RELEASE, buildId: "checkout-block-next" };
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL) => String(input).includes("/release.json")
      ? Promise.resolve(new Response(JSON.stringify(next), { status: 200 }))
      : Promise.resolve(new Response(JSON.stringify(compatible), { status: 200 }))));
    await renderGate();
    await act(async () => window.dispatchEvent(new CustomEvent("piki-sensitive-activity", { detail: { active: true } })));
    await sw.announce(next.buildId);
    expect(container.textContent).toContain("Termina el checkout de Stripe antes de cargar la nueva versión.");
    await act(async () => window.dispatchEvent(new CustomEvent("piki-sensitive-activity", { detail: { active: false } })));
  });

  it("never registers or updates web workers in the signed native container", async () => {
    const sw = workerContainer();
    platform.native = true;
    await renderGate();
    expect(sw.serviceWorker.register).not.toHaveBeenCalled();
  });

  it("defers a confirmed activated build without losing in-memory basket, checkout state or local session", async () => {
    const sw = workerContainer();
    const next = { ...PIKI_RELEASE, buildId: "gate-safe-next" };
    const fetcher = vi.fn((input: RequestInfo | URL) => String(input).includes("/release.json")
      ? Promise.resolve(new Response(JSON.stringify(next), { status: 200 }))
      : new Promise<Response>(resolve => { resolvePolicy = value => resolve(new Response(JSON.stringify(value), { status: 200 })); }));
    vi.stubGlobal("fetch", fetcher);
    localStorage.setItem("piki-customer-session", "retain-fixture-session");
    await renderGate();
    await act(async () => {
      container.querySelector("button")!.click();
      window.dispatchEvent(new CustomEvent("piki-sensitive-activity", { detail: { active: true } }));
    });
    await sw.announce(next.buildId);
    expect(container.querySelector("[data-basket]")!.textContent).toBe("1");
    expect(container.querySelector<HTMLButtonElement>("[data-payment]")!.disabled).toBe(true);
    expect(sessionStorage.getItem("piki-pwa-reload:customer:gate-safe-next")).toBeNull();
    expect(localStorage.getItem("piki-customer-session")).toBe("retain-fixture-session");
    await act(async () => { resolvePolicy(compatible); await Promise.resolve(); });
    expect(container.querySelector("[data-basket]")!.textContent).toBe("1");
    expect(container.querySelector<HTMLButtonElement>("[data-payment]")!.disabled).toBe(false);
    localStorage.removeItem("piki-customer-session");
  });

  it("does not roll back to an older controller or accept another worker's activation message", async () => {
    const sw = workerContainer();
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    await renderGate();
    await sw.announce("older-controller");
    await sw.announce("foreign-worker", { postMessage: vi.fn() });
    expect(setItem.mock.calls.filter(([key]) => String(key).startsWith("piki-pwa-reload:"))).toHaveLength(0);
    await act(async () => sw.serviceWorker.dispatchEvent(new Event("controllerchange")));
    expect(sw.controller.postMessage).toHaveBeenCalledWith({ type: "GET_BUILD_ID" });
  });
});

describe("entrada inmediata al escaparate público sin saltarse el control de versión", () => {
  it("muestra restaurantes durante la consulta, impide pagar y conserva la cesta al terminar", async () => {
    await renderGate();
    expect(container.textContent).toContain("Restaurantes");
    expect(container.textContent).not.toContain("Comprobando la versión");
    expect(container.querySelector<HTMLButtonElement>("[data-payment]")!.disabled).toBe(true);
    await act(async () => container.querySelector("button")!.click());
    expect(container.querySelector("[data-basket]")!.textContent).toBe("1");
    await act(async () => { resolvePolicy(compatible); await Promise.resolve(); });
    expect(container.querySelector<HTMLButtonElement>("[data-payment]")!.disabled).toBe(false);
    expect(container.querySelector("[data-basket]")!.textContent).toBe("1");
  });

  it("una actualización obligatoria sigue bloqueando el escaparate y el pago", async () => {
    await renderGate();
    await act(async () => { resolvePolicy({ ...compatible, forceUpdate: true, updateRequired: true }); await Promise.resolve(); });
    expect(container.textContent).toContain("Actualiza la PWA");
    expect(container.querySelector("[data-payment]")).toBeNull();
    expect(container.querySelector("[data-basket]")).toBeNull();
  });

  it("conserva la cesta pero no habilita pagar cuando la actualización obligatoria se difiere", async () => {
    await renderGate();
    await act(async () => container.querySelector("button")!.click());
    await act(async () => window.dispatchEvent(new CustomEvent("piki-sensitive-activity", { detail: { active: true } })));
    await act(async () => { resolvePolicy({ ...compatible, forceUpdate: true, updateRequired: true }); await Promise.resolve(); });
    expect(container.querySelector("[data-basket]")!.textContent).toBe("1");
    expect(container.querySelector<HTMLButtonElement>("[data-payment]")!.disabled).toBe(true);
  });

  it("no cambia el bloqueo inicial de rutas operativas", async () => {
    history.replaceState(null, "", "/admin");
    await renderGate();
    expect(container.textContent).toContain("Comprobando la versión segura");
    expect(container.querySelector("[data-payment]")).toBeNull();
  });

  it("no cambia el bloqueo inicial del contenedor nativo", async () => {
    platform.native = true;
    await renderGate();
    expect(container.textContent).toContain("Comprobando la versión segura");
    expect(container.querySelector("[data-payment]")).toBeNull();
  });
});
