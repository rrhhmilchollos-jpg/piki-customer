import { readFileSync } from "node:fs";
import path from "node:path";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { WELCOME_PROMOTION_HELP } from "../../../shared/publicWelcomePromotion";

const html = readFileSync(new URL("../../index.html", import.meta.url), "utf8");
const generator = readFileSync(new URL("../../../scripts/generate-seo-static.mjs", import.meta.url), "utf8");

function generatedDocuments() {
  const documents = new Map<string, string>();
  // Execute the actual generator with a memory-only filesystem. No release,
  // catalogue, shared source or public artifact is modified by this test.
  const fs = {
    readFileSync: (filename: string) => {
      if (filename === "/fixture/shared/blog-posts.json") return JSON.stringify({ articles: [] });
      if (filename === "/fixture/dist/public/index.html") return html;
      throw new Error(`Unexpected input: ${filename}`);
    },
    writeFileSync: (filename: string, contents: string) => documents.set(filename, contents),
    mkdirSync: () => {}, existsSync: () => false, rmSync: () => {},
  };
  runInNewContext(generator.replace(/^import .*;$/gm, ""), {
    fs, path, process: { cwd: () => "/fixture", env: { PIKI_SEO_ROOT: "/fixture", PIKI_SEO_NOW: "2026-12-22T12:00:00+01:00" } },
    console: { log: () => {} }, RESTAURANT_DIRECTORY_PATH: "/restaurantes-a-domicilio-xativa",
  }, { timeout: 5000 });
  return documents;
}

describe("BIENVENIDA retirada · HTML previo a React y generador SEO real", () => {
  it("Home reserva BIENVENIDA al FAQ final y no repite el aviso en banner ni beneficios", () => {
    expect(html).not.toContain("home-promo-strip");
    expect(html).not.toContain("home-promotion-terms");
    const benefits = html.split('<section class="home-section home-why"')[1]?.split("</section>")[0] || "";
    expect(benefits).not.toMatch(/BIENVENIDA/i);
    const faq = html.split('<section class="customer-marketing-faqs"')[1]?.split("</section>")[0] || "";
    expect(faq).toContain("BIENVENIDA está retirada");
    expect(html).not.toMatch(/BIENVENIDA se aplica automáticamente|BIENVENIDA: consulta las condiciones|BIENVENIDA.*primer pedido elegible/);
  });
  it("los avisos técnicos solo se incluyen dentro de nodos noscript", () => {
    for (const warning of ["Sin JavaScript puedes consultar las localidades, cartas y horarios públicos.", "Para enviar la encuesta, activa JavaScript y carga PIKI.", "Para enviar la solicitud, activa JavaScript y carga PIKI."]) {
      const position = html.indexOf(warning);
      expect(position).toBeGreaterThanOrEqual(0);
      expect(html.lastIndexOf("<noscript>", position)).toBeGreaterThan(html.lastIndexOf("</noscript>", position));
    }
  });
  it("publica condiciones retiradas y no vuelve a leer el snapshot compartido obsoleto", () => {
    const documents = generatedDocuments();
    const conditions = documents.get("/fixture/dist/public/condiciones-bienvenida/index.html")!;
    expect(conditions).toContain("BIENVENIDA ya no está disponible");
    expect(conditions).toContain(WELCOME_PROMOTION_HELP);
    expect(conditions).not.toMatch(/5 €|8 €|envío gratis|primer pedido elegible/);
    expect(conditions).toContain('href="/#restaurantes"');
    expect(generator).not.toContain("welcome-conditions.json");
  });
  it("cómo funciona y las guías de IA tampoco ofrecen usar el código retirado", () => {
    const documents = generatedDocuments();
    for (const filename of ["/fixture/dist/public/como-funciona/index.html", "/fixture/dist/public/llms.txt", "/fixture/dist/public/llms-full.txt"]) {
      const document = documents.get(filename)!;
      expect(document).toContain("BIENVENIDA está retirada");
      expect(document).not.toMatch(/Consulta la elegibilidad del código BIENVENIDA|Escribe BIENVENIDA|BIENVENIDA cuando el carrito confirma su elegibilidad/);
    }
  });
});
