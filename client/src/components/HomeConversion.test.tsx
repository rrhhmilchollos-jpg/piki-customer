import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Restaurant } from "../../../server/catalog";
import { HOME_PARTNER_DISCOVERY, HOME_FOOD_CATEGORIES, matchesHomeFoodCategory } from "@shared/customerHomeContent";
import { HomePartnerDiscovery, HomeWhyPiki } from "./HomeConversion";
import { visibleCustomerCatalogue, strictOperationalZoneCatalogue } from "@/lib/customerCatalogueView";

const fixture = (name: string, category: string, extra: Partial<Restaurant> = {}): Restaurant => ({ id: `fixture-${name}`, name, category, locality: "Xàtiva", menu: [{ id: "fixture-dish", name: "Producto de prueba offline", description: "", price: 10 }], listingType: "official_partner", onboardingStatus: "approved", availabilityStatus: "available", isActive: true, canOrder: false, isOpen: false, withinHours: false, reason: "closed", ...extra });

describe("Home conversion · fotografías, categorías y cobertura", () => {
  it.each([
    ["burgers", "Hamburguesas"], ["sushi", "Restaurante japonés"], ["tacos", "Mexicana"], ["pizza", "Pizzería"], ["kebab", "Kebab"],
  ])("%s filtra una categoría publicada real: %s", (key, category) => {
    expect(matchesHomeFoodCategory({ category }, key)).toBe(true);
    expect(matchesHomeFoodCategory({ category: "Frutería" }, key)).toBe(false);
  });
  it("no inventa coincidencia si falta categoría y no muta disponibilidad ni filas", () => {
    const rows = [fixture("Eleven Burgers", "Hamburguesas"), fixture("Kazoku Xàtiva", "Japonesa"), fixture("Kings Tacos", "Mexicana")];
    const snapshot = JSON.stringify(rows);
    const filtered = visibleCustomerCatalogue(rows).filter(row => matchesHomeFoodCategory(row, "sushi"));
    expect(filtered.map(row => row.name)).toEqual(["Kazoku Xàtiva"]);
    expect(filtered[0].canOrder).toBe(false);
    expect(JSON.stringify(rows)).toBe(snapshot);
    expect(matchesHomeFoodCategory({}, "pizza")).toBe(false);
    expect(HOME_FOOD_CATEGORIES).toHaveLength(5);
  });
  it("mantiene seis descubrimientos y no anuncia operativos sin catálogo", () => {
    const html = renderToStaticMarkup(createElement(HomePartnerDiscovery, { restaurants: [], onOpen: () => undefined }));
    expect(HOME_PARTNER_DISCOVERY).toHaveLength(6);
    for (const partner of HOME_PARTNER_DISCOVERY) expect(html).toContain(partner.name);
    expect(html.match(/Foto ilustrativa<\/span>/g)).toHaveLength(6);
    expect(html).not.toContain("Admite pedidos");
    expect(html).not.toContain("minutos");
    expect(html).toContain('href="/cocina/japonesa/algemesi"');
  });
  it("el cerrado muestra su estado y las fotos editoriales no se atribuyen al comercio", () => {
    const html = renderToStaticMarkup(createElement(HomePartnerDiscovery, { restaurants: [fixture("Kazoku Xàtiva", "Japonesa")], onOpen: () => undefined }));
    expect(html).toContain("Cerrado ahora");
    expect(html).not.toContain("Admite pedidos");
    expect(html).not.toContain("Especialidades de Kazoku");
    expect(html).toContain("Foto ilustrativa");
  });
  it("respeta una portada personalizada real y exige canOrder afirmativo para operar", () => {
    const restaurant = fixture("Eleven Burgers", "Hamburguesas", { image: "https://example.invalid/merchant-photo.jpg", canOrder: true, isOpen: true, withinHours: true, reason: "open" });
    const html = renderToStaticMarkup(createElement(HomePartnerDiscovery, { restaurants: [restaurant], onOpen: () => undefined }));
    expect(html).toContain(restaurant.image!);
    expect(html).toContain("Admite pedidos · confirma dirección");
    expect(html.match(/Foto ilustrativa<\/span>/g)).toHaveLength(5);
  });
  it("la selección editorial de Algemesí nunca entra en el catálogo operativo de Xàtiva", () => {
    const rows = [fixture("Kazoku Xàtiva", "Japonesa"), fixture("Kazoku Algemesí", "Japonesa", { locality: "Algemesí" })];
    expect(strictOperationalZoneCatalogue(rows, { code: "46145", name: "Xàtiva", province: "Valencia" }).map(row => row.name)).toEqual(["Kazoku Xàtiva"]);
  });
  it("las ventajas no prometen ahorro, tasas ni tiempos ficticios", () => {
    const html = renderToStaticMarkup(createElement(HomeWhyPiki));
    expect(html).toContain("Productos, envío y tasas visibles antes de pagar");
    expect(html).toContain("El descuento aplicable se confirma al revisar el pedido");
    expect(html).not.toMatch(/Glovo|5 €|30 min|Envío gratis/i);
  });
});
