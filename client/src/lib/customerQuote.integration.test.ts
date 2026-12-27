import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import ts from "typescript";
import { z } from "zod";
import { checkoutMatchesQuote, quoteReadyForCheckout, validCanonicalQuote } from "../../../shared/customerQuote";
import { customerQuoteExpectationSchema } from "../../../shared/customerQuoteInput";
import { checkoutResponseAction, hasPersistedCustomerOrderId, isCustomerCheckoutMethodEnabled, runCustomerCheckoutAction } from "./checkoutSafety";
import { customerOrderPayment } from "./customerOrderTracking";
import { isRestaurantOrderable } from "../../../shared/catalogAvailability";
import { basketSubtotalCents, addBasketItem, emptyBasket } from "./customerBasket";
import { checkoutRecipient } from "./customerCheckout";
import { checkoutEmail } from "./checkoutEmail";
import { CUSTOMER_CHECKOUT_ATTEMPT_STORAGE_KEY, createCustomerCheckoutAttemptStore, customerCheckoutAttemptScope } from "./customerCheckoutAttempt";
import { basketConfirmationKey, validGuestToken } from "./guestOrderAccess";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { CheckoutBreakdown } from "../components/CheckoutBreakdown";
import { customerPaymentErrorMessage } from "./customerUxErrors";
import { withReferralPromoCode } from "./referralCoupons";

// Execute only pure API exports in memory. Any unlisted dependency fails closed.
function apiQuoteModule() {
  const source = readFileSync(new URL("./helper/fixtures/customerOrderQuote.ts", import.meta.url), "utf8");
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports: any = {};
  const require = (id: string) => {
    if (id === "node:crypto") return { createHash };
    if (id === "zod") return { z };
    throw new Error(`Unmocked dependency ${id}`);
  };
  new Function("require", "exports", js)(require, exports);
  return exports;
}
const api = apiQuoteModule();
function apiQuote(credit = 0, expired = false, customerId: string | null = "A", paymentMethod = "stripe") {
  return api.customerOrderQuote({ restaurant: { _id: "r", tenantId: "tenant", menuRevision: 1, menu: [{ id: "p", name: "P", price: 10 }] }, customerId,
    wallet: customerId ? { pikiCreditsCents: credit, pikiCreditsExpiresAt: new Date(expired ? 0 : "2099-01-01T00:00:00Z") } : null,
    items: [{ itemId: "p", name: "P", quantity: 1, unitPriceCents: 1000, selectedOptions: [] }], deliveryPoint: [-0.5, 38.99], deliveryFeeCents: 299, serviceFeeCents: 50, paymentMethod });
}
const source = readFileSync(new URL("../pages/Home.tsx", import.meta.url), "utf8");
const ast = ts.createSourceFile("Home.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let submitSource = "";
let checkoutDisabledSource = "";
function visit(node: ts.Node) {
  if (ts.isVariableDeclaration(node) && node.name.getText(ast) === "submitOrder") submitSource = node.initializer!.getText(ast);
  if (ts.isJsxAttribute(node) && node.name.getText(ast) === "disabled" && node.initializer && ts.isJsxExpression(node.initializer)) {
    const expression = node.initializer.expression?.getText(ast) || "";
    if (expression.includes("checkoutRecoveryPending") && expression.includes("checkoutEmail")) checkoutDisabledSource = expression;
  }
  ts.forEachChild(node, visit);
}
visit(ast);
function homeHarness(quote = apiQuote(), options: { releaseReady?: boolean; authenticated?: boolean; current?: boolean; ready?: boolean; method?: "stripe" | "bizum" | "cash"; allowed?: string[]; cashEnabled?: boolean; cashWithoutCardAvailable?: boolean; guards?: Record<string, unknown> } = {}) {
  let current = options.current ?? true;
  const effects = { errors: vi.fn(), success: vi.fn(), open: vi.fn(() => ({})), assign: vi.fn(), basket: vi.fn(), checkout: vi.fn(), tracking: vi.fn(), refetch: vi.fn(), jingle: vi.fn() };
  const input = { restaurantId: "r", items: [{ id: "p", quantity: 1, selections: [] }], deliveryLocation: { latitude: 38.99, longitude: -0.5 }, paymentMethod: options.method ?? "stripe" };
  let payload: any;
  let callbacks: any;
  const toast = Object.assign(vi.fn(), { error: effects.errors, success: effects.success });
  // Una sesión y crypto deterministas por harness: ningún test comparte bearer keys.
  const sessionValues = new Map<string, string>();
  const localStorage = { getItem: vi.fn((name: string) => sessionValues.get(name) ?? null), setItem: vi.fn((name: string, value: string) => { sessionValues.set(name, value); }), removeItem: vi.fn((name: string) => { sessionValues.delete(name); }) };
  const crypto = { randomUUID: vi.fn().mockReturnValueOnce("00000000-0000-4000-8000-000000000001").mockReturnValue("00000000-0000-4000-8000-000000000002") };
  const attempts = createCustomerCheckoutAttemptStore({ storage: localStorage, randomKey: crypto.randomUUID });
  const context = {
    releaseCheckoutReady: options.releaseReady ?? true,
    checkoutRecoveryPending: false, pendingCheckoutOrderId: null, setPendingCheckoutOrderId: vi.fn(),
    paymentMethod: options.method ?? "stripe", cashPaymentsEnabled: options.cashEnabled ?? false, cashWithoutCardAvailable: options.cashWithoutCardAvailable ?? false, allowedPaymentMethods: options.allowed ?? ["stripe", "bizum", "cash"], isCustomerCheckoutMethodEnabled, isRestaurantOrderable, scheduledFor: null, cashUnavailableCopy: "cash blocked", cartRestaurant: { id: "r", name: "R" }, cart: input.items,
    paymentMethodReady: true, paymentUnavailableMessage: "Método no disponible", paymentMethodsQuery: { refetch: vi.fn() },
    customerEmail: "checkout@example.test", checkoutEmail, crypto, localStorage,
    user: (options.authenticated ?? true) ? { id: "A" } : null,
    customerCheckoutAttemptScope, prepareCustomerCheckoutAttempt: attempts.prepare, preserveCustomerCheckoutAttempt: vi.fn(attempts.preserve), completeCustomerCheckoutAttempt: attempts.complete, rejectUncreatedCustomerCheckoutAttempt: vi.fn(attempts.rejectNotCreated), replaceUnsubmittedCustomerCheckoutAttempt: vi.fn(attempts.replaceUnsubmitted),
    quoteReady: options.ready ?? true, checkoutMutation: { isPending: false, mutate: vi.fn((p, c) => { payload = p; callbacks = c; }) },
    quoteReadyForCheckout, quoteQuery: { data: quote, isCurrent: () => current, isFetching: false, isError: false, dataUpdatedAt: Date.now(), refetch: effects.refetch },
    subtotalCents: 1000, deliveryLocation: input.deliveryLocation, basketValid: true, catalogUpdatedAt: 1, quoteMessage: "recotiza", isAuthenticated: options.authenticated ?? true,
    toast, window: { location: { origin: "https://example.test", assign: effects.assign }, open: effects.open, dispatchEvent: vi.fn(), crypto, localStorage }, CustomEvent: class {},
    coverage: "covered", addressOpen: false, openAddressDialog: vi.fn(),
    guestPaymentAllowed: (options.authenticated ?? true) || ["stripe", "bizum"].includes(options.method ?? "stripe"),
    checkoutRecipient, basketConfirmationKey, basket: emptyBasket, submittedBasket: { current: null }, validGuestToken,
    setGuestAccess: vi.fn(), saveGuestOrderAccess: vi.fn(() => true), setRequestedOrderId: vi.fn(), setCheckoutReturnOrderId: vi.fn(),
    setAddressOpen: vi.fn(), validCanonicalQuote, quoteInput: input, address: "Calle test 1", deliveryNote: "", recipientName: "Destinatario QA", recipientPhone: "+34 600 000 000", total: quote.totalCents / 100,
    checkoutMatchesQuote, checkoutResponseAction, setCheckoutOpen: effects.checkout, setTracking: effects.tracking, setBasket: effects.basket,
    customerPaymentErrorMessage,
    hasPersistedCustomerOrderId, customerOrderPayment, emptyBasket, setDeliveryNote: vi.fn(), checkoutJingle: { beginPendingFromGesture: effects.jingle },
  };
  Object.assign(context, options.guards);
  const js = ts.transpileModule(`const submit = ${submitSource};`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const renderSubmit = () => new Function(...Object.keys(context), `${js}\nreturn submit;`)(...Object.values(context));
  let submit = renderSubmit();
  return {
    get submit() { return submit; }, effects, context, input, attempts,
    get payload() { return payload; }, get callbacks() { return callbacks; },
    setCurrent(value: boolean) { current = value; },
    setQuote(nextQuote: typeof quote) {
      context.quoteQuery.data = nextQuote; context.quoteQuery.dataUpdatedAt = Date.now();
      context.total = nextQuote.totalCents / 100;
      // Como un nuevo render de Home: actualiza valores léxicos, conserva el store de pestaña.
      submit = renderSubmit();
    },
  };
}
afterEach(() => vi.unstubAllGlobals());
describe("guest -> existing tRPC checkout (real submit AST, offline mocks)", () => {
  const guestToken = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopq";
  const acknowledgement = { orderId: "guest-test-order", paymentMethod: "stripe", paymentState: "pending_payment", checkoutUrl: "https://checkout.stripe.com/c/pay/mock", totalCents: 1349, creditAppliedCents: 0, guestToken };
  it.each([
    { authenticated: true, email: "", disabled: false },
    { authenticated: false, email: "", disabled: true },
    { authenticated: false, email: "malformed", disabled: true },
    { authenticated: false, email: "guest@example.test", disabled: false },
  ])("CTA conserva email obligatorio de invitado pero no exige un campo oculto a la cuenta: %j", ({ authenticated, email, disabled }) => {
    expect(checkoutDisabledSource).not.toBe("");
    const h = homeHarness(apiQuote(0, false, authenticated ? "A" : null), { authenticated });
    const context = { ...h.context, customerEmail: email, effectivePaymentMethod: "stripe", checkoutNeedsAddress: false };
    const js = ts.transpileModule(`const disabled = ${checkoutDisabledSource};`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
    expect(new Function(...Object.keys(context), `${js}\nreturn disabled;`)(...Object.values(context))).toBe(disabled);
  });
  it("submits as guest with the exact official expectation and recipient, without login; stores the access before payment", () => {
    const quote = apiQuote(300, false, null);
    const h = homeHarness(quote, { authenticated: false }); h.submit();
    expect(h.payload.expectation).toStrictEqual(quote.expectation);
    expect(h.payload.recipientName).toBe("Destinatario QA");
    expect(h.payload.customerEmail).toBe("checkout@example.test");
    expect(h.context.window.dispatchEvent).not.toHaveBeenCalled();
    expect(quote.creditAppliedCents).toBe(0);
    h.callbacks.onSuccess(acknowledgement);
    expect(h.context.saveGuestOrderAccess).toHaveBeenCalledWith(expect.objectContaining({ id: acknowledgement.orderId, guestToken }));
    expect(h.effects.open).toHaveBeenCalledOnce(); expect(h.effects.basket).not.toHaveBeenCalled();
    expect(h.context.setRequestedOrderId).toHaveBeenCalledWith(acknowledgement.orderId);
  });
  it.each([undefined, "short", "token with spaces"])("never opens payment or clears guest basket with missing/malformed token %s", guestToken => {
    const h = homeHarness(apiQuote(0, false, null), { authenticated: false }); h.submit();
    h.callbacks.onSuccess({ ...acknowledgement, guestToken });
    expect(h.effects.errors).toHaveBeenCalled(); expect(h.effects.open).not.toHaveBeenCalled(); expect(h.effects.basket).not.toHaveBeenCalled();
  });
  it("does not redirect if guest access cannot survive the payment return", () => {
    const h = homeHarness(apiQuote(0, false, null), { authenticated: false }); h.context.saveGuestOrderAccess.mockReturnValue(false); h.submit();
    h.callbacks.onSuccess(acknowledgement);
    expect(h.effects.open).not.toHaveBeenCalled(); expect(h.effects.assign).not.toHaveBeenCalled(); expect(h.effects.basket).not.toHaveBeenCalled();
  });
  it("no abre Stripe ni guarda acceso invitado si el orderId no se puede persistir durablemente", () => {
    const h = homeHarness(apiQuote(0, false, null), { authenticated: false });
    h.context.preserveCustomerCheckoutAttempt.mockReturnValue({ status: "preserved", persistence: "memory" });
    h.submit(); h.callbacks.onSuccess(acknowledgement);
    expect(h.effects.errors).toHaveBeenCalled(); expect(h.effects.open).not.toHaveBeenCalled();
    expect(h.context.saveGuestOrderAccess).not.toHaveBeenCalled(); expect(h.context.setPendingCheckoutOrderId).not.toHaveBeenCalled();
    expect(h.effects.basket).not.toHaveBeenCalled();
  });
  it.each([{ coverage: "not_covered" }, { coverage: "error" }, { deliveryLocation: null }, { addressOpen: true }, { recipientName: "" }, { recipientPhone: "+34 960 000 000" }, { customerEmail: "" }, { customerEmail: "malformed" }])("blocks final recipient/address/email guard before mutation %#", changes => {
    const h = homeHarness(apiQuote(0, false, null), { authenticated: false, guards: changes }); h.submit();
    expect(h.payload).toBeUndefined(); expect(h.effects.basket).not.toHaveBeenCalled(); expect(h.effects.jingle).not.toHaveBeenCalled();
  });
});
describe("API quote -> real Home submit/callback (AST, mocks; not DOM/E2E)", () => {
  it("envía el mismo código de bono de la quote al checkout sin descuento optimista ni perder expectation", () => {
    const quote = apiQuote();
    const quoteInput = withReferralPromoCode({ restaurantId: "r", items: [{ id: "p", quantity: 1, selections: [] }], deliveryLocation: { latitude: 38.99, longitude: -0.5 }, paymentMethod: "stripe" }, " ref-abc-1 ", true);
    const h = homeHarness(quote, { guards: { quoteInput } }); h.submit();
    expect(h.payload.promoCode).toBe("REF-ABC-1");
    expect(h.payload.expectation).toStrictEqual(quote.expectation);
    expect(h.payload.total).toBe(quote.totalCents / 100);
    expect(h.payload.items).toStrictEqual(quoteInput.items);
    expect(h.effects.success).not.toHaveBeenCalled(); expect(h.effects.open).not.toHaveBeenCalled();
    h.callbacks.onError({ message: "Este bono no está disponible", data: { checkoutNotCreated: true } });
    expect(h.effects.success).not.toHaveBeenCalled(); expect(h.effects.open).not.toHaveBeenCalled(); expect(h.effects.basket).not.toHaveBeenCalled();
  });
  it("impide crear el pedido y activar el jingle mientras se comprueba la versión", () => {
    const h = homeHarness(apiQuote(), { releaseReady: false });
    h.submit();
    expect(h.payload).toBeUndefined();
    expect(h.effects.jingle).not.toHaveBeenCalled();
    expect(h.effects.basket).not.toHaveBeenCalled();
  });

  it("persiste clave e intención en localStorage antes de invocar la mutación de checkout", () => {
    const h = homeHarness(); h.submit();
    expect(h.context.localStorage.setItem).toHaveBeenCalledOnce();
    expect(h.context.localStorage.setItem.mock.invocationCallOrder[0]).toBeLessThan(h.context.checkoutMutation.mutate.mock.invocationCallOrder[0]);
    expect(h.payload.idempotencyKey).toBe("00000000-0000-4000-8000-000000000001");
  });
  it.each(["write throws", "write ignored"])("sin almacenamiento durable bloquea antes de la mutación: %s", failure => {
    const h = homeHarness();
    if (failure === "write throws") h.context.localStorage.setItem.mockImplementation(() => { throw new Error("quota"); });
    if (failure === "write ignored") h.context.localStorage.setItem.mockImplementation(() => undefined);
    h.submit();
    expect(h.payload).toBeUndefined(); expect(h.effects.errors).toHaveBeenCalled();
    expect(h.effects.open).not.toHaveBeenCalled(); expect(h.effects.jingle).not.toHaveBeenCalled();
  });
  it.each([{ checkoutRecoveryPending: true }, { pendingCheckoutOrderId: "pending-order" }])("no crea otro pedido ni paga durante recuperación: %j", guard => {
    const h = homeHarness(apiQuote(), { guards: guard }); h.submit();
    expect(h.payload).toBeUndefined(); expect(h.context.localStorage.setItem).not.toHaveBeenCalled();
    expect(h.effects.open).not.toHaveBeenCalled(); expect(h.effects.jingle).not.toHaveBeenCalled();
  });

  it("Bizum uses its own quote expectation with zero card-only credits", () => {
    const stripe = apiQuote(300); const bizum = apiQuote(300, false, "A", "bizum");
    expect(bizum.creditAppliedCents).toBe(0); expect(bizum.totalCents).toBe(1349);
    expect(bizum.expectation.quoteToken).not.toBe(stripe.expectation.quoteToken);
    expect(() => api.assertCustomerQuoteExpectation(stripe.expectation, bizum.expectation)).toThrow("QUOTE_CHANGED");
  });
  it("sends Bizum unchanged and never records a URL-less manual request", () => {
    const h = homeHarness(apiQuote(0, false, "A", "bizum"), { method: "bizum", allowed: ["bizum", "cash"] }); h.submit();
    expect(h.payload.paymentMethod).toBe("bizum"); expect(h.payload.paymentPreference).toBeUndefined();
    expect(h.payload.expectation).toStrictEqual(h.context.quoteQuery.data.expectation);
    h.callbacks.onSuccess({ orderId: "mock-bizum", paymentMethod: "bizum", paymentState: "pending_bizum_confirmation", checkoutUrl: null, totalCents: 1349, creditAppliedCents: 0 });
    expect(h.effects.tracking).not.toHaveBeenCalled();
    expect(h.effects.open).not.toHaveBeenCalled(); expect(h.effects.success).not.toHaveBeenCalled();
  });
  it.each([{ method: "stripe", allowed: ["bizum", "cash"] }, { method: "bizum", allowed: ["stripe"] }])("blocks a method removed by restaurant refresh %j before mutation/jingle", options => {
    const h = homeHarness(apiQuote(), options as any); h.submit();
    expect(h.payload).toBeUndefined(); expect(h.effects.jingle).not.toHaveBeenCalled();
  });
  it("bloquea y recarga capacidades cuando el método deja de estar listo, sin pedido ni jingle", () => {
    const h = homeHarness(apiQuote(), { guards: { paymentMethodReady: false } }); h.submit();
    expect(h.payload).toBeUndefined(); expect(h.effects.jingle).not.toHaveBeenCalled(); expect(h.effects.basket).not.toHaveBeenCalled();
    expect(h.context.paymentMethodsQuery.refetch).toHaveBeenCalledOnce(); expect(h.effects.errors).toHaveBeenCalled();
  });
  it.each([{ paymentMethod: "stripe", paymentState: "pending_bizum_confirmation" }, { paymentMethod: "bizum", paymentState: "pending" }, {}])("does not confirm a missing/mismatched Bizum response %j", fields => {
    const h = homeHarness(apiQuote(), { method: "bizum" }); h.submit();
    h.callbacks.onSuccess({ orderId: "mock", checkoutUrl: null, totalCents: 1349, creditAppliedCents: 0, ...fields });
    expect(h.effects.tracking).not.toHaveBeenCalled(); expect(h.effects.basket).not.toHaveBeenCalled(); expect(h.effects.open).not.toHaveBeenCalled();
  });
  it.each([[0, false], [300, false], [300, true], [1349, false]])("accepts exact net and confirmed credit: balance=%i expired=%s", (credit, expired) => {
    const quote = apiQuote(credit, expired);
    expect(validCanonicalQuote(quote, 1000)).toBe(true);
    const h = homeHarness(quote); h.submit();
    expect(h.payload.expectation).toStrictEqual(quote.expectation);
    expect(h.payload.items).toStrictEqual(h.input.items);
    expect(h.payload.deliveryLocation).toStrictEqual(h.input.deliveryLocation);
    expect(h.payload.recipientName).toBe("Destinatario QA");
    expect(h.payload.recipientPhone).toBe("+34 600 000 000");
    expect(h.payload.paymentMethod).toBe("stripe");
    expect(h.payload.total).toBe(quote.totalCents / 100);
    h.callbacks.onSuccess({ orderId: "mock-order", checkoutUrl: "https://checkout.stripe.com/c/pay/mock", totalCents: quote.totalCents, creditAppliedCents: quote.creditAppliedCents });
    expect(h.effects.open).toHaveBeenCalledOnce();
    expect(h.effects.basket).not.toHaveBeenCalled();
  });
  it.each([{ totalCents: 1048 }, { creditAppliedCents: 299 }, { creditAppliedCents: undefined }, { totalCents: 1049.1 }, { currency: "USD" }])("blocks mismatched API callback %j without opening/clearing", changes => {
    const q = apiQuote(300); const h = homeHarness(q); h.submit();
    h.callbacks.onSuccess({ checkoutUrl: "https://checkout.stripe.com/c/pay/mock", orderId: "mock", totalCents: q.totalCents, creditAppliedCents: q.creditAppliedCents, ...changes });
    expect(h.effects.errors).toHaveBeenCalledOnce(); expect(h.effects.open).not.toHaveBeenCalled(); expect(h.effects.basket).not.toHaveBeenCalled(); expect(h.effects.checkout).not.toHaveBeenCalled();
  });
  it("compares the submitted quote, not a newer cached quote", () => {
    const q = apiQuote(300); const h = homeHarness(q); h.submit(); h.context.quoteQuery.data = apiQuote(400);
    h.callbacks.onSuccess({ orderId: "mock-order", totalCents: q.totalCents, creditAppliedCents: q.creditAppliedCents, checkoutUrl: "https://checkout.stripe.com/c/pay/mock" });
    expect(h.effects.open).toHaveBeenCalledOnce();
  });
  it("blocks stale preview at send and old-session success at callback", () => {
    const h = homeHarness(); h.setCurrent(false); h.submit(); expect(h.payload).toBeUndefined();
    const pending = homeHarness(); pending.submit(); pending.setCurrent(false); pending.callbacks.onSuccess({ totalCents: 1349, creditAppliedCents: 0, checkoutUrl: "https://checkout.stripe.com/c/pay/mock" });
    expect(pending.effects.open).not.toHaveBeenCalled();
  });
  it("keeps subtotal at current menu prices, not net credit", () => {
    const r = { id: "r", name: "R", menu: [{ id: "p", name: "P", description: "", price: 10 }], canOrder: true };
    const basket = addBasketItem(emptyBasket, r, r.menu[0], []);
    expect(basketSubtotalCents(basket)).toBe(1000);
    expect(validCanonicalQuote(apiQuote(300), basketSubtotalCents(basket))).toBe(true);
    expect(validCanonicalQuote(apiQuote(300), 700)).toBe(false);
  });
  it.each(["balance", "expiry", "identity"])("API exact expectation rejects changed %s before simulated effects", kind => {
    const q = apiQuote(300); const changed = kind === "balance" ? apiQuote(301) : kind === "expiry" ? apiQuote(300, true) : apiQuote(300, false, "B");
    const effect = vi.fn();
    expect(() => { api.assertCustomerQuoteExpectation(q.expectation, changed.expectation); effect(); }).toThrow("QUOTE_CHANGED");
    expect(effect).not.toHaveBeenCalled();
  });
  it("anonymous API preview has credit zero and must be recotized after login", () => {
    expect(apiQuote(300, false, null).creditAppliedCents).toBe(0);
    expect(apiQuote(300, false, null).expectation.quoteToken).not.toBe(apiQuote(300).expectation.quoteToken);
  });
});

describe("approved cash -> real Home submit/callback (offline AST)", () => {
  const quote = () => apiQuote(0, false, "A", "cash");
  const options = { method: "cash" as const, cashEnabled: true, cashWithoutCardAvailable: true };
  const ack = { orderId: "mock-persisted-cash", paymentMethod: "cash", paymentState: "pending_cash_collection", cashWithoutCardApproved: true, checkoutUrl: null, totalCents: 1349, creditAppliedCents: 0 };
  it("submits cash unchanged without card preference and clears only an approved persisted acknowledgement", () => {
    const h = homeHarness(quote(), options); h.submit();
    expect(h.payload.paymentMethod).toBe("cash"); expect(h.payload.paymentPreference).toBeUndefined();
    expect(h.effects.basket).not.toHaveBeenCalled();
    h.callbacks.onSuccess(ack);
    expect(h.effects.tracking).toHaveBeenCalledWith(expect.objectContaining({ id: ack.orderId, paymentMethod: "cash", paymentState: "pending_cash_collection", cashWithoutCardApproved: true }));
    expect(h.effects.basket).toHaveBeenCalledWith(emptyBasket);
    expect(h.effects.open).not.toHaveBeenCalled(); expect(h.effects.assign).not.toHaveBeenCalled(); expect(h.effects.success).not.toHaveBeenCalled();
  });
  it("si falla el borrado durable de cash mantiene el pedido pendiente y no permite otra solicitud", () => {
    const h = homeHarness(quote(), options); h.submit();
    h.context.localStorage.removeItem.mockImplementation(() => { throw new Error("bloqueado"); });
    h.callbacks.onSuccess(ack);
    expect(h.effects.errors).toHaveBeenCalled();
    expect(h.context.setPendingCheckoutOrderId).toHaveBeenCalledWith(ack.orderId);
    expect(h.context.setPendingCheckoutOrderId).not.toHaveBeenCalledWith(null);
    expect(h.effects.tracking).toHaveBeenCalled(); expect(h.effects.basket).toHaveBeenCalled();
  });
  it.each([{ cashWithoutCardApproved: undefined }, { cashWithoutCardApproved: false }, { cashWithoutCardApproved: "true" }, { paymentMethod: undefined }, { paymentMethod: "stripe" }, { paymentState: "authorized" }, { paymentState: "paid" }, { paymentState: undefined }, { orderId: undefined }, { orderId: "" }, { orderId: "  " }, { checkoutUrl: "https://checkout.stripe.com/c/pay/mock" }, { totalCents: 1350 }])("keeps basket and never opens card for invalid cash acknowledgement %j", changes => {
    const h = homeHarness(quote(), options); h.submit(); h.callbacks.onSuccess({ ...ack, ...changes });
    expect(h.effects.errors).toHaveBeenCalled(); expect(h.effects.basket).not.toHaveBeenCalled();
    expect(h.effects.tracking).not.toHaveBeenCalled(); expect(h.effects.open).not.toHaveBeenCalled(); expect(h.effects.assign).not.toHaveBeenCalled();
  });
  it.each([{ guards: { paymentMethodReady: false } }, { cashWithoutCardAvailable: false }, { authenticated: false }])("blocks unsafe cash before mutation and retains cart %j", changes => {
    const h = homeHarness(quote(), { ...options, ...changes }); h.submit();
    expect(h.payload).toBeUndefined(); expect(h.effects.basket).not.toHaveBeenCalled(); expect(h.effects.jingle).not.toHaveBeenCalled();
  });
  it("does not use cash approval to mark URL-less card payment as confirmed", () => {
    const h = homeHarness(); h.submit(); h.callbacks.onSuccess({ ...ack, paymentMethod: "stripe", paymentState: "pending_payment" });
    expect(h.effects.basket).not.toHaveBeenCalled(); expect(h.effects.tracking).not.toHaveBeenCalled(); expect(h.effects.open).not.toHaveBeenCalled();
  });
});

describe.each([false, true])("Home onError -> intento real y recotización offline, authenticated=%s", authenticated => {
  const scope = authenticated ? "account:A" : "guest";
  const storageKey = `${CUSTOMER_CHECKOUT_ATTEMPT_STORAGE_KEY}:${scope}`;
  const quote = () => apiQuote(0, false, authenticated ? "A" : null);
  function refreshedQuote(original: ReturnType<typeof apiQuote>, changeAmount = true) {
    const serviceFeeCents = original.serviceFeeCents + (changeAmount ? 100 : 0);
    const totalCents = original.totalCents + (changeAmount ? 100 : 0);
    return { ...original, serviceFeeCents, totalCents, expectation: { ...original.expectation, serviceFeeCents, totalCents, quoteToken: "f".repeat(64) } };
  }
  function expectNoFinalEffects(h: ReturnType<typeof homeHarness>) {
    expect(h.effects.basket).not.toHaveBeenCalled(); expect(h.effects.checkout).not.toHaveBeenCalled();
    expect(h.effects.tracking).not.toHaveBeenCalled(); expect(h.effects.open).not.toHaveBeenCalled();
    expect(h.effects.assign).not.toHaveBeenCalled(); expect(h.effects.success).not.toHaveBeenCalled();
    expect(h.context.saveGuestOrderAccess).not.toHaveBeenCalled();
  }

  it("metadata true sin pedido retira el intento, recotiza sin enviar y usa otra clave al continuar explícitamente", () => {
    const original = quote(); const h = homeHarness(original, { authenticated }); h.submit();
    const firstPayload = structuredClone(h.payload);
    const metadata = { checkoutNotCreated: true };
    h.callbacks.onError({ message: "Rechazo confirmado por la API", data: metadata });
    expect(h.context.preserveCustomerCheckoutAttempt).toHaveBeenCalledWith(expect.objectContaining({ scope, payload: firstPayload }));
    expect(h.context.rejectUncreatedCustomerCheckoutAttempt).toHaveBeenCalledWith(expect.objectContaining({ scope, payload: firstPayload }), metadata);
    expect(h.context.rejectUncreatedCustomerCheckoutAttempt.mock.results[0].value).toEqual({ status: "completed" });
    expect(h.context.localStorage.getItem(storageKey)).toBeNull();
    expect(h.context.toast).toHaveBeenCalledWith("Actualiza el importe", expect.any(Object));
    expect(h.effects.refetch).toHaveBeenCalledOnce();
    expect(h.context.checkoutMutation.mutate).toHaveBeenCalledOnce(); expect(h.effects.jingle).toHaveBeenCalledOnce();
    expectNoFinalEffects(h);

    const nextQuote = refreshedQuote(original);
    expect(validCanonicalQuote(nextQuote, 1000)).toBe(true);
    h.setQuote(nextQuote); h.submit();
    expect(h.context.checkoutMutation.mutate).toHaveBeenCalledTimes(2);
    expect(h.payload).toStrictEqual({ ...firstPayload, idempotencyKey: "00000000-0000-4000-8000-000000000002", total: nextQuote.totalCents / 100, expectation: nextQuote.expectation });
    expect(h.payload.idempotencyKey).not.toBe(firstPayload.idempotencyKey);
    expect(h.context.crypto.randomUUID).toHaveBeenCalledTimes(2);
    expect(JSON.parse(h.context.localStorage.getItem(storageKey)!)).toMatchObject({ scope, payload: h.payload });
    expectNoFinalEffects(h);
  });

  it.each([undefined, null, {}, { checkoutNotCreated: false }, { checkoutNotCreated: "true" }])("QUOTE_CHANGED con metadata ambigua %j conserva snapshot y clave; no admite importe distinto", metadata => {
    const original = quote(); const h = homeHarness(original, { authenticated }); h.submit();
    const firstPayload = structuredClone(h.payload);
    const stored = h.context.localStorage.getItem(storageKey);
    h.callbacks.onError({ message: "QUOTE_CHANGED: la cotización ha cambiado", ...(metadata === undefined ? {} : { data: metadata }) });
    expect(h.context.rejectUncreatedCustomerCheckoutAttempt).toHaveBeenCalledWith(expect.objectContaining({ scope, payload: firstPayload }), metadata);
    expect(h.context.rejectUncreatedCustomerCheckoutAttempt.mock.results[0].value).toEqual({ status: "blocked", reason: "unverified_completion" });
    expect(h.context.localStorage.getItem(storageKey)).toBe(stored);
    expect(h.effects.refetch).toHaveBeenCalledOnce();
    expect(h.context.checkoutMutation.mutate).toHaveBeenCalledOnce();
    expectNoFinalEffects(h);

    h.setQuote(refreshedQuote(original, false)); h.submit();
    expect(h.context.checkoutMutation.mutate).toHaveBeenCalledTimes(2);
    expect(h.payload).toStrictEqual(firstPayload);
    expect(h.payload.expectation).toStrictEqual(original.expectation);
    h.setQuote(refreshedQuote(original)); h.submit();
    expect(h.context.checkoutMutation.mutate).toHaveBeenCalledTimes(2);
    expect(h.context.toast.error).toHaveBeenLastCalledWith("Revisa el pedido anterior antes de continuar", expect.any(Object));
    expect(h.context.crypto.randomUUID).toHaveBeenCalledOnce();
    expect(h.context.localStorage.getItem(storageKey)).toBe(stored);
    expectNoFinalEffects(h);
  });

  it("timeout sin metadata no recotiza ni rota y el reintento envía exactamente la solicitud original", () => {
    const h = homeHarness(quote(), { authenticated }); h.submit();
    const firstPayload = structuredClone(h.payload);
    h.callbacks.onError(new Error("Timeout: respuesta perdida"));
    expect(h.effects.refetch).not.toHaveBeenCalled();
    expect(h.effects.errors).toHaveBeenCalledWith("No se pudo iniciar el pago", expect.any(Object));
    h.submit();
    expect(h.context.checkoutMutation.mutate).toHaveBeenCalledTimes(2);
    expect(h.payload).toStrictEqual(firstPayload); expect(h.context.crypto.randomUUID).toHaveBeenCalledOnce();
    expectNoFinalEffects(h);
  });

  it("metadata true no retira un intento ligado a pedido canónico ni permite otra solicitud de importe distinto", () => {
    const original = quote(); const h = homeHarness(original, { authenticated }); h.submit();
    const firstPayload = structuredClone(h.payload);
    const order = { orderId: "canonical-preserved-order", paymentMethod: "stripe", paymentState: "pending_payment", checkoutUrl: null, totalCents: original.totalCents, creditAppliedCents: 0 };
    h.callbacks.onSuccess(order);
    const stored = h.context.localStorage.getItem(storageKey);
    h.callbacks.onError({ message: "QUOTE_CHANGED", data: { checkoutNotCreated: true } });
    expect(h.context.rejectUncreatedCustomerCheckoutAttempt.mock.results[0].value).toEqual({ status: "blocked", reason: "unverified_completion" });
    expect(h.attempts.forOrder(scope, order.orderId)).toMatchObject({ scope, payload: firstPayload });
    expect(h.context.localStorage.getItem(storageKey)).toBe(stored);
    h.setQuote(refreshedQuote(original)); h.submit();
    expect(h.context.checkoutMutation.mutate).toHaveBeenCalledOnce(); expect(h.context.crypto.randomUUID).toHaveBeenCalledOnce();
    expectNoFinalEffects(h);
  });

  it("fallar el borrado de storage con metadata true conserva el reintento y bloquea una nueva intención", () => {
    const original = quote(); const h = homeHarness(original, { authenticated }); h.submit();
    const firstPayload = structuredClone(h.payload);
    const stored = h.context.localStorage.getItem(storageKey);
    vi.spyOn(h.context.localStorage, "removeItem").mockImplementation(() => { throw new Error("Storage bloqueado"); });
    h.callbacks.onError({ message: "Error de transporte", data: { checkoutNotCreated: true } });
    expect(h.context.rejectUncreatedCustomerCheckoutAttempt.mock.results[0].value).toEqual({ status: "blocked", reason: "storage_error" });
    expect(h.context.localStorage.getItem(storageKey)).toBe(stored);
    expect(h.effects.refetch).not.toHaveBeenCalled();
    h.setQuote(refreshedQuote(original, false)); h.submit();
    expect(h.payload).toStrictEqual(firstPayload);
    h.setQuote(refreshedQuote(original)); h.submit();
    expect(h.context.checkoutMutation.mutate).toHaveBeenCalledTimes(2); expect(h.context.crypto.randomUUID).toHaveBeenCalledOnce();
    expect(h.context.localStorage.getItem(storageKey)).toBe(stored);
    expectNoFinalEffects(h);
  });
});

describe("strict integer net/expectation/currency contract", () => {
  it.each([null, { deliveryFeeCents: undefined }, { expectation: null }, { creditAppliedCents: -1 }, { creditAppliedCents: 1349.1 }, { totalCents: 1348 }, { currency: "USD" }, { needsAddress: true }, { subtotalCents: Number.MAX_SAFE_INTEGER }])("rejects malformed quote %j", changes => {
    expect(validCanonicalQuote(changes === null ? null : { ...apiQuote(), ...changes }, 1000)).toBe(false);
  });
  it.each(["subtotalCents", "deliveryFeeCents", "serviceFeeCents", "creditAppliedCents", "totalCents", "quoteToken"])("rejects expectation mismatch for %s", key => {
    const q = apiQuote(300); q.expectation = { ...q.expectation, [key]: key === "quoteToken" ? "F".repeat(64) : q.expectation[key] + 1 };
    expect(validCanonicalQuote(q, 1000)).toBe(false);
  });
  it("rejects extra expectation keys and supports explicit EUR/eur without requiring absent API currency", () => {
    const q = apiQuote(); expect(validCanonicalQuote({ ...q, currency: "EUR" }, 1000)).toBe(true); expect(validCanonicalQuote({ ...q, currency: "eur" }, 1000)).toBe(true);
    expect(validCanonicalQuote({ ...q, expectation: { ...q.expectation, unsafeDiscount: true } }, 1000)).toBe(false);
    expect(customerQuoteExpectationSchema.safeParse({ ...q.expectation, unsafeDiscount: true }).success).toBe(false);
    expect(customerQuoteExpectationSchema.safeParse(q.expectation).success).toBe(true);
  });
  it("blocks future timestamps, missing address, stale age/catalog and in-flight errors", () => {
    const base = { quote: apiQuote(), subtotalCents: 1000, hasDeliveryLocation: true, basketValid: true, fetching: false, error: false, dataUpdatedAt: 2000, catalogUpdatedAt: 1000, now: 2001 };
    expect(quoteReadyForCheckout(base)).toBe(true);
    for (const changes of [{ now: 32000 }, { now: 1999 }, { dataUpdatedAt: 0 }, { fetching: true }, { error: true }, { catalogUpdatedAt: 2001 }, { hasDeliveryLocation: false }, { quote: { ...apiQuote(), needsAddress: true, deliveryFeeCents: null, serviceFeeCents: null, totalCents: null, creditAppliedCents: 0, expectation: null } }]) expect(quoteReadyForCheckout({ ...base, ...changes })).toBe(false);
  });
  it("shows API net and positive confirmed credit only", () => {
    const html = renderToStaticMarkup(createElement(CheckoutBreakdown, { quote: apiQuote(300), subtotalCents: 1000, ready: true, message: "" }));
    expect(html).toContain("Crédito aplicado por PIKI"); expect(html).toContain("10,49"); expect(html).toContain("3,00");
    const originalZeroServiceQuote = apiQuote(300);
    const zeroServiceQuote = { ...originalZeroServiceQuote, serviceFeeCents: 0, totalCents: 999, expectation: { ...originalZeroServiceQuote.expectation, serviceFeeCents: 0, totalCents: 999 } };
    const zeroServiceHtml = renderToStaticMarkup(createElement(CheckoutBreakdown, { quote: zeroServiceQuote, subtotalCents: 1000, ready: true, message: "" }));
    expect(zeroServiceHtml).toContain("Tasa de servicio"); expect(zeroServiceHtml).toContain("0,00"); expect(zeroServiceHtml).not.toMatch(/tasa de servicio 0|gratis|gratuita/i);
    const pending = renderToStaticMarkup(createElement(CheckoutBreakdown, { quote: apiQuote(300), subtotalCents: 1000, ready: false, message: "Pendiente" }));
    expect(pending).not.toContain("Crédito aplicado"); expect(pending).toContain("Pendiente");
  });
  it("labels only the confirmed promotional amount, without assuming its components", () => {
    const original = apiQuote();
    const quote = { ...original, promoDiscountCents: 500, totalCents: original.totalCents - 500, expectation: { ...original.expectation, promoDiscountCents: 500, totalCents: original.totalCents - 500 } };
    const ready = renderToStaticMarkup(createElement(CheckoutBreakdown, { quote, subtotalCents: 1000, ready: true, message: "" }));
    const pending = renderToStaticMarkup(createElement(CheckoutBreakdown, { quote, subtotalCents: 1000, ready: false, message: "Pendiente" }));
    expect(ready).toContain("Descuento promocional");
    expect(ready).toContain("5,00");
    expect(ready).not.toContain("envío gratis");
    expect(pending).not.toContain("Descuento promocional");
  });
});


describe("primary checkout button action", () => {
  it("refreshes a stale or missing quote instead of submitting an order", () => {
    const refreshQuote = vi.fn();
    const submitOrder = vi.fn();
    expect(runCustomerCheckoutAction(false, refreshQuote, submitOrder)).toBe("refresh_quote");
    expect(refreshQuote).toHaveBeenCalledOnce();
    expect(submitOrder).not.toHaveBeenCalled();
  });

  it("submits only after the quote is ready", () => {
    const refreshQuote = vi.fn();
    const submitOrder = vi.fn();
    expect(runCustomerCheckoutAction(true, refreshQuote, submitOrder)).toBe("submit_order");
    expect(submitOrder).toHaveBeenCalledOnce();
    expect(refreshQuote).not.toHaveBeenCalled();
  });
});
