export const MAX_DOCUMENT_BYTES = 25 * 1024 * 1024;
export const DOCUMENT_ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp";
export type FileEntry = { type: string; fileName: string; mimeType: string; sizeBytes: number; sha256: string; contentBase64: string };
const extensions: Record<string, string> = { pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };
const canonicalExtension: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export function documentMime(file: Pick<File, "name" | "type" | "size">): string {
  if (!file.size) throw new Error("El archivo está vacío. Selecciona otro archivo.");
  if (file.size > MAX_DOCUMENT_BYTES) throw new Error("El archivo supera el máximo de 25 MiB (26.214.400 bytes).");
  const declared = file.type.toLowerCase().trim();
  const mime = ({ "image/jpg": "image/jpeg", "application/x-pdf": "application/pdf" } as Record<string, string>)[declared] || declared;
  const extension = file.name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] || "";
  if (canonicalExtension[mime]) {
    if (extension && extensions[extension] !== mime) throw new Error("El nombre y el formato del archivo no coinciden. Usa PDF, JPG, PNG o WebP.");
    return mime;
  }
  if ((!mime || mime === "application/octet-stream") && extensions[extension]) return extensions[extension];
  throw new Error("Formato no admitido. Usa PDF, JPG, PNG o WebP.");
}

export function safeDocumentName(name: string, mime: string, type: string): string {
  const extension = canonicalExtension[mime];
  const clean = name.normalize("NFKC").replace(/[\u0000-\u001f\u007f]/g, "").replace(/[\\/]+/g, "_").replace(/\s+/g, " ").replace(/^\.+/, "").trim();
  const stem = clean.replace(/\.[^.]*$/, "").trim() || `documento-${type}`;
  return `${stem.slice(0, 179 - extension.length)}.${extension}`;
}

function detectedMime(bytes: Uint8Array): string | undefined {
  if (bytes.length >= 5 && String.fromCharCode(...Array.from(bytes.subarray(0, 5))) === "%PDF-") return "application/pdf";
  if (bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "image/jpeg";
  if (bytes.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((value, i) => bytes[i] === value)) return "image/png";
  if (bytes.length >= 12 && String.fromCharCode(...Array.from(bytes.subarray(0, 4))) === "RIFF" && String.fromCharCode(...Array.from(bytes.subarray(8, 12))) === "WEBP") return "image/webp";
}

export async function encodeDocument(file: File, type: string): Promise<FileEntry> {
  const mimeType = documentMime(file);
  // FileReader fallback supports mobile browsers without Blob.arrayBuffer().
  const buffer = typeof file.arrayBuffer === "function" ? await file.arrayBuffer() : await new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(new Error("No se pudo leer el archivo. Selecciónalo de nuevo."));
    reader.readAsArrayBuffer(file);
  });
  const bytes = new Uint8Array(buffer);
  if (detectedMime(bytes) !== mimeType) throw new Error("El contenido no coincide con el formato indicado. Selecciona un PDF, JPG, PNG o WebP válido.");
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  const sha256 = Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, "0")).join("");
  // Bounded chunks avoid huge per-byte concatenation/spread and call-stack limits.
  const chunks: string[] = [];
  for (let i = 0; i < bytes.length; i += 0x8000) chunks.push(String.fromCharCode(...Array.from(bytes.subarray(i, i + 0x8000))));
  return { type, fileName: safeDocumentName(file.name, mimeType, type), mimeType, sizeBytes: file.size, sha256, contentBase64: btoa(chunks.join("")) };
}

export function uploadError(status: number, payload: { error?: string; message?: string }): string {
  if (status === 413) return "El servidor ha rechazado el tamaño de la carga. El máximo es 25 MiB por archivo; contacta con PIKI si tu archivo cumple el límite.";
  if (status === 404 || status === 410) return "El enlace no existe, ha caducado o ha sido revocado. Pide uno nuevo al equipo de PIKI.";
  const errors: Record<string, string> = {
    INVALID_DOCUMENT_UPLOAD: "El servidor no ha aceptado el archivo o los datos. Comprueba el formato (PDF, JPG, PNG o WebP) y el máximo de 25 MiB.",
    DOCUMENT_SIZE_LIMIT_EXCEEDED: "El archivo supera el máximo de 25 MiB.",
    DOCUMENT_MIME_TYPE_NOT_ALLOWED: "Formato no admitido. Usa PDF, JPG, PNG o WebP.",
    DOCUMENT_CONTENT_TYPE_MISMATCH: "El contenido del archivo no coincide con su formato.",
    DOCUMENT_CHECKSUM_MISMATCH: "No se pudo verificar el archivo. Selecciónalo de nuevo.",
    DOCUMENT_SIZE_MISMATCH: "La carga está incompleta. Selecciona el archivo de nuevo.",
    MALWARE_DETECTED: "El archivo ha sido rechazado por seguridad. Selecciona otro archivo.",
    MALWARE_SCANNER_UNAVAILABLE: "El análisis de seguridad no está disponible. Conserva tus archivos e inténtalo más tarde.",
    ONBOARDING_ENCRYPTION_UNAVAILABLE: payload.message || "No se pueden proteger los datos sensibles del expediente en este momento. Conserva tus datos y contacta con PIKI.",
    DOCUMENT_UPLOAD_BUSY: payload.message || "Hay otra carga en curso para este expediente. Espera a que termine antes de continuar.",
  };
  if (payload.error && errors[payload.error]) return errors[payload.error];
  if (status === 503) return "El almacenamiento o el análisis de seguridad no está disponible. Conserva tus archivos e inténtalo más tarde.";
  return payload.message || "No se pudo enviar la documentación. Revisa los datos e inténtalo de nuevo.";
}
