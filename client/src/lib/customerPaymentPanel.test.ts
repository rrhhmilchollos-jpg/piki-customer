/**
 * @vitest-environment jsdom
 */
import { act, createElement, useEffect, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import * as jsxRuntime from "react/jsx-runtime";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const source = readFileSync("client/src/components/AccountHub.tsx", "utf8");
const ast = ts.createSourceFile("AccountHub.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const legacyKey = "piki-payment-methods";

function paymentPanel(storage: { removeItem: (key: string) => void } = localStorage) {
  const declaration = ast.statements.find((node): node is ts.FunctionDeclaration => ts.isFunctionDeclaration(node) && node.name?.text === "PaymentMethodsPanel");
  expect(declaration).toBeDefined();
  const transpiled = ts.transpileModule(declaration!.getText(ast), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const require = (id: string) => {
    if (id === "react/jsx-runtime") return jsxRuntime;
    throw new Error(`Unmocked dependency ${id}`);
  };
  return new Function("require", "exports", "useEffect", "ArrowLeft", "paymentKey", "localStorage", `${transpiled}\nreturn PaymentMethodsPanel;`)(
    require, {}, useEffect, () => createElement("svg"), legacyKey, storage,
  ) as (props: { onBack: () => void }) => ReactNode;
}

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

describe("pantalla de pagos del Cliente sin PAN/CVC", () => {
  it("solo informa del pago Stripe y elimina la pseudocartera sin tocar otros datos de cuenta", async () => {
    const values = new Map([[legacyKey, "legacy metadata"], ["piki-favorites", JSON.stringify(["restaurant"])]]);
    const removeItem = vi.fn((key: string) => { values.delete(key); });
    const onBack = vi.fn();
    await act(async () => { root.render(createElement(paymentPanel({ removeItem }), { onBack })); });

    expect(container.querySelectorAll("form, input, [autocomplete^='cc-']")).toHaveLength(0);
    for (const message of ["Pagos seguros", "Checkout oficial de Stripe", "PaymentSheet", "Bizum se gestiona a través de Stripe", "no guarda el número completo de la tarjeta ni el código CVC"]) {
      expect(container.textContent).toContain(message);
    }
    expect(removeItem).toHaveBeenCalledWith(legacyKey);
    expect(values.has(legacyKey)).toBe(false);
    expect(values.get("piki-favorites")).toBe(JSON.stringify(["restaurant"]));
    await act(async () => container.querySelector("button")!.click());
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("mantiene la información disponible aunque el navegador bloquee la limpieza de almacenamiento", async () => {
    const removeItem = vi.fn(() => { throw new Error("storage blocked"); });
    await act(async () => { root.render(createElement(paymentPanel({ removeItem }), { onBack: vi.fn() })); });
    expect(removeItem).toHaveBeenCalledTimes(1);
    expect(container.querySelectorAll("input, form")).toHaveLength(0);
    expect(container.textContent).toContain("Pagos seguros");
  });

  it("protege contra reintroducir campos PAN/CVC o escrituras de la pseudocartera", () => {
    expect(source).not.toMatch(/cc-number|cc-csc|\bcardNumber\b/);
    expect(source).not.toMatch(/localStorage\.setItem\(paymentKey/);
  });
});
