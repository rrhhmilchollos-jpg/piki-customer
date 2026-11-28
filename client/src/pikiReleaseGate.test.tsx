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
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function renderGate() {
  await act(async () => root.render(<PikiReleaseGate><Storefront /></PikiReleaseGate>));
}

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
