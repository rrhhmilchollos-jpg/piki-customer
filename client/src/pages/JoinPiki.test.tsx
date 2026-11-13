import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import JoinPiki from "./JoinPiki";

afterEach(() => vi.unstubAllGlobals());

describe("JoinPiki · aviso de partners", () => {
  it("renderiza los términos actuales y conserva el disclaimer contractual", () => {
    vi.stubGlobal("location", { pathname: "/unete", search: "", hash: "" });
    const html = renderToStaticMarkup(createElement(JoinPiki));

    expect(html).toContain("comisión del 25% y alta de 200 € con PDA y marketing incluidos");
    expect(html).not.toContain("comisión del 20% y alta de 150 €");
    expect(html).toContain("Esta información no modifica contratos ni órdenes existentes; el contrato definitivo detallará base de cálculo, impuestos, liquidación y servicios antes de la firma.");
  });
});
