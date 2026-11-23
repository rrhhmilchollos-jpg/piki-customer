import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { copyPromotionCode, PromotionCopyView } from "./PromotionCopy";

describe("copia del código de bienvenida", () => {
  it("confirma solo cuando el portapapeles resuelve", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    expect(await copyPromotionCode("BIENVENIDA", { writeText })).toBe("copied");
    expect(writeText).toHaveBeenCalledExactlyOnceWith("BIENVENIDA");
  });
  it("ofrece copia manual si el portapapeles falta o rechaza el permiso", async () => {
    expect(await copyPromotionCode("BIENVENIDA")).toBe("manual");
    expect(await copyPromotionCode("BIENVENIDA", { writeText: vi.fn().mockRejectedValue(new Error("denied")) })).toBe("manual");
  });
  it("tiene botón con nombre accesible, foco visible y región de estado", () => {
    const html = renderToStaticMarkup(createElement(PromotionCopyView, { code: "BIENVENIDA", status: "idle", onCopy: () => {} }));
    expect(html).toContain('type="button"');
    expect(html).toContain('aria-label="Copiar código BIENVENIDA"');
    expect(html).toContain('focus-visible:outline');
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-live="polite"');
    expect(html).not.toContain("Código copiado");
  });
  it("presenta confirmación real y campo etiquetado y seleccionable en el fallback", () => {
    const render = (status: "copied" | "manual") => renderToStaticMarkup(createElement(PromotionCopyView, { code: "BIENVENIDA", status, onCopy: () => {} }));
    expect(render("copied")).toContain("Código copiado");
    const manual = render("manual");
    expect(manual).toContain("No se pudo copiar automáticamente");
    expect(manual).toContain("Código de promoción para copiar manualmente");
    expect(manual).toContain('readOnly=""');
    expect(manual).toContain('value="BIENVENIDA"');
    expect(manual).not.toContain("Código copiado");
  });
});
