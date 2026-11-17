import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProductAllergens } from "./ProductAllergens";
import { ProductCustomizer } from "./ProductCustomizer";
import type { MenuItem, Restaurant } from "../../../server/catalog";
import { PENDING_ALLERGEN_INFORMATION } from "../../../shared/menuAllergens";

// Only SSR is exercised. This replaces portal placement, not product logic or data.
vi.mock("react-dom", async importOriginal => ({
  ...await importOriginal<typeof import("react-dom")>(),
  createPortal: (children: ReactNode) => children,
}));
afterEach(() => vi.unstubAllGlobals());
const unknownStates = [
  { label: "null", props: { allergens: null } },
  { label: "undefined", props: { allergens: undefined } },
  { label: "absent", props: {} },
  { label: "empty legacy array", props: { allergens: [] } },
];
const base = { id: "fixture", name: "Plato sintético", description: "Yogur y sésamo no son una declaración.", price: 7.5 };
const modifierGroups = [{ id: "size", name: "Tamaño", minSelections: 1, maxSelections: 1, options: [
  { id: "small", name: "Pequeño", price: 0 }, { id: "large", name: "Grande", price: 2.15 },
] }];

describe("ProductAllergens · React SSR", () => {
  it.each(unknownStates)("clearly warns for $label without inventing a safety or trace claim", ({ props }) => {
    const html = renderToStaticMarkup(createElement(ProductAllergens, props));
    expect(html).toContain(PENDING_ALLERGEN_INFORMATION);
    expect(html).not.toMatch(/sin alérgenos|libre de alérgenos|Puede contener trazas/i);
    expect(html).not.toContain("Alérgenos declarados:");
    expect(html).not.toContain("Gluten");
    expect(html).not.toContain("disabled");
  });
  it("shows only the restaurant's exact declared legacy names", () => {
    const html = renderToStaticMarkup(createElement(ProductAllergens, { allergens: ["Leche", "Gluten", "SÉSAMO", "Leche"] }));
    expect(html).toContain("Alérgenos declarados:");
    expect(html).toContain("Leche");
    expect(html).toContain("Gluten");
    expect(html).toContain("SÉSAMO");
    expect(html).toContain(" · ");
    expect(html).toContain('data-allergen-code="leche"');
    expect(html).toContain('data-allergen-code="gluten"');
    expect(html).not.toContain(PENDING_ALLERGEN_INFORMATION);
    expect(html).not.toMatch(/sin alérgenos|Puede contener trazas/i);
  });
  it("renders canonical PIKI codes with the corresponding accessible symbols and labels", () => {
    const html = renderToStaticMarkup(createElement(ProductAllergens, { allergens: ["gluten", "soja", "moluscos"] }));
    expect(html).toContain("Cereales con gluten");
    expect(html).toContain("Soja");
    expect(html).toContain("Moluscos");
    expect(html).toContain('data-allergen-code="gluten"');
    expect(html).toContain('data-allergen-code="soja"');
    expect(html).toContain('data-allergen-code="moluscos"');
    expect(html.match(/<svg/g)?.length).toBe(3);
  });
  it("escapes declarations as text rather than interpreting restaurant strings as HTML", () => {
    const html = renderToStaticMarkup(createElement(ProductAllergens, { allergens: ["<script>declaración</script>"] }));
    expect(html).toContain("&lt;script&gt;declaración&lt;/script&gt;");
    expect(html).not.toContain("<script>");
  });
});

describe("ProductCustomizer · SSR with portal placement stub only", () => {
  const money = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });
  function render(item: MenuItem) {
    vi.stubGlobal("document", { body: {} });
    const restaurant: Restaurant = { id: "fixture", name: "Restaurante sintético", menu: [item] };
    const onAdd = vi.fn();
    const html = renderToStaticMarkup(createElement(ProductCustomizer, { item, restaurant, onClose: vi.fn(), onAdd }));
    expect(onAdd).not.toHaveBeenCalled();
    return html;
  }
  it.each(unknownStates)("shows the warning before ordering for $label, keeping mandatory options and prices", ({ props }) => {
    const html = render({ ...base, modifierGroups, ...props });
    expect(html).toContain(PENDING_ALLERGEN_INFORMATION);
    expect(html.indexOf(PENDING_ALLERGEN_INFORMATION)).toBeLessThan(html.indexOf("Añadir 1 al carrito"));
    expect(html).toContain('role="dialog"');
    expect(html).toContain("Falta 1 selección");
    expect(html).toContain("Completa las opciones obligatorias para continuar.");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*><span[^>]*>Añadir 1 al carrito/);
    expect(html).toContain(`+${money.format(2.15)}`);
    expect(html).toContain(money.format(7.5));
    expect(html).not.toMatch(/sin alérgenos|Puede contener trazas/i);
  });
  it.each(unknownStates)("does not add an allergen-related ordering block for simple products ($label)", ({ props }) => {
    const html = render({ ...base, ...props });
    expect(html).toContain(PENDING_ALLERGEN_INFORMATION);
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*><span>Añadir 1 al carrito/);
    expect(html).not.toContain("Completa las opciones obligatorias");
  });
  it("preserves declared legacy arrays in the actual customizer", () => {
    const html = render({ ...base, modifierGroups, allergens: ["Leche", "Sésamo"] });
    expect(html).toContain("Leche");
    expect(html).toContain("Sésamo");
    expect(html).toContain(" · ");
    expect(html).not.toContain(PENDING_ALLERGEN_INFORMATION);
  });
  it("preserves contractual max3/min2 on partial pause without auto-selecting requirements", () => {
    const html = render({ ...base, modifierGroups: [{ id: "g", name: "G", required: true, minSelections: 2, maxSelections: 3, options: [{ id: "a", name: "A", price: 0 }, { id: "b", name: "B", price: 0 }] }] });
    expect(html).toContain("Faltan 2 selecciones");
    expect(html).not.toContain('aria-pressed="true"');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*><span[^>]*>Añadir 1 al carrito/);
  });
  it("does not make a legacy required empty group optional or enable an API-vetoed product", () => {
    const required = render({ ...base, modifierGroups: [{ id: "g", name: "G", required: true, options: [] }] });
    expect(required).toContain("Falta 1 selección"); expect(required).not.toContain("Sin extras");
    expect(required).toMatch(/<button[^>]*disabled=""[^>]*><span[^>]*>Añadir 1 al carrito/);
    const vetoed = render({ ...base, orderable: false });
    expect(vetoed).toMatch(/<button[^>]*disabled=""[^>]*><span[^>]*>Añadir 1 al carrito/);
  });
});
