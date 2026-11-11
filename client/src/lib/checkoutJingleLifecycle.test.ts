import { MutationObserver, QueryClient } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createCheckoutJingle } from "./checkoutJingle";
import { subscribeCheckoutJingleLifecycle } from "./checkoutJingleLifecycle";

function fixture() {
  const audio = {
    loop: false, preload: "none", play: vi.fn().mockResolvedValue(undefined),
    pause: vi.fn(), load: vi.fn(), removeAttribute: vi.fn(),
    addEventListener: vi.fn(), removeEventListener: vi.fn(),
  };
  const controller = createCheckoutJingle({ createAudio: () => audio });
  controller.setEnabledFromGesture(true);
  controller.beginPendingFromGesture();
  return { audio, controller };
}

afterEach(() => vi.useRealTimers());

describe("checkout audio lifecycle listeners (real EventTargets, no browser/network)", () => {
  it.each(["blur", "pagehide", "piki:checkout-background"])("stops on window %s", (name) => {
    const f = fixture();
    const win = new EventTarget();
    const doc = Object.assign(new EventTarget(), { visibilityState: "visible" });
    const cleanup = subscribeCheckoutJingleLifecycle({ document: doc, window: win, interrupt: f.controller.interrupt, stopPending: f.controller.stopPending });
    win.dispatchEvent(new Event(name));
    expect(f.audio.pause).toHaveBeenCalledTimes(1);
    expect(f.audio.removeAttribute).toHaveBeenCalledWith("src");
    expect(f.audio.load).toHaveBeenCalledTimes(1);
    cleanup();
  });

  it("pauses on hidden/pause and never resumes on visible/pageshow", () => {
    const f = fixture();
    const win = new EventTarget();
    const doc = Object.assign(new EventTarget(), { visibilityState: "visible" });
    const cleanup = subscribeCheckoutJingleLifecycle({ document: doc, window: win, interrupt: f.controller.interrupt, stopPending: f.controller.stopPending });
    doc.dispatchEvent(new Event("visibilitychange"));
    expect(f.audio.pause).not.toHaveBeenCalled();
    doc.visibilityState = "hidden";
    doc.dispatchEvent(new Event("visibilitychange"));
    expect(f.audio.pause).toHaveBeenCalledTimes(1);
    doc.visibilityState = "visible";
    doc.dispatchEvent(new Event("visibilitychange"));
    win.dispatchEvent(new Event("pageshow"));
    expect(f.audio.play).toHaveBeenCalledTimes(1);
    cleanup();

    const second = fixture();
    const unsubscribe = subscribeCheckoutJingleLifecycle({ document: doc, window: win, interrupt: second.controller.interrupt, stopPending: second.controller.stopPending });
    doc.dispatchEvent(new Event("pause"));
    expect(second.audio.pause).toHaveBeenCalledTimes(1);
    unsubscribe();
  });

  it("unmount stops pending and removes every listener (no callbacks after cleanup)", () => {
    const doc = Object.assign(new EventTarget(), { visibilityState: "hidden" });
    const win = new EventTarget();
    const interrupt = vi.fn();
    const stopPending = vi.fn();
    const cleanup = subscribeCheckoutJingleLifecycle({ document: doc, window: win, interrupt, stopPending });
    cleanup();
    for (const event of ["visibilitychange", "pause"]) doc.dispatchEvent(new Event(event));
    for (const event of ["blur", "pagehide", "piki:checkout-background"]) win.dispatchEvent(new Event(event));
    expect(interrupt).not.toHaveBeenCalled();
    expect(stopPending).toHaveBeenCalledTimes(1);
  });
});

describe("checkout mutation callback order · actual React Query observer, synthetic deferred request", () => {
  it.each(["success", "error"])("releases audio before per-call %s redirect/error callbacks", async (outcome) => {
    const f = fixture();
    const queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
    let resolveRequest!: (value: string) => void;
    let rejectRequest!: (error: Error) => void;
    const request = new Promise<string>((resolve, reject) => { resolveRequest = resolve; rejectRequest = reject; });
    const observer = new MutationObserver(queryClient, {
      mutationFn: () => request,
      onSuccess: f.controller.stopPending,
      onError: f.controller.stopPending,
      onSettled: f.controller.stopPending,
    });
    const perCall = vi.fn(() => {
      expect(f.audio.pause).toHaveBeenCalled();
      expect(f.audio.removeAttribute).toHaveBeenCalledWith("src");
      expect(f.audio.load).toHaveBeenCalled();
    });
    const unsubscribe = observer.subscribe(() => undefined);
    const operation = observer.mutate(undefined, { onSuccess: perCall, onError: perCall });
    const settled = operation.catch(() => undefined);
    await Promise.resolve();
    expect(observer.getCurrentResult().isPending).toBe(true);
    expect(f.audio.pause).not.toHaveBeenCalled();
    if (outcome === "success") resolveRequest("synthetic-local-response");
    else rejectRequest(new Error("synthetic request timeout"));
    await settled;
    expect(perCall).toHaveBeenCalledTimes(1);
    expect(observer.getCurrentResult().isPending).toBe(false);
    unsubscribe();
    queryClient.clear();
  });
});
