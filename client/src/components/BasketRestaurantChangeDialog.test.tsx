// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import ts from "typescript";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BasketRestaurantChangeDialog } from "./BasketRestaurantChangeDialog";
import { addBasketItem, emptyBasket, selectionsAreValid, type CustomerBasket } from "../lib/customerBasket";
import { basketConfirmationKey } from "../lib/guestOrderAccess";
import { hasPublishedOrderAvailability } from "../lib/customerCardSignals";
import { isMenuItemOrderable } from "../lib/menu";
import { createCustomerCheckoutAttemptStore } from "../lib/customerCheckoutAttempt";
import type { Restaurant } from "../../../server/catalog";

const a: Restaurant = { id: "A", name: "Restaurante A", availabilityStatus: "available", listingType: "official_partner", onboardingStatus: "approved", isActive: true, canOrder: true, menu: [{ id: "same-product", name: "Producto A", price: 10, description: "" }] };
const b: Restaurant = { ...a, id: "B", name: "Restaurante B", menu: [{ ...a.menu[0], name: "Producto B", price: 12 }] };
const source = readFileSync("client/src/pages/Home.tsx", "utf8");
const ast = ts.createSourceFile("Home.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let addSource = "";
function visit(node: ts.Node) { if (ts.isVariableDeclaration(node) && node.name.getText(ast) === "addItem") addSource = node.initializer!.getText(ast); ts.forEachChild(node, visit); }
visit(ast);
function harness(initial = addBasketItem(emptyBasket, a, a.menu[0], [], 2)) {
  let basket = initial; let pending: any = null;
  const values = new Map<string, string>();
  const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); }, removeItem: (key: string) => { values.delete(key); } };
  const attempts = createCustomerCheckoutAttemptStore({ storage, randomKey: () => "00000000-0000-4000-8000-000000000001" });
  const toast = Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() });
  const context: Record<string, any> = { menuCatalogue: [a, b], catalogError: false, checkoutRecoveryPending: false, checkoutMutation: { isPending: false }, pendingCheckoutOrderId: null, checkoutScope: "guest", hasPendingCustomerCheckoutAttempt: attempts.hasPending, hasValidScheduledSlot: () => false, isRestaurantOrderable: hasPublishedOrderAvailability, isMenuItemOrderable, selectionsAreValid, addBasketItem, basketConfirmationKey, setCustomizing: vi.fn(), setPendingBasketChange: (next: any) => { pending = next; }, setBasket: (update: (value: CustomerBasket) => CustomerBasket) => { basket = update(basket); }, toast };
  function add(restaurant = b, item = b.menu[0], selections: any[] = [], quantity = 1, silent = false, notes?: string, confirmedKey?: string | null) {
    Object.assign(context, { basket, cartRestaurant: basket.restaurant, cart: basket.lines });
    const js = ts.transpileModule(`const add = ${addSource};`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
    new Function(...Object.keys(context), `${js}\nreturn add;`)(...Object.values(context))(restaurant, item, selections, quantity, silent, notes, confirmedKey);
  }
  return { context, attempts, storage, toast, add, get basket() { return basket; }, get pending() { return pending; }, setBasket(next: CustomerBasket) { basket = next; }, confirm() { const next = pending; pending = null; add(next.restaurant, next.item, next.selections, next.quantity, next.silent, next.notes, next.basketKey); } };
}
let root: Root; let host: HTMLDivElement;
beforeEach(() => { vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true); host = document.createElement("div"); document.body.append(host); root = createRoot(host); });
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals(); });
async function show(h: ReturnType<typeof harness>) { await act(async () => root.render(createElement(BasketRestaurantChangeDialog, { previousRestaurant: h.basket.restaurant!.name, nextRestaurant: h.pending.restaurant.name, productName: h.pending.item.name, onCancel: () => { h.context.setPendingBasketChange(null); root.render(null); }, onConfirm: () => { h.confirm(); root.render(null); } }))); }
async function click(label: string) { const button = Array.from(document.querySelectorAll("button")).find(node => node.textContent === label)!; expect(button).toBeDefined(); await act(async () => button.click()); }

describe("Home · cambio de restaurante sin perder la cesta", () => {
  it("invitado recibe diálogo claro y cancelar conserva exactamente la cesta y almacenamiento", async () => {
    const h = harness(); const before = h.basket; h.storage.setItem("basket", "persistencia original"); h.add();
    expect(h.basket).toBe(before); expect(h.pending).not.toBeNull(); expect(h.toast.success).not.toHaveBeenCalled();
    await show(h);
    const dialog = document.querySelector('[role="alertdialog"]')!;
    for (const text of ["Restaurante A", "Restaurante B", "se eliminarán esos productos", "Cancelar conserva", "No se enviará ningún pedido"]) expect(dialog.textContent).toContain(text);
    expect(dialog.getAttribute("aria-describedby")).toBeTruthy();
    expect(document.activeElement?.textContent).toBe("Cancelar y conservar cesta");
    await click("Cancelar y conservar cesta");
    expect(h.pending).toBeNull(); expect(h.basket).toBe(before); expect(h.storage.getItem("basket")).toBe("persistencia original");
  });
  it("aceptar reemplaza todas las líneas A, incluso con ID de producto idéntico, conservando notas y cantidad", async () => {
    const h = harness(); h.add(b, b.menu[0], [], 3, false, "Sin salsa"); await show(h); await click("Reemplazar cesta");
    expect(h.basket.restaurant?.id).toBe("B"); expect(h.basket.lines).toHaveLength(1); expect(h.basket.lines[0]).toMatchObject({ quantity: 3, notes: "Sin salsa", unitPrice: 12, item: { name: "Producto B" } });
    expect(h.pending).toBeNull(); expect(h.toast).toHaveBeenCalledWith("Hemos iniciado una nueva cesta", expect.any(Object));
    expect(h.attempts.hasPending("guest")).toBe(false);
  });
  it("Escape cancela sin modificar la cesta", async () => {
    const h = harness(); const before = h.basket; h.add(); await show(h);
    await act(async () => document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    expect(h.basket).toBe(before); expect(h.pending).toBeNull();
  });
  it("mismo restaurante añade sin diálogo ni login", () => {
    const h = harness(); h.add(a, a.menu[0]); expect(h.basket.lines[0].quantity).toBe(3); expect(h.pending).toBeNull(); expect(h.toast.success).toHaveBeenCalledOnce();
  });
  it("cesta vacía admite restaurante sin confirmación", () => { const h = harness(emptyBasket); h.add(); expect(h.basket.restaurant?.id).toBe("B"); expect(h.pending).toBeNull(); });
  it.each([{ checkoutRecoveryPending: true }, { pendingCheckoutOrderId: "previous-order" }, { checkoutMutation: { isPending: true } }, { checkoutScope: null }])("no reemplaza ni ofrece confirmar durante estado pendiente %j", changes => {
    const h = harness(); const before = h.basket; Object.assign(h.context, changes); h.add(); expect(h.basket).toBe(before); expect(h.pending).toBeNull(); expect(h.toast.error).toHaveBeenCalled();
  });
  it.each([false, true])("timeout sin orderId conserva intención y bloquea cambio antes y después de recarga=%s", reload => {
    const h = harness(); const prepared = h.attempts.prepare("guest", { restaurantId: "A", paymentMethod: "stripe", total: 20 });
    expect(prepared.status).toBe("prepared"); const before = h.basket; const stored = h.storage.getItem("piki-customer-checkout-attempt-v1:guest");
    if (reload) h.context.hasPendingCustomerCheckoutAttempt = createCustomerCheckoutAttemptStore({ storage: h.storage }).hasPending;
    h.add(); expect(h.basket).toBe(before); expect(h.pending).toBeNull(); expect(h.storage.getItem("piki-customer-checkout-attempt-v1:guest")).toBe(stored);
  });
  it("revalida intento ambiguo al aceptar un diálogo ya abierto", () => {
    const h = harness(); h.add(); const before = h.basket; h.attempts.prepare("guest", { restaurantId: "A", total: 20 }); h.confirm(); expect(h.basket).toBe(before); expect(h.pending).toBeNull();
  });
  it("una cesta modificada tras abrir el diálogo requiere nueva confirmación", () => {
    const h = harness(); h.add(); h.setBasket(addBasketItem(h.basket, a, a.menu[0], [])); const before = h.basket; h.confirm(); expect(h.basket).toBe(before); expect(h.toast.error).toHaveBeenCalledWith("La cesta ha cambiado", expect.any(Object));
  });
  it.each([{ ...b, canOrder: false }, { ...b, availabilityStatus: "coming_soon" as const }, { ...b, menu: [] }, { ...b, menu: [{ ...b.menu[0], available: false }] }, { ...b, menu: [{ ...b.menu[0], price: NaN }] }])("revalida carta y precio al aceptar %#", restaurant => {
    const h = harness(); h.add(); const before = h.basket; h.context.menuCatalogue = [a, restaurant]; h.confirm(); expect(h.basket).toBe(before); expect(h.toast.error).toHaveBeenCalled();
  });
  it("cantidad inválida no abre confirmación ni pierde cesta", () => { const h = harness(); const before = h.basket; h.add(b, b.menu[0], [], 21); expect(h.basket).toBe(before); expect(h.pending).toBeNull(); });
});
