export const CHECKOUT_JINGLE_URL = "/audio/piki_jingle_checkout.wav";
// This is an audio-only ceiling, NOT a checkout timeout or payment cancellation.
export const CHECKOUT_JINGLE_MAX_MS = 30_000;

type AudioPort = Pick<HTMLAudioElement,
  "loop" | "preload" | "play" | "pause" | "load" | "removeAttribute" |
  "addEventListener" | "removeEventListener"
>;

type Options = {
  createAudio?: () => AudioPort;
  now?: () => number;
  onUnavailable?: () => void;
};

/** No media, timers, storage, network or playback until an explicit gesture. */
export function createCheckoutJingle(options: Options = {}) {
  const createAudio = options.createAudio ?? (() => new Audio(CHECKOUT_JINGLE_URL));
  const now = options.now ?? (() => performance.now());
  let enabled = false;
  let pending = false;
  let interrupted = false;
  let deadline = 0;
  let current: AudioPort | null = null;
  let removeErrorListener: (() => void) | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function releaseMedia(audio: AudioPort) {
    // load() aborts a pending play/download after clearing src; never force volume.
    try { audio.pause(); } catch { /* audio cannot block checkout */ }
    try { audio.removeAttribute("src"); } catch { /* best effort */ }
    try { audio.load(); } catch { /* best effort */ }
  }

  function release() {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    removeErrorListener?.();
    removeErrorListener = null;
    const audio = current;
    current = null;
    if (audio) releaseMedia(audio);
  }

  function playFromGesture() {
    if (!enabled || !pending || interrupted || current) return;
    const remainingMs = deadline - now();
    if (remainingMs <= 0) return;
    let audio: AudioPort | null = null;
    const fail = () => {
      if (!audio || current === audio) {
        enabled = false;
        release();
        options.onUnavailable?.();
      }
    };
    try {
      audio = createAudio();
      current = audio;
      audio.loop = true;
      audio.preload = "none";
      audio.addEventListener("error", fail);
      removeErrorListener = () => {
        try { audio?.removeEventListener("error", fail); } catch { /* best effort */ }
      };
      timer = setTimeout(() => {
        interrupted = true;
        release();
      }, remainingMs);
      const startedAudio = audio;
      // Never await media before submitting/redirecting. Catch autoplay/decode failures.
      void Promise.resolve(audio.play()).then(() => {
        // Some engines resolve play late, after cancel/unmount. Do not revive it.
        if (current !== startedAudio) releaseMedia(startedAudio);
      }).catch(fail);
    } catch { fail(); }
  }

  return {
    beginPendingFromGesture() {
      release();
      pending = true;
      interrupted = false;
      deadline = now() + CHECKOUT_JINGLE_MAX_MS;
      playFromGesture();
    },
    setEnabledFromGesture(value: boolean) {
      enabled = value;
      if (!value) release();
      else {
        // A new explicit gesture may resume an interrupted request, never extend it.
        interrupted = false;
        playFromGesture();
      }
    },
    stopPending() {
      pending = false;
      interrupted = false;
      release();
    },
    interrupt() {
      interrupted = true;
      release();
    },
  };
}
