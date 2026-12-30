import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { CheckoutRecipientFields, GuestCheckoutNotice } from "../components/CheckoutRecipientFields";
import { checkoutRecipient, hasVerifiedCustomerOrder } from "./customerCheckout";
import { basketConfirmationKey, canClearSubmittedBasket, clearGuestOrderAccess, guestTokenForOrder, readGuestOrderAccess, saveGuestOrderAccess, GUEST_ORDER_STORAGE_KEY, GUEST_ORDER_TOKEN_TTL_MS, type GuestOrderAccess } from "./guestOrderAccess";
import { addBasketItem, emptyBasket } from "./customerBasket";

const token = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopq";
const access: GuestOrderAccess = { version: 1, id: "test-order", guestToken: token, savedAt: 1000, basketKey: null };
const restaurant = { id: "test-restaurant", name: "Test", menu: [{ id: "test-item", name: "Item", description: "", price: 8 }], canOrder: true };
const basket = addBasketItem(emptyBasket, restaurant, restaurant.menu[0], []);
function memoryStore() {
  const values = new Map<string, string>();
  return { getItem: (key: string) => values.get(key) || null, setItem: (key: string, value: string) => { values.set(key, value); }, removeItem: (key: string) => { values.delete(key); } };
}

describe("último paso sin registro (SSR offline)", () => {
  it("shows name/mobile beside optional account access without a password or compulsory registration", () => {
    const html = renderToStaticMarkup(createElement(CheckoutRecipientFields, { name: "", phone: "", email: "", onName: vi.fn(), onPhone: vi.fn(), onEmail: vi.fn() }));
    expect(html).toContain('name="recipientName"'); expect(html).toContain('name="recipientPhone"');
    expect(html).toContain('name="customerEmail"'); expect(html).toContain('type="email"');
    expect(html).toContain('type="tel"'); expect(html).toContain('required=""');
    expect(html).toContain("No se creará una cuenta"); expect(html).not.toContain("password");
    const notice = renderToStaticMarkup(createElement(GuestCheckoutNotice));
    expect(notice).toContain("Pide como invitado"); expect(notice).toContain("opcional");
    expect(notice).not.toContain("Completa tus datos de entrega");
    expect(notice).not.toContain("BIENVENIDA"); expect(notice).not.toContain("Ver condiciones");
    expect(notice).not.toContain("cuentas elegibles");
    expect(notice).not.toContain("Crear cuenta");
  });
  it("exposes accessible validation for a non-mobile Spanish phone", () => {
    const html = renderToStaticMarkup(createElement(CheckoutRecipientFields, { name: "Ana", phone: "+34 960 000 000", email: "ana@example.test", onName: vi.fn(), onPhone: vi.fn(), onEmail: vi.fn() }));
    expect(html).toContain('aria-invalid="true"'); expect(html).toContain('role="alert"');
  });
  it.each(["600000000", "+34 600 000 000", "0034 700000000", "+33 612345678"])("accepts recipient mobile %s", phone => expect(checkoutRecipient(" Ana ", phone)).toEqual({ name: "Ana", phone }));
  it.each(["", "1234567", "+34 960000000", "+34 123456789", "+34 abc600000000", "+346000000000", "+1234567890123456"])("rejects missing/malformed mobile %s", phone => expect(checkoutRecipient("Ana", phone)).toBeNull());
  it.each(["", "   ", "A".repeat(161), "Ana\nTest"])("rejects missing, long or control-character name %#", name => expect(checkoutRecipient(name, "+34600000000")).toBeNull());
});

describe("Plus/Club solo tras pedido de identidad verificada", () => {
  it("registration, local membership claims and stale/unverified lists cannot unlock benefits", () => {
    expect(hasVerifiedCustomerOrder([{ id: "canonical-order" }], true)).toBe(true);
    for (const data of [[], null, { registered: true, orderCount: 99, plus: true }, [{ id: "" }], [{ id: " order " }]]) expect(hasVerifiedCustomerOrder(data, true)).toBe(false);
    expect(hasVerifiedCustomerOrder([{ id: "canonical-order" }], false)).toBe(false);
    const hook = readFileSync(new URL("../hooks/useVerifiedCustomerOrders.ts", import.meta.url), "utf8");
    expect(hook).toContain("customerOrdersScope: scope"); expect(hook).toContain("session.current(scope)");
    expect(hook).toContain("if (!current()) throw"); expect(hook).not.toContain("localStorage");
    const home = readFileSync(new URL("../pages/Home.tsx", import.meta.url), "utf8");
    expect(home.match(/canAccessPlusClub &&/g)).toHaveLength(4);
    const account = readFileSync(new URL("../components/AccountHub.tsx", import.meta.url), "utf8");
    expect(account).toContain('panel === "plus" && canAccessPlusClub');
    expect(account).toContain("onPlus={canAccessPlusClub ?");
  });
});

describe("token invitado por pedido, sin PII ni confirmaciones locales", () => {
  it("survives a payment return/reload and never sends a token for a different public order ID", () => {
    const store = memoryStore(); expect(saveGuestOrderAccess(access, store)).toBe(true);
    expect(readGuestOrderAccess(store, 1001)).toEqual(access);
    expect(guestTokenForOrder(access, access.id)).toBe(token);
    expect(guestTokenForOrder(access, "another-order")).toBeUndefined();
    expect(guestTokenForOrder(null, access.id)).toBeUndefined();
    const raw = store.getItem(GUEST_ORDER_STORAGE_KEY)!;
    expect(raw).not.toMatch(/recipientName|recipientPhone|address|paid/);
    const storageSource = readFileSync(new URL("./guestOrderAccess.ts", import.meta.url), "utf8");
    expect(storageSource).toContain("window.localStorage"); expect(storageSource).not.toContain("window.sessionStorage");
    expect(readGuestOrderAccess(store, 1000 + GUEST_ORDER_TOKEN_TTL_MS)).toBeNull();
  });
  it("fails closed on blocked storage, malformed tokens and expired records", () => {
    expect(saveGuestOrderAccess(access, { getItem: () => null, removeItem: vi.fn(), setItem: () => { throw new Error("blocked"); } })).toBe(false);
    const store = memoryStore(); store.setItem(GUEST_ORDER_STORAGE_KEY, "invalid JSON"); expect(readGuestOrderAccess(store, 1001)).toBeNull();
    store.setItem(GUEST_ORDER_STORAGE_KEY, JSON.stringify({ ...access, guestToken: "short" })); expect(readGuestOrderAccess(store, 1001)).toBeNull();
    saveGuestOrderAccess(access, store); expect(readGuestOrderAccess(store, 1000 + GUEST_ORDER_TOKEN_TTL_MS)).toBeNull();
    expect(store.getItem(GUEST_ORDER_STORAGE_KEY)).toBeNull();
  });
  it("permite invalidar el acceso local únicamente mediante limpieza explícita", () => {
    const store = memoryStore(); saveGuestOrderAccess(access, store);
    expect(clearGuestOrderAccess(store)).toBe(true);
    expect(store.getItem(GUEST_ORDER_STORAGE_KEY)).toBeNull();
  });
  it("clears only the unchanged submitted basket after canonical paid state, not URLs, pending/manual/authorized/cancelled", () => {
    const submitted = { id: access.id, basketKey: basketConfirmationKey(basket) };
    expect(canClearSubmittedBasket({ id: access.id, paymentState: "paid" }, submitted, basket)).toBe(true);
    for (const state of [undefined, "success", "pending_payment", "pending_bizum_confirmation", "authorized", "cancelled", "failed", "refunded"]) expect(canClearSubmittedBasket({ id: access.id, paymentState: state }, submitted, basket)).toBe(false);
    expect(canClearSubmittedBasket({ id: "another", paymentState: "paid" }, submitted, basket)).toBe(false);
    expect(canClearSubmittedBasket({ id: access.id, paymentState: "paid" }, submitted, emptyBasket)).toBe(false);
    expect(canClearSubmittedBasket({ id: access.id, paymentState: "paid" }, { id: access.id, basketKey: null }, basket)).toBe(false);
    const changed = { ...basket, lines: basket.lines.map(line => ({ ...line, quantity: 2 })) };
    expect(canClearSubmittedBasket({ id: access.id, paymentState: "paid" }, submitted, changed)).toBe(false);
  });
});
