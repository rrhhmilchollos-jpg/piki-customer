import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const home = readFileSync(new URL("../pages/Home.tsx", import.meta.url), "utf8");
const hook = readFileSync(new URL("../hooks/useCheckoutJingle.ts", import.meta.url), "utf8");
const core = readFileSync(new URL("./checkoutJingle.ts", import.meta.url), "utf8");
const lifecycle = readFileSync(new URL("./checkoutJingleLifecycle.ts", import.meta.url), "utf8");
const activity = readFileSync(new URL("../../../android/app/src/main/java/com/pikidelivery/customer/MainActivity.java", import.meta.url), "utf8");

describe("checkout jingle wiring · static regressions (not E2E)", () => {
  it("starts after request invocation and every pre-existing validation, not during effects/typing", () => {
    const submit = home.slice(home.indexOf("const submitOrder = () =>"), home.indexOf("  return (", home.indexOf("const submitOrder = () =>")));
    const start = submit.indexOf("checkoutJingle.beginPendingFromGesture()");
    expect(start).toBeGreaterThan(submit.indexOf("checkoutMutation.mutate("));
    for (const guard of ["if (!isCustomerCheckoutMethodEnabled(paymentMethod, cashPaymentsEnabled))", "if (!cartRestaurant || !cart.length)", "if (!quoteReady || checkoutMutation.isPending", "if (!deliveryAddressReviewed", "if (!guestPaymentAllowed)", "if (!recipient)", "if (!deliveryLocation)", "if (!isAuthenticated && (!cleanCustomerEmail || !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(cleanCustomerEmail)))"]) {
      expect(submit.indexOf(guard)).toBeGreaterThan(-1);
      expect(submit.indexOf(guard)).toBeLessThan(start);
    }
    expect(home.match(/checkoutJingle\.beginPendingFromGesture\(\)/g)).toHaveLength(1);
    expect(home).toContain("onInputCapture={checkoutJingle.interrupt}");
    expect(home).toContain("onToggle={checkoutJingle.toggleSoundFromGesture}");
  });

  it("stops in hook-level mutation callbacks before redirect, and explicitly on checkout close", () => {
    expect(home).toContain("onSuccess: checkoutJingle.stopPending");
    expect(home).toContain("onError: checkoutJingle.stopPending");
    expect(home).toContain("onSettled: checkoutJingle.stopPending");
    expect(home).toContain("checkoutJingle.stopPending(); setCheckoutOpen(false);");
    expect(home).toContain('window.open(checkoutUrl, "_blank", "noopener,noreferrer")');
    expect(home).toContain("window.location.assign(checkoutUrl)");
  });

  it("observes logout across independent auth hooks and resets session-only consent", () => {
    expect(home).toContain("useIsMutating({ mutationKey: getMutationKey(trpc.auth.logout) })");
    expect(home).toContain("active: checkoutOpen && isAuthenticated && !loggingOut");
    expect(home).toContain("authenticated: isAuthenticated && !loggingOut");
    expect(hook).toContain("if (!active) controller.stopPending()");
    expect(hook).toContain("if (!authenticated)");
    expect(hook).toContain("controller.setEnabledFromGesture(false)");
    expect(hook).toContain("useState(false)");
    expect(hook).not.toContain("localStorage");
    expect(hook).not.toContain("sessionStorage");
  });

  it("cleans up hidden/pagehide/pause/native background and unmount without autoplay on resume", () => {
    for (const event of ["visibilitychange", "pause", "blur", "pagehide", "piki:checkout-background"]) {
      expect(lifecycle).toContain(`addEventListener("${event}"`);
      expect(lifecycle).toContain(`removeEventListener("${event}"`);
    }
    expect(lifecycle).toContain("options.stopPending()");
    expect(hook).toContain("unsubscribe()");
    expect(activity).toContain('getBridge().triggerWindowJSEvent("piki:checkout-background")');
    expect(activity.indexOf('triggerWindowJSEvent("piki:checkout-background")')).toBeLessThan(activity.indexOf("super.onPause()"));
    expect(lifecycle).not.toContain('addEventListener("resume"');
    expect(lifecycle).not.toContain('addEventListener("pageshow"');
  });

  it("preserves the request payload except the authorized customer email, payments, cash availability and amounts, without confirmed-payment speech", () => {
    expect(home).toContain('{ ...quoteInput, address, deliveryLocation, deliveryNote: deliveryNote.trim(), recipientName: cleanRecipientName, recipientPhone: cleanRecipientPhone, ...(cleanCustomerEmail ? { customerEmail: cleanCustomerEmail } : {}), origin: window.location.origin, total, paymentMethod: submittedPaymentMethod, paymentPreference: submittedPaymentMethod === "stripe" ? "card" : undefined, expectation: submittedQuote.expectation }');
    expect(home).toContain("COD_UNAVAILABLE_MESSAGE");
    expect(home).toContain("Banknote");
    expect(home).toContain('isCustomerCheckoutMethodEnabled("cash", cashPaymentsEnabled)');
    for (const source of [hook, core, lifecycle]) {
      expect(source).not.toMatch(/AbortController|fetch\(|speechSynthesis|SpeechSynthesisUtterance|confirmCardPayment|AudioContext|\.volume\s*=/);
    }
    expect(core).toContain('audio.removeAttribute("src")');
    expect(core).toContain("audio.load()");
    expect(core).toContain(".catch(fail)");
  });

  it("ships actual PCM WAV, exactly eight seconds, not a mislabeled 67-second MP3", () => {
    const wav = readFileSync(new URL("../../public/audio/piki_jingle_checkout.wav", import.meta.url));
    expect(wav.toString("ascii", 0, 4)).toBe("RIFF");
    expect(wav.toString("ascii", 8, 12)).toBe("WAVE");
    expect(wav.toString("ascii", 12, 16)).toBe("fmt ");
    expect(wav.readUInt16LE(20)).toBe(1); // PCM
    expect(wav.readUInt16LE(22)).toBe(1); // Mono
    expect(wav.readUInt32LE(24)).toBe(22_050);
    expect(wav.readUInt16LE(34)).toBe(16);
    expect(wav.toString("ascii", 36, 40)).toBe("data");
    const dataBytes = wav.readUInt32LE(40);
    expect(dataBytes / wav.readUInt32LE(28)).toBe(8);
    expect(wav.byteLength).toBeLessThan(400_000);
  });
});
