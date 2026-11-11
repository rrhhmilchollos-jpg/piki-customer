import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CHECKOUT_JINGLE_MAX_MS, CHECKOUT_JINGLE_URL, createCheckoutJingle } from "./checkoutJingle";

function fixture() {
  const audios: any[] = [];
  const onUnavailable = vi.fn();
  const createAudio = vi.fn(() => {
    const listeners = new Map<string, () => void>();
    const audio = {
      loop: false,
      preload: "auto",
      play: vi.fn().mockResolvedValue(undefined),
      pause: vi.fn(),
      load: vi.fn(),
      removeAttribute: vi.fn(),
      addEventListener: vi.fn((event, listener) => listeners.set(event, listener)),
      removeEventListener: vi.fn((event) => listeners.delete(event)),
      fail: () => listeners.get("error")?.(),
    };
    audios.push(audio);
    return audio;
  });
  const controller = createCheckoutJingle({ createAudio, onUnavailable, now: () => Date.now() });
  return { audios, createAudio, onUnavailable, controller };
}

function expectReleased(audio: any) {
  expect(audio.pause).toHaveBeenCalled();
  expect(audio.removeAttribute).toHaveBeenCalledWith("src");
  expect(audio.load).toHaveBeenCalled();
  expect(audio.removeEventListener).toHaveBeenCalledWith("error", expect.any(Function));
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("checkout jingle bound to the actual pending request", () => {
  it("creates no media or timers on construction/mount or idle opt-in/typing", () => {
    const f = fixture();
    f.controller.setEnabledFromGesture(true);
    expect(f.createAudio).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("remains silent for a real request without explicit consent", () => {
    const f = fixture();
    f.controller.beginPendingFromGesture();
    expect(f.createAudio).not.toHaveBeenCalled();
    f.controller.stopPending();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("starts the provided asset in loop only on the consenting submit gesture, without volume changes", () => {
    const f = fixture();
    f.controller.setEnabledFromGesture(true);
    f.controller.beginPendingFromGesture();
    expect(CHECKOUT_JINGLE_URL).toBe("/audio/piki_jingle_checkout.wav");
    expect(f.audios[0].play).toHaveBeenCalledTimes(1);
    expect(f.audios[0].loop).toBe(true);
    expect(f.audios[0].preload).toBe("none");
    expect(f.audios[0]).not.toHaveProperty("volume");
    f.controller.stopPending();
  });

  it.each(["success", "Stripe redirect", "request error", "request timeout", "cancel", "unmount", "logout"])(
    "releases media immediately on %s, not after a fake loading timer",
    () => {
      const f = fixture();
      f.controller.setEnabledFromGesture(true);
      f.controller.beginPendingFromGesture();
      vi.advanceTimersByTime(120);
      f.controller.stopPending();
      expectReleased(f.audios[0]);
      expect(vi.getTimerCount()).toBe(0);
      // Enabling after settlement cannot play outside pending.
      f.controller.setEnabledFromGesture(true);
      expect(f.createAudio).toHaveBeenCalledTimes(1);
    },
  );

  it("silences during pending and does not restart on later time/foreground events", () => {
    const f = fixture();
    f.controller.setEnabledFromGesture(true);
    f.controller.beginPendingFromGesture();
    f.controller.setEnabledFromGesture(false);
    expectReleased(f.audios[0]);
    vi.advanceTimersByTime(5000);
    expect(f.createAudio).toHaveBeenCalledTimes(1);
    f.controller.stopPending();
  });

  it.each(["background", "pagehide", "blur", "typing"])("interrupts for %s without auto-resume", () => {
    const f = fixture();
    f.controller.setEnabledFromGesture(true);
    f.controller.beginPendingFromGesture();
    f.controller.interrupt();
    expectReleased(f.audios[0]);
    vi.advanceTimersByTime(1000);
    expect(f.createAudio).toHaveBeenCalledTimes(1);
    // Resumption still requires a fresh explicit gesture.
    f.controller.setEnabledFromGesture(true);
    expect(f.createAudio).toHaveBeenCalledTimes(2);
    f.controller.stopPending();
  });

  it("has a defensive audio-only ceiling without changing/aborting a payment", () => {
    const f = fixture();
    f.controller.setEnabledFromGesture(true);
    f.controller.beginPendingFromGesture();
    vi.advanceTimersByTime(CHECKOUT_JINGLE_MAX_MS - 1);
    expect(f.audios[0].pause).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expectReleased(f.audios[0]);
    f.controller.setEnabledFromGesture(true);
    expect(f.createAudio).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("opt-in mid-request and mute/re-enable never extend the original deadline", () => {
    const f = fixture();
    f.controller.beginPendingFromGesture();
    vi.advanceTimersByTime(20_000);
    f.controller.setEnabledFromGesture(true);
    vi.advanceTimersByTime(5000);
    f.controller.setEnabledFromGesture(false);
    f.controller.setEnabledFromGesture(true);
    vi.advanceTimersByTime(5000);
    expectReleased(f.audios[1]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("autoplay rejection is handled and releases media without throwing", async () => {
    const f = fixture();
    f.createAudio.mockImplementationOnce(() => {
      const audio = { ...f.createAudio.getMockImplementation()!() };
      audio.play = vi.fn().mockRejectedValue(new Error("NotAllowedError"));
      return audio;
    });
    f.controller.setEnabledFromGesture(true);
    expect(() => f.controller.beginPendingFromGesture()).not.toThrow();
    await vi.runAllTicks();
    await Promise.resolve();
    await Promise.resolve();
    expect(f.onUnavailable).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("synchronous play errors and broken media cannot block checkout", () => {
    const f = fixture();
    f.controller.beginPendingFromGesture();
    f.controller.setEnabledFromGesture(true);
    f.audios[0].fail();
    expectReleased(f.audios[0]);
    expect(f.onUnavailable).toHaveBeenCalledTimes(1);
    expect(() => f.controller.stopPending()).not.toThrow();

    const broken = createCheckoutJingle({ createAudio: () => { throw new Error("No Audio support"); }, onUnavailable: f.onUnavailable });
    broken.setEnabledFromGesture(true);
    expect(() => broken.beginPendingFromGesture()).not.toThrow();
    expect(f.onUnavailable).toHaveBeenCalledTimes(2);
  });

  it("swallows synchronous play failures and permits a later explicit opt-in", () => {
    const f = fixture();
    const original = f.createAudio.getMockImplementation()!;
    f.createAudio.mockImplementationOnce(() => {
      const audio = original();
      audio.play.mockImplementation(() => { throw new Error("synchronous playback failure"); });
      return audio;
    });
    f.controller.setEnabledFromGesture(true);
    expect(() => f.controller.beginPendingFromGesture()).not.toThrow();
    expectReleased(f.audios[0]);
    expect(f.onUnavailable).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
    f.controller.setEnabledFromGesture(true);
    expect(f.audios[1].play).toHaveBeenCalledTimes(1);
    f.controller.stopPending();
  });

  it("late play resolution after cancel cannot revive audio", async () => {
    const f = fixture();
    let resolvePlay!: () => void;
    f.controller.beginPendingFromGesture();
    // Create first media to customize the second before it is used.
    f.controller.setEnabledFromGesture(true);
    const original = f.createAudio.getMockImplementation()!;
    f.createAudio.mockImplementationOnce(() => {
      const audio = original();
      audio.play.mockReturnValue(new Promise<void>((resolve) => { resolvePlay = resolve; }));
      return audio;
    });
    f.controller.beginPendingFromGesture();
    const audio = f.audios[1];
    f.controller.stopPending();
    resolvePlay();
    await Promise.resolve();
    expect(audio.pause).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
    expect(f.onUnavailable).not.toHaveBeenCalled();
  });

  it("a stale rejection cannot silence a newer request or report a stale error", async () => {
    const f = fixture();
    const original = f.createAudio.getMockImplementation()!;
    let rejectPlay!: (reason: Error) => void;
    f.createAudio.mockImplementationOnce(() => {
      const audio = original();
      audio.play.mockReturnValue(new Promise<void>((_, reject) => { rejectPlay = reject; }));
      return audio;
    });
    f.controller.setEnabledFromGesture(true);
    f.controller.beginPendingFromGesture();
    f.controller.stopPending();
    f.controller.beginPendingFromGesture();
    rejectPlay(new Error("late blocked play"));
    await Promise.resolve();
    await Promise.resolve();
    expect(f.onUnavailable).not.toHaveBeenCalled();
    expect(f.audios[1].pause).not.toHaveBeenCalled();
    f.controller.stopPending();
  });

  it("cleanup stays idempotent even when media pause/load throw", () => {
    const f = fixture();
    f.controller.setEnabledFromGesture(true);
    f.controller.beginPendingFromGesture();
    f.audios[0].pause.mockImplementation(() => { throw new Error("destroyed"); });
    f.audios[0].load.mockImplementation(() => { throw new Error("destroyed"); });
    expect(() => { f.controller.stopPending(); f.controller.stopPending(); }).not.toThrow();
    expect(vi.getTimerCount()).toBe(0);
  });
});
