import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import JoinPiki from "./JoinPiki";
import { joinDictionaries, joinLanguages } from "./join-i18n/messages";

afterEach(() => vi.unstubAllGlobals());

describe("JoinPiki · flujos separados de incorporación", () => {
  it("presenta elecciones separadas y no precarga ninguno de los dos formularios", () => {
    vi.stubGlobal("location", { pathname: "/unete", search: "", hash: "" });
    const html = renderToStaticMarkup(createElement(JoinPiki));

    expect(html).toContain('data-join-target="riders"');
    expect(html).toContain('data-join-target="partners"');
    expect(html).not.toContain('id="riders"');
    expect(html).not.toContain('id="partners"');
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
    expect(html).toContain('data-join-target="riders"');
    expect(html).toContain('data-join-target="partners"');
    expect(html).not.toContain('id="riders"');
    expect(html).not.toContain('id="partners"');
    expect(html).not.toContain('name="website"');
    expect(html).not.toContain('maxLength="254"');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
