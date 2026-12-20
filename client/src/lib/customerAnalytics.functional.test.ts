// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { act, createElement, useEffect, useRef, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import ts from "typescript";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useLocation } from "wouter";
import { COOKIE_CONSENT_EVENT, COOKIE_CONSENT_KEY, optionalCookiesAccepted } from "./cookiePreferences";
import { anonymizeAnalyticsUrl } from "./customerAnalyticsPrivacy";

// Execute the actual App component with real hooks, without mounting unrelated
// catalogue/auth/operational surfaces. No copied analytics implementation or
// assertions about source spelling: the extracted component emits the payloads.
const app = ts.createSourceFile("App.tsx", readFileSync("client/src/App.tsx", "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const component = app.statements.find((node): node is ts.FunctionDeclaration => ts.isFunctionDeclaration(node) && node.name?.text === "GoogleAnalyticsPageviews");
if (!component) throw new Error("App analytics component not found");
const compiled = ts.transpileModule(component.getText(app), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
}).outputText;
const Pageviews = new Function("useLocation", "useRef", "useState", "useEffect", "optionalCookiesAccepted", "COOKIE_CONSENT_EVENT", "anonymizeAnalyticsUrl", `${compiled}\nreturn GoogleAnalyticsPageviews;`)(
  useLocation, useRef, useState, useEffect, optionalCookiesAccepted, COOKIE_CONSENT_EVENT, anonymizeAnalyticsUrl,
) as () => null;

// Synthetic only. The callback is local; no analytics script or API is loaded.
const token = "synthetic-documentation-token-not-a-credential";
const documentPath = `/repartidores/documentacion/${token}`;
const anonymousPath = "/repartidores/documentacion/:token";
let root: Root;
let container: HTMLDivElement;
let gtag: ReturnType<typeof vi.fn>;
let request: ReturnType<typeof vi.fn>;
let xhr: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.clear();
  window.history.replaceState({}, "", "/");
  document.title = "Synthetic Customer analytics fixture";
  vi.spyOn(document, "referrer", "get").mockReturnValue("");
  gtag = vi.fn();
  Object.defineProperty(window, "gtag", { configurable: true, value: gtag });
  request = vi.fn(() => { throw new Error("Network forbidden in analytics test"); });
  vi.stubGlobal("fetch", request);
  xhr = vi.spyOn(XMLHttpRequest.prototype, "open").mockImplementation(() => { throw new Error("XHR forbidden in analytics test"); });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  expect(request).not.toHaveBeenCalled();
  expect(xhr).not.toHaveBeenCalled();
  delete (window as Window & { gtag?: unknown }).gtag;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function renderAt(path: string, consent?: "accepted" | "rejected") {
  window.history.replaceState({}, "", path);
  if (consent) localStorage.setItem(COOKIE_CONSENT_KEY, consent);
  await act(async () => root.render(createElement(Pageviews)));
}

async function navigate(path: string) {
  await act(async () => { window.history.pushState({}, "", path); });
}

function latestPayload() {
  const call = gtag.mock.calls.at(-1)!;
  expect(call.slice(0, 2)).toEqual(["event", "page_view"]);
  return call[2] as Record<string, string>;
}

describe("Customer analytics real page_view privacy", () => {
  it.each([undefined, "rejected"] as const)("sends nothing without acceptance (%s)", async (consent) => {
    await renderAt(`${documentPath}?token=${token}#${token}`, consent);
    expect(gtag).not.toHaveBeenCalled();
  });

  it.each([
    documentPath,
    `${documentPath}?token=${token}&return=${encodeURIComponent(documentPath)}#${token}`,
    `${documentPath}/?documentToken=${token}#token=${token}`,
    `/repartidores/documentacion/${encodeURIComponent(`${token}/encoded`)}?other=${token}#${token}`,
  ])("anonymizes the actual documentation URL and path: %s", async (path) => {
    await renderAt(path, "accepted");
    expect(gtag).toHaveBeenCalledTimes(1);
    expect(latestPayload()).toMatchObject({
      page_location: `${window.location.origin}${anonymousPath}`,
      page_path: anonymousPath,
      page_referrer: "",
    });
    expect(JSON.stringify(gtag.mock.calls)).not.toContain(token);
    // Only the analytics copy changes: navigation/API routing keeps its token.
    expect(window.location.pathname).toContain(token);
    expect(`${window.location.pathname}${window.location.search}${window.location.hash}`).toBe(path);
  });

  it("anonymizes a documentary document.referrer on initial commercial entry", async () => {
    vi.mocked(Object.getOwnPropertyDescriptor(document, "referrer")!.get!).mockReturnValue(`https://customer.example.test${documentPath}?token=${token}#${token}`);
    await renderAt("/repartidores", "accepted");
    expect(latestPayload().page_referrer).toBe(`https://customer.example.test${anonymousPath}`);
    expect(JSON.stringify(gtag.mock.calls)).not.toContain(token);
  });

  it("does not reintroduce the previous documentary token into a commercial page referrer", async () => {
    await renderAt(`${documentPath}?copy=${token}#${token}`, "accepted");
    await navigate("/partners?utm_source=synthetic#formulario");
    expect(gtag).toHaveBeenCalledTimes(2);
    expect(latestPayload()).toMatchObject({
      page_location: `${window.location.origin}/partners?utm_source=synthetic#formulario`,
      page_path: "/partners",
      page_referrer: `${window.location.origin}${anonymousPath}`,
    });
    expect(JSON.stringify(gtag.mock.calls)).not.toContain(token);
  });

  it.each(["/", "/repartidores", "/partners?utm_source=synthetic#formulario", "/restaurantes/carta-sintetica?restaurant=fixture#carta", "/noticias/articulo-sintetico"])("preserves commercial analytics and navigation: %s", async (path) => {
    vi.mocked(Object.getOwnPropertyDescriptor(document, "referrer")!.get!).mockReturnValue("https://search.example.test/?q=synthetic#results");
    await renderAt(path, "accepted");
    expect(gtag).toHaveBeenCalledTimes(1);
    expect(latestPayload()).toEqual({
      page_title: document.title,
      page_location: `${window.location.origin}${path}`,
      page_path: window.location.pathname,
      page_referrer: "https://search.example.test/?q=synthetic#results",
    });
    expect(`${window.location.pathname}${window.location.search}${window.location.hash}`).toBe(path);
  });

  it("honors accept/revoke/storage events and deduplicates the same URL", async () => {
    await renderAt(`${documentPath}?copy=${token}#${token}`);
    expect(gtag).not.toHaveBeenCalled();
    await act(async () => {
      localStorage.setItem(COOKIE_CONSENT_KEY, "accepted");
      window.dispatchEvent(new Event(COOKIE_CONSENT_EVENT));
    });
    expect(gtag).toHaveBeenCalledTimes(1);
    await act(async () => {
      localStorage.setItem(COOKIE_CONSENT_KEY, "rejected");
      window.dispatchEvent(new Event("storage"));
    });
    await navigate("/partners");
    expect(gtag).toHaveBeenCalledTimes(1);
    await act(async () => {
      localStorage.setItem(COOKIE_CONSENT_KEY, "accepted");
      window.dispatchEvent(new Event("storage"));
    });
    expect(gtag).toHaveBeenCalledTimes(2);
    await act(async () => {
      localStorage.setItem(COOKIE_CONSENT_KEY, "rejected");
      window.dispatchEvent(new Event(COOKIE_CONSENT_EVENT));
    });
    await act(async () => {
      localStorage.setItem(COOKIE_CONSENT_KEY, "accepted");
      window.dispatchEvent(new Event(COOKIE_CONSENT_EVENT));
    });
    expect(gtag).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(gtag.mock.calls)).not.toContain(token);
  });

  it("fails closed when consent storage is unavailable", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new DOMException("Blocked", "SecurityError"); });
    await renderAt(documentPath);
    await navigate("/partners");
    expect(gtag).not.toHaveBeenCalled();
  });

  it("handles missing gtag without emitting requests and retries on a later route", async () => {
    delete (window as Window & { gtag?: unknown }).gtag;
    await renderAt(documentPath, "accepted");
    Object.defineProperty(window, "gtag", { configurable: true, value: gtag });
    await navigate(`${documentPath}-second`);
    expect(gtag).toHaveBeenCalledTimes(1);
    expect(latestPayload().page_path).toBe(anonymousPath);
    expect(JSON.stringify(gtag.mock.calls)).not.toContain(token);
  });
});
