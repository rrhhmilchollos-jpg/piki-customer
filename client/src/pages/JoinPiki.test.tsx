import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import JoinPiki from "./JoinPiki";
import { joinDictionaries, joinLanguages } from "./join-i18n/messages";

afterEach(() => vi.unstubAllGlobals());

describe("JoinPiki · aviso de partners", () => {
  it("renderiza los términos actuales y conserva el disclaimer contractual", () => {
    vi.stubGlobal("location", { pathname: "/unete", search: "", hash: "" });
    const html = renderToStaticMarkup(createElement(JoinPiki));

    expect(html).toContain("comisión del 25% y alta de 200 € con PDA y marketing incluidos");
    expect(html).not.toContain("comisión del 20% y alta de 150 €");
    expect(html).toContain("Esta información no modifica contratos ni órdenes existentes; el contrato definitivo detallará base de cálculo, impuestos, liquidación y servicios antes de la firma.");
  });

  it.each(joinLanguages)("SSR $code traduce controles, consentimiento y estados conservando contrato", ({ code }) => {
    vi.stubGlobal("location", { pathname: "/unete", search: `?lang=${code}`, hash: "#riders" });
    // A real React SSR render executes no effects and must never send requests.
    const fetchMock = vi.fn(() => { throw new Error("SSR must not fetch"); });
    vi.stubGlobal("fetch", fetchMock);
    const html = renderToStaticMarkup(createElement(JoinPiki));
    const escape = (value: string) => renderToStaticMarkup(createElement("span", null, value)).slice(6, -7);
    expect(html).toContain(`lang="${code}"`);
    expect(html).toContain(escape(joinDictionaries[code]["join.hero.title"]));
    expect(html).toContain(escape(joinDictionaries[code]["join.privacy.link"]));
    expect(html).toContain(escape(joinDictionaries[code]["join.areas.loading"]));
    expect(html).toContain('href="/repartidores#solicitud"');
    expect(html).toContain(escape(joinDictionaries[code]["join.rider.fullApplication"]));
    expect(html).not.toContain('type="file"');
    expect(html).toContain('href="#riders"');
    expect(html).toContain('href="#partners"');
    expect(html).toContain('href="https://pikidelivery.com/legal/politica-privacidad" target="_blank" rel="noopener noreferrer"');
    expect(html).toContain('name="website"');
    expect(html).toContain('maxLength="254"');
    expect(html).toContain('maxLength="280"');
    expect(html).toContain('value="electric_scooter"');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
