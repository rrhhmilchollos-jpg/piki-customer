// @vitest-environment jsdom
import { act, createElement, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CheckoutReferralCode } from "./CheckoutReferralCode";
let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
beforeEach(() => { vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true); host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host); });
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals(); });
it("permite introducir y quitar un bono sin mostrar descuento ni éxito antes de la cotización", async () => {
  const changed = vi.fn();
  function Harness() { const [code, setCode] = useState(""); return createElement(CheckoutReferralCode, { code, onChange: next => { changed(next); setCode(next); } }); }
  await act(async () => root.render(createElement(Harness)));
  expect(host.querySelector('label[for="checkout-referral-bonus"]')).not.toBeNull();
  const field = host.querySelector("input")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, "ref-abc-1");
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(changed).toHaveBeenLastCalledWith("REF-ABC-1"); expect(field.value).toBe("REF-ABC-1");
  expect(host.textContent).toContain("solo se aplica si PIKI lo confirma");
  expect(host.textContent).not.toMatch(/aplicado|ahorras|éxito|−5/);
  await act(async () => host.querySelector("button")!.click());
  expect(changed).toHaveBeenLastCalledWith(""); expect(field.value).toBe(""); expect(host.querySelector("button")).toBeNull();
});
