import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { Restaurant } from "../../../server/catalog";
import { KazokuFeaturedDishes, selectKazokuFeaturedDishes } from "./KazokuFeaturedDishes";

const highlightIds = ["kazoku-102", "kazoku-11", "kazoku-104", "kazoku-109", "kazoku-110", "kazoku-116"];

function kazoku(overrides: Partial<Restaurant> = {}): Restaurant {
  const menu = highlightIds.map((id, index) => ({
    id,
    name: `Producto real ${id}`,
    description: "",
    category: index === 0 ? "Uramaki" : "Tempura",
    price: 7 + index,
    image: `https://api.pikidelivery.com/api/v1/catalog/assets/${id}`,
    available: true,
  }));
  return {
    id: "6af3dac6508226eb18543af6",
    name: "Kazoku Xàtiva",
    locality: "Xàtiva",
    menu,
    availabilityStatus: "available",
    isActive: true,
    onboardingStatus: "approved",
    canOrder: false,
    ...overrides,
  };
}

describe("Kazoku Xàtiva homepage highlights", () => {
  it("selects only the six requested published dish IDs from the Xàtiva restaurant", () => {
    const selected = selectKazokuFeaturedDishes([kazoku()]);
    expect(selected?.items.map(item => item.id)).toEqual(highlightIds);
    expect(selected?.items.every(item => item.image?.includes("/catalog/assets/"))).toBe(true);
  });

  it("does not use the informational menu or a different Kazoku locality", () => {
    expect(selectKazokuFeaturedDishes([kazoku({ id: "6af5b418579fe6af2a8bb834", name: "Kazoku Algemesí", locality: "Algemesí" })])).toBeNull();
    expect(selectKazokuFeaturedDishes([])).toBeNull();
  });

  it("never shows item 43 or fabricates fallback names, and keeps add disabled when the live restaurant vetoes orders", () => {
    const store = kazoku({ menu: [...kazoku().menu, { id: "kazoku-43", name: "Texto ilegible", description: "", price: 5.31, available: true }] });
    const html = renderToStaticMarkup(createElement(KazokuFeaturedDishes, { restaurants: [store], onAdd: vi.fn() }));
    expect(html).toContain("Kazoku Xàtiva");
    expect(html).toContain("Producto real kazoku-102");
    expect(html).not.toContain("Texto ilegible");
    expect((html.match(/disabled=""/g) || []).length).toBe(6);
  });

  it("enables direct add only when the canonical restaurant and the live product are orderable", () => {
    const store = kazoku({ canOrder: true });
    const html = renderToStaticMarkup(createElement(KazokuFeaturedDishes, { restaurants: [store], onAdd: vi.fn() }));
    expect(html).not.toContain("disabled=\"\"");
    expect(html).toContain("aria-label=\"Añadir Producto real kazoku-102 de Kazoku Xàtiva\"");
  });
});
