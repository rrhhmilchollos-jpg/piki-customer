// @vitest-environment jsdom
import { File as NodeFile } from "node:buffer";
import { webcrypto } from "node:crypto";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import RiderDocumentation from "./RiderDocumentation";

const token = "A".repeat(43); // Exclusivamente fixture local: fetch siempre simulado.
const requirements = [
  { type: "identity_front", inputMode: "file", label: "DNI anverso" },
  { type: "identity_back", inputMode: "file", label: "DNI reverso" },
  { type: "nss", inputMode: "form", label: "Número de Seguridad Social" },
];
const json = (body: unknown, status = 201) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const pdf = (name = "documento.pdf", type = "application/pdf") => new NodeFile(["%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\n%%EOF"], name, { type });

describe("envío documental desde la SPA real", () => {
  let container: HTMLDivElement; let root: Root; let request: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    window.history.replaceState({}, "", `/repartidores/documentacion/${token}`);
    vi.stubGlobal("crypto", webcrypto);
    request = vi.fn().mockResolvedValue(json({ request: { recipientName: "Rider de prueba", requirements } }, 200));
    vi.stubGlobal("fetch", request);
    container = document.createElement("div"); document.body.append(container); root = createRoot(container);
  });
  afterEach(async () => { await act(async () => root.unmount()); container.remove(); window.history.replaceState({}, "", "/"); vi.unstubAllGlobals(); });
  const render = async () => { await act(async () => { root.render(<RiderDocumentation />); }); };
  const choose = async (type: string, file = pdf()) => {
    const input = container.querySelector<HTMLInputElement>(`#file-${type}`)!;
    Object.defineProperty(input, "files", { configurable: true, value: [file] });
    await act(async () => input.dispatchEvent(new Event("change", { bubbles: true })));
  };
  const fill = async (type: string, value: string) => {
    const input = container.querySelector<HTMLInputElement>(`#field-${type}`)!;
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value); input.dispatchEvent(new Event("input", { bubbles: true })); });
  };
  const send = async () => {
    await act(async () => { container.querySelector<HTMLButtonElement>("button")!.click(); });
    for (let attempt = 0; attempt < 100; attempt += 1) {
      await act(async () => { await new Promise((resolve) => setTimeout(resolve, 10)); });
      if (!container.querySelector<HTMLButtonElement>("button")!.textContent?.startsWith("Enviando")) return;
    }
    throw new Error("El envío simulado no ha terminado");
  };
  const posts = () => request.mock.calls.filter((call) => call[1]?.method === "POST");

  it("selecciona dos PDF, mantiene NSS como texto y envía un archivo por POST secuencial directamente a API", async () => {
    let active = 0; let maxActive = 0;
    request.mockImplementation(async (_url: string, init?: RequestInit) => {
      if (!init?.method) return json({ request: { recipientName: "Prueba", requirements } }, 200);
      active++; maxActive = Math.max(maxActive, active); await new Promise((resolve) => setTimeout(resolve, 5)); active--;
      return json({ message: "recibido" });
    });
    await render(); expect(container.querySelector("#field-nss")?.getAttribute("type")).toBe("text");
    expect(container.querySelector("#file-nss")).toBeNull();
    await fill("nss", "281234567890"); await choose("identity_front", pdf("DNI.PDF", "")); await choose("identity_back"); await send();
    expect(posts()).toHaveLength(2); expect(maxActive).toBe(1);
    const bodies = posts().map((call) => JSON.parse(call[1].body));
    expect(bodies.map((body) => body.documents.length)).toEqual([1, 1]);
    expect(bodies.map((body) => body.batchContinues)).toEqual([true, false]);
    expect(bodies[0].responses).toEqual([{ type: "nss", value: "281234567890" }]); expect(bodies[1].responses).toEqual([]);
    expect(bodies[0].documents[0]).toMatchObject({ type: "identity_front", mimeType: "application/pdf", fileName: "DNI.pdf" });
    expect(posts()[0][0]).toBe(`https://api.pikidelivery.com/api/v1/public/document-requests/${token}/documents`);
    expect(container.textContent).toContain("Documentación recibida");
    await send(); expect(posts()).toHaveLength(2); // Éxito no permite doble notificación por doble clic.
  });
  it("conserva el primer archivo y NSS confirmados y reintenta sólo el segundo después de un 400", async () => {
    let count = 0;
    request.mockImplementation(async (_url: string, init?: RequestInit) => {
      if (!init?.method) return json({ request: { recipientName: "Prueba", requirements } }, 200);
      count++; return count === 2 ? json({ error: "INVALID_DOCUMENT_UPLOAD" }, 400) : json({});
    });
    await render(); await fill("nss", "281234567890"); await choose("identity_front"); await choose("identity_back"); await send();
    expect(posts()).toHaveLength(2); expect(container.textContent).toContain("1 envío(s) confirmado(s)"); expect(container.textContent).toContain("25 MiB");
    await send(); expect(posts()).toHaveLength(3);
    const retry = JSON.parse(posts()[2][1].body); expect(retry.documents.map((entry: { type: string }) => entry.type)).toEqual(["identity_back"]); expect(retry.responses).toEqual([]); expect(retry.batchContinues).toBe(false);
  });
  it("reconoce tipos ya recibidos y NSS completed sin revelar ni reenviar su valor", async () => {
    request.mockImplementation(async (_url: string, init?: RequestInit) => init?.method ? json({}) : json({ request: { recipientName: "Prueba", requirements, uploadedTypes: ["identity_front"], formResponses: [{ type: "nss", value: "", completed: true }] } }, 200));
    await render(); await choose("identity_back"); await send();
    expect(posts()).toHaveLength(1); expect(JSON.parse(posts()[0][1].body).responses).toEqual([]); expect(container.textContent).toContain("Documentación recibida");
  });
  it("no envía archivos demasiado grandes ni formatos no admitidos y usa accept/id/name exactos", async () => {
    await render(); const input = container.querySelector<HTMLInputElement>("#file-identity_front")!;
    expect(input.name).toBe("identity_front"); expect(input.accept).toContain("image/webp"); expect(input.accept).not.toContain("image/*");
    const large = pdf(); Object.defineProperty(large, "size", { value: 25 * 1024 * 1024 + 1 }); await choose("identity_front", large);
    expect(container.textContent).toContain("25 MiB"); expect(posts()).toHaveLength(0);
    await choose("identity_front", new NodeFile(["texto"], "documento.txt", { type: "text/plain" })); expect(container.textContent).toContain("Formato no admitido");
  });
  it("no reenvía automáticamente una carga ambigua y permite confirmar mediante el estado público simulado", async () => {
    let reads = 0;
    request.mockImplementation(async (_url: string, init?: RequestInit) => {
      if (init?.method) throw new TypeError("Conexión perdida");
      reads++; return json({ request: { recipientName: "Prueba", requirements, uploadedTypes: reads > 1 ? ["identity_front"] : [] } }, 200);
    });
    await render(); await fill("nss", "281234567890"); await choose("identity_front"); await choose("identity_back"); await send();
    expect(posts()).toHaveLength(1); expect(container.textContent).toContain("no se reenviará nada automáticamente"); await send(); expect(posts()).toHaveLength(1);
    await act(async () => Array.from(container.querySelectorAll("button")).find((button) => button.textContent === "Actualizar estado")!.click());
    expect(container.textContent).toContain("El archivo ya fue recibido"); expect(posts()).toHaveLength(1);
  });
});
