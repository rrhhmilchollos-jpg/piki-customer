import { File } from "node:buffer";
import { createHash, webcrypto } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { documentMime, encodeDocument, MAX_DOCUMENT_BYTES, safeDocumentName, uploadError } from "./riderDocumentUpload";

const asFile = (file: File) => file as unknown as globalThis.File;
afterEach(() => vi.unstubAllGlobals());
describe("documentos de repartidor", () => {
  it("admite exactamente 25 MiB y rechaza 25 MiB + 1 y vacíos antes de leerlos", () => {
    expect(documentMime({ name: "dni.pdf", type: "application/pdf", size: MAX_DOCUMENT_BYTES })).toBe("application/pdf");
    expect(() => documentMime({ name: "dni.pdf", type: "application/pdf", size: MAX_DOCUMENT_BYTES + 1 })).toThrow("25 MiB");
    expect(() => documentMime({ name: "dni.pdf", type: "application/pdf", size: 0 })).toThrow("vacío");
  });
  it.each([["PDF", "application/pdf"], ["jpg", "image/jpeg"], ["jpeg", "image/jpeg"], ["png", "image/png"], ["webp", "image/webp"]])("usa fallback de %s sólo con MIME vacío/genérico", (extension, mime) => {
    expect(documentMime({ name: `archivo.${extension}`, type: "", size: 20 })).toBe(mime);
    expect(documentMime({ name: `archivo.${extension}`, type: "application/octet-stream", size: 20 })).toBe(mime);
  });
  it("rechaza tipos desconocidos y contradicciones MIME/extensión; normaliza alias", () => {
    expect(() => documentMime({ name: "archivo.svg", type: "image/svg+xml", size: 20 })).toThrow("Formato");
    expect(() => documentMime({ name: "archivo.pdf", type: "image/jpeg", size: 20 })).toThrow("no coinciden");
    expect(() => documentMime({ name: "archivo.exe", type: "application/pdf", size: 20 })).toThrow("no coinciden");
    expect(documentMime({ name: "archivo.JPG", type: "image/jpg", size: 20 })).toBe("image/jpeg");
    expect(documentMime({ name: "archivo", type: "application/x-pdf", size: 20 })).toBe("application/pdf");
  });
  it("sanitiza nombres y conserva la extensión canónica y máximo 180 caracteres", () => {
    expect(safeDocumentName("../dni\r\n\\anverso.JPG", "image/jpeg", "identity_front")).toBe("_dni_anverso.jpg");
    expect(safeDocumentName("x".repeat(300) + ".pdf", "application/pdf", "identity_front")).toHaveLength(180);
    expect(safeDocumentName("", "image/webp", "identity_back")).toBe("documento-identity_back.webp");
  });
  it.each([
    ["doc.pdf", "%PDF-1.4\n", "application/pdf"],
    ["doc.JPG", Buffer.from([255, 216, 255, 224]), "image/jpeg"],
    ["doc.png", Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), "image/png"],
    ["doc.webp", "RIFF\x04\x00\x00\x00WEBP", "image/webp"],
  ])("codifica %s con tamaño, SHA256 y base64 fieles sin alterar tipo", async (name, content, mime) => {
    vi.stubGlobal("crypto", webcrypto);
    const bytes = Buffer.from(content);
    const entry = await encodeDocument(asFile(new File([bytes], name, { type: "" })), "identity_front");
    expect(entry).toMatchObject({ type: "identity_front", mimeType: mime, sizeBytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex"), contentBase64: bytes.toString("base64") });
  });
  it("comprueba la firma antes del hash y no confía sólo en la extensión", async () => {
    vi.stubGlobal("crypto", webcrypto);
    await expect(encodeDocument(asFile(new File(["texto local"], "dni.pdf", { type: "" })), "identity_front")).rejects.toThrow("contenido");
  });
  it("traduce errores de tamaño, enlace, validación y seguridad incluso si Render devuelve HTML", () => {
    expect(uploadError(413, {})).toContain("25 MiB");
    expect(uploadError(410, {})).toContain("Pide uno nuevo");
    expect(uploadError(400, { error: "INVALID_DOCUMENT_UPLOAD" })).toContain("25 MiB");
    expect(uploadError(503, {})).toContain("seguridad");
    expect(uploadError(422, { error: "MALWARE_DETECTED" })).toContain("seguridad");
    expect(uploadError(503, { error: "ONBOARDING_ENCRYPTION_UNAVAILABLE", message: "Cifrado pendiente de configuración" })).toBe("Cifrado pendiente de configuración");
    expect(uploadError(503, { error: "ONBOARDING_ENCRYPTION_UNAVAILABLE" })).toContain("datos sensibles");
    expect(uploadError(429, { error: "DOCUMENT_UPLOAD_BUSY" })).toContain("otra carga");
  });
});
