// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Route, Switch } from "wouter";
import RiderDocumentation from "./RiderDocumentation";
import { anonymizeAnalyticsUrl } from "../lib/customerAnalyticsPrivacy";

const config = JSON.parse(readFileSync("vercel.json", "utf8"));
const appSource = readFileSync("client/src/App.tsx", "utf8");
const source = "/repartidores/documentacion/:token([A-Za-z0-9_-]+)";
// Fixture determinista, no es un token válido ni se envía a ningún servicio.
const token = "A".repeat(43);
const path = `/repartidores/documentacion/${token}`;

describe("rewrite Vercel para documentación de repartidores", () => {
  it("sirve solo el shell principal con una captura anónima y noindex", () => {
    expect(config.rewrites.filter((rule: { source: string }) => rule.source === source)).toEqual([
      { source, destination: "/" },
    ]);
    expect(config.headers.filter((rule: { source: string }) => rule.source === source)).toEqual([
      { source, headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
    ]);
    expect(appSource).toContain('<Route path="/repartidores/documentacion/:token" component={RiderDocumentationPage} />');
    expect(path).toBe(`/repartidores/documentacion/${token}`);
    for (const other of ["/repartidores", "/repartidores/documentacion", "/repartidores/documentacion/", `${path}/extra`, "/api/v1/catalog/events"]) {
      expect(other).not.toBe(path);
    }
  });

  it("conserva las rutas existentes y las cabeceras globales de seguridad", () => {
    expect(config.trailingSlash).toBe(false);
    expect(config.rewrites).toEqual(expect.arrayContaining([
      { source: "/repartidores", destination: "/repartidores/index.html" },
      { source: "/repartidores/", destination: "/repartidores/index.html" },
      { source: "/api/v1/:path*", destination: "https://api.pikidelivery.com/api/v1/:path*" },
    ]));
    const security = config.headers.find((rule: { source: string }) => rule.source === "/(.*)");
    expect(security.headers).toEqual(expect.arrayContaining([
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'" },
    ]));
  });
});

describe("ruta React de documentación", () => {
  let container: HTMLDivElement;
  let root: Root;
  let request: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    window.history.replaceState({}, "", path);
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    request = vi.fn().mockResolvedValue({ ok: false });
    vi.stubGlobal("fetch", request);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    window.history.replaceState({}, "", "/");
    vi.unstubAllGlobals();
  });
  it("resuelve la ruta dinámica y consulta la API simulada, no la landing", async () => {
    await act(async () => {
      root.render(<Switch><Route path="/repartidores"><p>Landing</p></Route><Route path="/repartidores/documentacion/:token" component={RiderDocumentation} /></Switch>);
    });
    expect(request).toHaveBeenCalledTimes(1);
    expect(String(request.mock.calls[0][0])).toMatch(new RegExp(`/api/v1/public/document-requests/${token}$`));
    expect(container.textContent).toContain("El enlace no existe o ha caducado.");
    expect(container.textContent).not.toContain("Landing");
  });

  it("renderiza y envía únicamente los requisitos devueltos por la solicitud", async () => {
    request = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ request: { recipientName: "Rider sintético", message: "Completa solo lo solicitado", requirements: [
        { type: "identity", inputMode: "file", label: "Identidad" },
        { type: "shifts", inputMode: "form", label: "Turnos" },
      ] } }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ received: true }) });
    vi.stubGlobal("fetch", request);
    await act(async () => { root.render(<Switch><Route path="/repartidores/documentacion/:token" component={RiderDocumentation} /></Switch>); });
    expect(container.textContent).toContain("Identidad");
    expect(container.textContent).toContain("Turnos");
    expect(container.textContent).not.toContain("Carné de conducir");
    expect(container.textContent).not.toContain("Número de Seguridad Social");
  });
});

describe("privacidad de analítica en enlaces documentales", () => {
  it("anonimiza el token en page_location y page_path", () => {
    expect(appSource).toContain('"/repartidores/documentacion/:token"');
    expect(appSource).toContain("page_location: anonymizeAnalyticsUrl(window.location.href)");
    expect(appSource).toContain("page_path: anonymizeAnalyticsUrl(location)");
    expect(appSource).toContain("page_referrer: anonymizeAnalyticsUrl(");
    for (const suffix of ["", "?secret=private", "#private", "?secret=private#private"]) {
      expect(anonymizeAnalyticsUrl(`https://pikidelivery.com${path}${suffix}`)).toBe("https://pikidelivery.com/repartidores/documentacion/:token");
      expect(anonymizeAnalyticsUrl(`${path}${suffix}`)).toBe("/repartidores/documentacion/:token");
    }
    expect(appSource).toContain("lastPage.current = currentUrl");
  });
});
