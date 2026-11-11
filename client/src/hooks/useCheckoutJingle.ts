import { useCallback, useEffect, useRef, useState } from "react";
import { createCheckoutJingle } from "../lib/checkoutJingle";
import { subscribeCheckoutJingleLifecycle } from "../lib/checkoutJingleLifecycle";

type Options = { active: boolean; authenticated: boolean };

export function useCheckoutJingle({ active, authenticated }: Options) {
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [soundUnavailable, setSoundUnavailable] = useState(false);
  const mounted = useRef(false);
  const controllerRef = useRef<ReturnType<typeof createCheckoutJingle> | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = createCheckoutJingle({
      onUnavailable: () => {
        if (!mounted.current) return;
        setSoundEnabled(false);
        setSoundUnavailable(true);
      },
    });
  }
  const controller = controllerRef.current;
  const stopPending = useCallback(() => controller.stopPending(), [controller]);
  const interrupt = useCallback(() => controller.interrupt(), [controller]);

  useEffect(() => {
    mounted.current = true;
    const unsubscribe = subscribeCheckoutJingleLifecycle({ document, window, interrupt, stopPending });
    return () => {
      mounted.current = false;
      unsubscribe();
    };
  }, [interrupt, stopPending]);

  useEffect(() => {
    if (!active) controller.stopPending();
    if (!authenticated) {
      controller.setEnabledFromGesture(false);
      setSoundEnabled(false);
    }
  }, [active, authenticated, controller]);

  const beginPendingFromGesture = useCallback(() => {
    if (active && document.visibilityState === "visible") controller.beginPendingFromGesture();
  }, [active, controller]);

  const toggleSoundFromGesture = useCallback(() => {
    if (!active || document.visibilityState !== "visible") return;
    const enabled = !soundEnabled;
    setSoundEnabled(enabled);
    setSoundUnavailable(false);
    // When idle this only records consent, with no playback or preload.
    controller.setEnabledFromGesture(enabled);
  }, [active, controller, soundEnabled]);

  return { soundEnabled, soundUnavailable, toggleSoundFromGesture, beginPendingFromGesture, stopPending, interrupt };
}
