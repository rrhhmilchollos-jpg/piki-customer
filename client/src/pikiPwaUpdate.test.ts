import { describe, expect, it } from "vitest";
import {
  canNavigateToPikiTarget,
  canUsePikiNetworkUpdateFallback,
  markPikiTargetNavigation,
  readPikiActivatedTarget,
  readPikiUpdateProgress,
  waitForPikiControllerChange,
  waitForPikiWaitingWorker,
  type PikiWorkerPort,
} from "./pikiPwaUpdate";

function worker(state = "installed"): PikiWorkerPort {
  return { state, postMessage: () => undefined };
}

describe("PWA update progress and worker coordination", () => {
  it("accepts only distinct well-formed activated worker identities", () => {
    const current = { surface: "customer", version: "0.2.24", buildId: "current" };
    expect(readPikiActivatedTarget({ type: "PIKI_SW_ACTIVATED", buildId: "next" }, current)?.buildId).toBe("next");
    expect(readPikiActivatedTarget({ type: "PIKI_SW_BUILD_ID", buildId: "next" }, current)?.buildId).toBe("next");
    for (const message of [{ type: "OTHER", buildId: "next" }, { type: "PIKI_SW_ACTIVATED", buildId: "current" }, { type: "PIKI_SW_ACTIVATED", buildId: "" }, { type: "PIKI_SW_ACTIVATED", buildId: "https://wrong.test" }]) expect(readPikiActivatedTarget(message, current)).toBeNull();
  });

  it("writes only a build-scoped reload marker and prevents automatic repeat navigation", () => {
    const data = new Map([["customer-cart", "retain-cart"], ["piki-customer-session", "retain-session"]]);
    const storage = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); } };
    const current = { surface: "customer", version: "0.2.24", buildId: "current" };
    const input = { current, target: { version: "0.2.24", buildId: "next" }, storage, online: true, safe: true };
    expect(canNavigateToPikiTarget(input)).toBe(true);
    expect(markPikiTargetNavigation(storage, "customer", "next")).toBe(true);
    expect(canNavigateToPikiTarget(input)).toBe(false);
    expect(canNavigateToPikiTarget({ ...input, manualRetry: true })).toBe(true);
    expect(data.get("customer-cart")).toBe("retain-cart");
    expect(data.get("piki-customer-session")).toBe("retain-session");
    expect(data.size).toBe(3);
    expect(canNavigateToPikiTarget({ ...input, target: { ...input.target, buildId: "later" }, safe: false })).toBe(false);
  });

  it("fails closed when marker storage is denied instead of allowing a reload loop", () => {
    const storage = { getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("denied"); } };
    const current = { surface: "customer", version: "0.2.24", buildId: "current" };
    expect(canNavigateToPikiTarget({ current, target: { version: "0.2.24", buildId: "next" }, online: true, safe: true, storage })).toBe(false);
    expect(markPikiTargetNavigation(storage, "customer", "next")).toBe(false);
  });

  it("accepts, clamps, and filters progress messages by build", () => {
    expect(readPikiUpdateProgress({ type: "PIKI_SW_UPDATE_PROGRESS", buildId: "next", progress: 42 }, "next")).toBe(42);
    expect(readPikiUpdateProgress({ type: "PIKI_SW_UPDATE_PROGRESS", buildId: "next", progress: -10 }, "next")).toBe(0);
    expect(readPikiUpdateProgress({ type: "PIKI_SW_UPDATE_PROGRESS", buildId: "next", progress: 150 }, "next")).toBe(100);
    expect(readPikiUpdateProgress({ type: "PIKI_SW_UPDATE_PROGRESS", buildId: "old", progress: 80 }, "next")).toBeNull();
    expect(readPikiUpdateProgress({ type: "OTHER_EVENT", buildId: "next", progress: 80 }, "next")).toBeNull();
  });

  it("uses an already waiting worker without waiting for an event", async () => {
    const waiting = worker();
    const registration = { waiting, installing: null };
    await expect(waitForPikiWaitingWorker(registration)).resolves.toBe(waiting);
  });

  it("allows a safe online network fallback only for a distinct release build", () => {
    const current = { surface: "customer", version: "0.2.24", buildId: "old" };
    const target = { version: "0.2.25", buildId: "next" };
    expect(canUsePikiNetworkUpdateFallback({ target, current, online: true, safe: true })).toBe(true);
    expect(canUsePikiNetworkUpdateFallback({ target, current, online: false, safe: true })).toBe(false);
    expect(canUsePikiNetworkUpdateFallback({ target, current, online: true, safe: false })).toBe(false);
    expect(canUsePikiNetworkUpdateFallback({ target: null, current, online: true, safe: true })).toBe(false);
    expect(canUsePikiNetworkUpdateFallback({ target: { ...target, buildId: current.buildId }, current, online: true, safe: true })).toBe(false);
  });

  it("returns false instead of activating when no worker arrives", async () => {
    const listeners = new Map<string, EventListener>();
    const registration = {
      waiting: null,
      installing: null,
      addEventListener: (type: string, listener: EventListener) => listeners.set(type, listener),
      removeEventListener: (type: string) => listeners.delete(type),
    };
    await expect(waitForPikiWaitingWorker(registration, 5)).resolves.toBeNull();
  });

  it("resolves controller activation only after controllerchange", async () => {
    let controller: PikiWorkerPort | null = worker("activated");
    const listeners = new Map<string, EventListener>();
    const container = {
      get controller() { return controller; },
      addEventListener: (type: string, listener: EventListener) => listeners.set(type, listener),
      removeEventListener: (type: string) => listeners.delete(type),
    };
    const previous = controller;
    const pending = waitForPikiControllerChange(container, previous, 100);
    controller = worker("activated");
    listeners.get("controllerchange")?.(new Event("controllerchange"));
    await expect(pending).resolves.toBe(true);
  });
});
