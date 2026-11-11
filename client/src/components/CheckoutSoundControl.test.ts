import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CheckoutSoundControl } from "./CheckoutSoundControl";

describe("checkout sound control · React SSR", () => {
  it("renders opt-in by default, without starting audio on mount", () => {
    const onToggle = vi.fn();
    const html = renderToStaticMarkup(createElement(CheckoutSoundControl, { soundEnabled: false, soundUnavailable: false, onToggle }));
    expect(html).toContain('type="button"');
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain("Activar sonido de espera PIKI");
    expect(html).not.toContain("<audio");
    expect(html).not.toContain("autoplay");
    expect(onToggle).not.toHaveBeenCalled();
  });

  it("renders a clear available mute control during pending", () => {
    const html = renderToStaticMarkup(createElement(CheckoutSoundControl, { soundEnabled: true, soundUnavailable: false, onToggle: vi.fn() }));
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain("Silenciar sonido de espera");
    expect(html).not.toContain("disabled");
    expect(html).toContain('aria-describedby="checkout-sound-description"');
    expect(html).toContain("No indica que el pago esté confirmado.");
  });

  it("a media failure is informative, not a checkout-blocking error", () => {
    const html = renderToStaticMarkup(createElement(CheckoutSoundControl, { soundEnabled: false, soundUnavailable: true, onToggle: vi.fn() }));
    expect(html).toContain('role="status"');
    expect(html).toContain("Puedes continuar el pago sin audio.");
    expect(html).not.toContain("disabled");
  });
});
