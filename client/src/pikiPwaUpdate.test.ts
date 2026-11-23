import { describe, expect, it } from "vitest";
import {
  canUsePikiNetworkUpdateFallback,
  readPikiUpdateProgress,
  waitForPikiControllerChange,
  waitForPikiWaitingWorker,
  type PikiWorkerPort,
} from "./pikiPwaUpdate";

function worker(state = "installed"): PikiWorkerPort {
  return { state, postMessage: () => undefined };
}

describe("PWA update progress and worker coordination", () => {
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
