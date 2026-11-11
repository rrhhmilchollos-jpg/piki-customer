type Options = {
  document: EventTarget & { readonly visibilityState: string };
  window: EventTarget;
  interrupt: () => void;
  stopPending: () => void;
};

/** Interruption never resumes automatically when the app returns to foreground. */
export function subscribeCheckoutJingleLifecycle(options: Options) {
  const visibility = () => {
    if (options.document.visibilityState !== "visible") options.interrupt();
  };
  options.document.addEventListener("visibilitychange", visibility);
  options.document.addEventListener("pause", options.interrupt);
  options.window.addEventListener("blur", options.interrupt);
  options.window.addEventListener("pagehide", options.interrupt);
  // MainActivity emits this before onPause; no native plugin/permission needed.
  options.window.addEventListener("piki:checkout-background", options.interrupt);
  return () => {
    options.document.removeEventListener("visibilitychange", visibility);
    options.document.removeEventListener("pause", options.interrupt);
    options.window.removeEventListener("blur", options.interrupt);
    options.window.removeEventListener("pagehide", options.interrupt);
    options.window.removeEventListener("piki:checkout-background", options.interrupt);
    options.stopPending();
  };
}
