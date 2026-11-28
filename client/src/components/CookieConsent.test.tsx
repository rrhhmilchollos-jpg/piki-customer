// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CookieConsent from "./CookieConsent";

const key = "piki-cookie-consent-v1";
let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.clear();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function renderNotice() {
  await act(async () => root.render(<CookieConsent />));
}

describe("aviso de cookies sin bloqueo de la Home", () => {
  it("reserva el espacio medido para los controles flotantes y lo libera al cerrar", async () => {
    vi.stubGlobal("innerHeight", 812);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(8, 746, 344, 58));
    await renderNotice();
    expect(document.documentElement.style.getPropertyValue("--piki-cookie-clearance")).toBe(`${812 - 746 + 12}px`);
    await act(async () => container.querySelector("button")!.click());
    expect(document.documentElement.style.getPropertyValue("--piki-cookie-clearance")).toBe("");
  });

  it("muestra un aviso compacto, no un modal, con acceso a su política", async () => {
    await renderNotice();
    expect(container.querySelector("aside")).not.toBeNull();
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(container.querySelector('a[href="/legal/cookies"]')).not.toBeNull();
    expect(container.querySelector("aside")?.className).toContain("bottom-[calc(5.5rem+env(safe-area-inset-bottom))]");
  });

  it.each(["accepted", "rejected"])("respeta una decisión previa: %s", async (choice) => {
    localStorage.setItem(key, choice);
    await renderNotice();
    expect(container.innerHTML).toBe("");
  });

  it.each([["Aceptar", "accepted"], ["Rechazar", "rejected"]])("%s guarda la decisión y cierra el aviso", async (label, value) => {
    await renderNotice();
    const button = Array.from(container.querySelectorAll("button")).find((button) => button.textContent === label)!;
    await act(async () => button.click());
    expect(localStorage.getItem(key)).toBe(value);
    expect(container.innerHTML).toBe("");
  });

  it("permite cerrar el aviso aunque el navegador bloquee el almacenamiento", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new DOMException("Blocked", "SecurityError"); });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new DOMException("Blocked", "SecurityError"); });
    await renderNotice();
    expect(container.querySelector("aside")).not.toBeNull();
    await act(async () => container.querySelector("button")!.click());
    expect(container.innerHTML).toBe("");
  });
});
