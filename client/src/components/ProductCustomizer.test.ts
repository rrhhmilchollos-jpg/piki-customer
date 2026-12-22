// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ProductCustomizer } from "./ProductCustomizer";
import type { MenuItem, Restaurant } from "../../../server/catalog";
import { RESTAURANT_NOTE_LABEL } from "../lib/productNotes";

let root: Root;
let host: HTMLDivElement;
let onAdd: ReturnType<typeof vi.fn>;
let onClose: ReturnType<typeof vi.fn>;
const base: MenuItem = { id: "p", name: "Producto de prueba", description: "Descripción publicada por el partner", image: "/photo-real.webp", price: 9.21, allergens: ["gluten"] };
const restaurant: Restaurant = { id: "r", name: "Partner sintético", image: "/logo-never-use.webp", menu: [base] };
const options = [{ id: "a", name: "Coca-Cola", price: 0 }, { id: "b", name: "Coca-Cola Zero", price: 1 }, { id: "c", name: "Fanta Naranja", price: 0.1 }, { id: "d", name: "Agua", price: 1.5, available: false }];
async function render(item: MenuItem = base) { await act(async () => root.render(createElement(ProductCustomizer, { item, restaurant, onClose, onAdd }))); }
const input = (id: string) => document.querySelector<HTMLInputElement>(`input[value="${id}"]`)!;
const cta = () => document.querySelector<HTMLButtonElement>(".product-customizer-add")!;
const byLabel = (label: string) => document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
async function click(element: HTMLElement) { await act(async () => element.click()); }
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  onAdd = vi.fn(); onClose = vi.fn();
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals(); document.body.style.overflow = ""; });

describe("modal producto · React real", () => {
  it("muestra foto del producto, alérgenos y notas exactas; nunca logo del restaurante", async () => {
    await render();
    expect(document.querySelector('.product-customizer-hero img')?.getAttribute('src')).toBe('/photo-real.webp');
    expect(document.body.innerHTML).not.toContain('/logo-never-use.webp');
    expect(document.body.textContent).toContain(RESTAURANT_NOTE_LABEL);
    expect(document.body.textContent).toContain('Cereales con gluten');
    expect(cta().disabled).toBe(false);
    expect(cta().textContent).toMatch(/Añadir · 9,21\s*€/);
    expect(document.body.textContent).not.toContain('El total final se calcula en el servidor');
    expect(document.body.style.overflow).toBe('hidden');
    expect(document.activeElement).toBe(byLabel('Cerrar configurador'));
  });
  it("identifica expresamente la foto gastronómica de referencia si el menú carece de foto propia", async () => {
    await render({ ...base, name: 'Menú 10', description: 'Doner plato especial con patatas', image: undefined });
    expect(document.querySelector('.product-customizer-hero img')?.getAttribute('src')).toBe('/images/home/kebab-card.webp');
    expect(document.querySelector('.product-customizer-photo-caption')?.textContent).toBe('Fotografía ilustrativa');
    await render({ ...base, name: 'Menú 10', description: 'Doner plato especial', image: '/own-menu.webp' });
    expect(document.querySelector('.product-customizer-hero img')?.getAttribute('src')).toBe('/own-menu.webp');
    expect(document.querySelector('.product-customizer-photo-caption')).toBeNull();
  });
  it("radio requerido: no autoelige, reemplaza, actualiza suplementos y respeta pausa", async () => {
    await render({ ...base, modifierGroups: [{ id: 'drink', name: 'Bebida', required: true, maxSelections: 1, options }] });
    expect(cta().disabled).toBe(true); expect(input('a').type).toBe('radio'); expect(input('d').disabled).toBe(true);
    await click(input('a')); expect(input('a').checked).toBe(true); expect(cta().disabled).toBe(false);
    await click(input('b')); expect(input('a').checked).toBe(false); expect(input('b').checked).toBe(true);
    expect(cta().textContent).toMatch(/10,21\s*€/);
    await click(input('d')); expect(cta().textContent).toMatch(/10,21\s*€/);
    await click(byLabel('Sumar cantidad')); expect(cta().textContent).toMatch(/20,42\s*€/);
    await click(cta()); expect(onAdd).toHaveBeenCalledWith([{ groupId: 'drink', optionIds: ['b'] }], 2, '');
  });
  it("checkbox min2/max3: bloquea el exceso pero permite desmarcar sin rebajar los límites", async () => {
    const items = [...options.slice(0,3), { id: 'e', name: 'Patatas fritas', price: 2 }];
    await render({ ...base, modifierGroups: [{ id: 'extras', name: 'Extras', required: true, minSelections: 2, maxSelections: 3, options: items }] });
    expect(input('a').type).toBe('checkbox'); expect(cta().disabled).toBe(true);
    await click(input('a')); expect(cta().disabled).toBe(true);
    await click(input('b')); expect(cta().disabled).toBe(false);
    await click(input('c')); expect(input('e').disabled).toBe(true);
    expect(cta().textContent).toMatch(/10,31\s*€/);
    await click(input('b')); expect(input('e').disabled).toBe(false); expect(cta().disabled).toBe(false);
    await click(input('a')); expect(cta().disabled).toBe(true); await click(cta()); expect(onAdd).not.toHaveBeenCalled();
  });
  it("extras opcionales se pueden limpiar y Gratis nunca cambia el precio base", async () => {
    await render({ ...base, modifierGroups: [{ id: 'g', name: 'Opcionales', minSelections: 0, maxSelections: 1, options }] });
    expect(cta().disabled).toBe(false); await click(input('c')); expect(cta().textContent).toMatch(/9,31\s*€/);
    await click(document.querySelector<HTMLInputElement>('input:not([value])')!); expect(input('c').checked).toBe(false); expect(cta().textContent).toMatch(/9,21\s*€/);
  });
  it("conserva notas y limita cantidad 1..20 sin crear ningún pedido", async () => {
    await render();
    const textarea = document.querySelector('textarea')!;
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(textarea, '  sin cebolla  '); textarea.dispatchEvent(new Event('input', { bubbles: true })); });
    expect(byLabel('Restar cantidad').disabled).toBe(true);
    for (let i=0;i<25;i++) await click(byLabel('Sumar cantidad'));
    expect(byLabel('Sumar cantidad').disabled).toBe(true); expect(document.querySelector('output')?.textContent).toBe('20');
    expect(cta().textContent).toMatch(/184,20\s*€/);
    await click(cta()); expect(onAdd).toHaveBeenCalledWith([], 20, 'sin cebolla');
  });
  it("revalida cambios del catálogo antes de añadir; no habilita producto vetado o sin stock", async () => {
    const group = { id: 'g', name: 'Bebida', minSelections: 1, maxSelections: 1, options };
    await render({ ...base, modifierGroups: [group] }); await click(input('b')); expect(cta().disabled).toBe(false);
    await render({ ...base, modifierGroups: [{ ...group, options: options.map(p => p.id==='b' ? { ...p, available: false } : p) }] });
    expect(document.body.textContent).toContain('Una opción seleccionada ya no está disponible');
    expect(document.body.textContent).toContain('Revisa las opciones de Bebida');
    expect(cta().disabled).toBe(true); await click(cta()); expect(onAdd).not.toHaveBeenCalled();
    await render({ ...base, available: false }); expect(cta().disabled).toBe(true);
    await render({ ...base, orderable: false }); expect(cta().disabled).toBe(true);
    await render({ ...base, modifierGroups: [{ id:'empty', name:'Requerido', required:true, options:[] }] }); expect(cta().disabled).toBe(true);
  });
  it("mantiene navegación de teclado, Escape y cierre por fondo sin cerrar al seleccionar", async () => {
    await render();
    const close = byLabel('Cerrar configurador'); cta().focus();
    document.dispatchEvent(new KeyboardEvent('keydown', { key:'Tab', bubbles:true })); expect(document.activeElement).toBe(close);
    await click(cta()); expect(onClose).not.toHaveBeenCalled();
    window.dispatchEvent(new KeyboardEvent('keydown', { key:'Escape' })); expect(onClose).toHaveBeenCalledOnce();
  });
  it("prioriza imagen propia de opción y cae al catálogo local si falla", async () => {
    await render({ ...base, modifierGroups:[{ id:'g',name:'Bebida',maxSelections:1,options:[{ ...options[0],image:'/partner-option.webp' }] }] });
    const photo = document.querySelector<HTMLImageElement>('.product-customizer-option img')!;
    expect(photo.getAttribute('src')).toBe('/partner-option.webp');
    await act(async () => photo.dispatchEvent(new Event('error')));
    expect(photo.getAttribute('src')).toBe('/images/customizer/coca-cola.webp');
  });
  it.each([NaN, Infinity, -1])("precio inválido %s no habilita añadir ni muestra un importe ficticio", async price => {
    await render({ ...base, price });
    expect(cta().disabled).toBe(true);
    expect(cta().textContent).toBe('Precio no disponible');
    expect(document.body.textContent).toContain('No se pudo confirmar el precio');
    await click(cta()); expect(onAdd).not.toHaveBeenCalled();
  });
});
