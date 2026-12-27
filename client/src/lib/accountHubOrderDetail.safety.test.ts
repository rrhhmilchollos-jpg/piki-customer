import { readFileSync } from "node:fs";
import { createElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as jsxRuntime from "react/jsx-runtime";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";
import { customerOrderCanTrackFulfillment, customerOrderPayment, customerOrderTrackingMessage } from "./customerOrderTracking";
import { orderReference } from "../../../shared/orderReference";
import { hasPersistedCustomerOrderId } from "./checkoutSafety";

const source = readFileSync(new URL("../components/AccountHub.tsx", import.meta.url), "utf8");
const ast = ts.createSourceFile("AccountHub.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const declarations = ast.statements.filter((node): node is ts.FunctionDeclaration => ts.isFunctionDeclaration(node)
  && ["orderTimeline", "useReorderOrder", "OrdersPanel", "OrderDetailPanel"].includes(node.name?.text ?? ""));
expect(declarations).toHaveLength(4);
let onTrackSource = "";
function visit(node: ts.Node) {
  if (ts.isJsxAttribute(node) && node.name.getText(ast) === "onTrack" && node.initializer && ts.isJsxExpression(node.initializer)) {
    onTrackSource = node.initializer.expression!.getText(ast);
  }
  ts.forEachChild(node, visit);
}
visit(ast);
function transpile(text: string) {
  return ts.transpileModule(text, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
}
function evaluate(text: string, context: Record<string, any>, result: string) {
  const require = (id: string) => {
    if (id === "react/jsx-runtime") return jsxRuntime;
    throw new Error(`Unmocked dependency ${id}`);
  };
  return new Function("require", "exports", ...Object.keys(context), `${transpile(text)}\nreturn ${result};`)(require, {}, ...Object.values(context));
}
function harness(data: any, flags: Record<string, boolean> = {}) {
  const useQuery = vi.fn(() => ({ data, isLoading: false, isError: false, ...flags }));
  const reorderMutate = vi.fn();
  const context = {
    customerOrderPayment, customerOrderTrackingMessage, customerOrderCanTrackFulfillment, orderReference,
    customerPollingInterval: (value: number) => value,
    trpc: { order: { get: { useQuery }, reorder: { useMutation: vi.fn(() => ({ mutate: reorderMutate, isPending: false, variables: undefined })) } } },
    ArrowLeft: () => null, ChevronRight: () => null, RotateCcw: () => null, Loader2: () => null,
    Check: () => createElement("svg", { "data-testid": "confirmed-step" }),
  };
  const panels = evaluate(declarations.map(node => node.getText(ast)).join("\n"), context, "({orderTimeline, OrdersPanel, OrderDetailPanel})");
  const onTrack = vi.fn();
  const tree = panels.OrderDetailPanel({ orderId: "mock-order", onBack: vi.fn(), onTrack });
  return { ...panels, onTrack, useQuery, reorderMutate, tree, html: renderToStaticMarkup(tree) };
}
function buttons(node: ReactNode): ReactElement<any>[] {
  if (Array.isArray(node)) return node.flatMap(buttons);
  if (!isValidElement(node)) return [];
  const element = node as ReactElement<any>;
  return [...(element.type === "button" ? [element] : []), ...buttons(element.props.children)];
}
const order = {
  id: "mock-order", orderNumber: "101842103254", pickupShortCode: "254", shortOrderNumber: "254", restaurant: "Mock", total: 13.49, totalCents: 1349,
  subtotalCents: 1000, deliveryFeeCents: 299, serviceFeeCents: 50, createdAt: 0,
  active: true, operationalStatus: "preparing", status: "preparing", address: "Calle mock 1",
  items: [{ itemId: "p", name: "Producto mock", quantity: 1, unitPriceCents: 1000, selectedOptions: [{ optionName: "Opción mock" }] }],
};
// This is the public list/get DTO, not Mongo's internal pending state.
const cash = { ...order, paymentMethod: "cash", paymentState: "pending_cash_collection", cashWithoutCardApproved: true };
const upstreamTimeline = ["Abonado", "Partner", "Listo", "Rider", "En camino", "Recibido"].map((label, index) => ({ key: `step-${index}`, label, completed: index <= 1, current: index === 1 }));

describe("real AccountHub detail/list payment truth (AST + SSR; offline, not DOM/E2E)", () => {
  it.each([undefined, upstreamTimeline])("approved pending cash DTO stays unpaid but operational with timeline %j", timeline => {
    const h = harness({ ...cash, timeline });
    const steps = h.orderTimeline(cash.operationalStatus, { ...cash, timeline });
    expect(steps[0]).toMatchObject({ completed: false, label: "Pedido registrado · efectivo al recibir" });
    expect(steps[1]).toMatchObject({ completed: true, label: "Partner" });
    if (timeline) expect(steps[1].key).toBe("step-1");
    expect(h.html).toContain("Total del pedido");
    expect(h.html).not.toContain("Total abonado");
    expect(h.html).not.toContain(">Abonado<");
    expect(h.html).not.toContain("Autorización confirmada");
    expect(h.html).toContain("no se ha pagado todavía");
    expect(h.html).toContain("sin garantía con tarjeta");
    expect(h.html).toContain("Producto mock");
    expect(h.html).toContain("Pedido #254");
    expect(h.html).toContain("101842103254");
    expect(h.html).toContain("Opción mock");
    expect(h.html).toContain("Calle mock 1");
    expect(h.html).toContain("13,49 €");
    const track = buttons(h.tree).find(button => button.props.children === "Seguir pedido en tiempo real");
    expect(track).toBeDefined(); track!.props.onClick();
    expect(h.onTrack).toHaveBeenCalledWith(expect.objectContaining({ paymentState: "pending_cash_collection", cashWithoutCardApproved: true }));
    expect(h.useQuery).toHaveBeenCalledWith({ id: "mock-order" }, expect.objectContaining({ retry: false, refetchInterval: 10_000 }));
  });
  it.each([undefined, upstreamTimeline])("Stripe pending cannot confirm payment or operational steps with timeline %j", timeline => {
    const data = { ...order, operationalStatus: "delivered", paymentMethod: "stripe", paymentState: "pending_payment", timeline };
    const h = harness(data);
    expect(h.orderTimeline(data.operationalStatus, data).every((step: any) => !step.completed)).toBe(true);
    expect(h.html).toContain("Pago pendiente de verificación");
    expect(h.html).toContain("Total del pedido");
    expect(h.html).not.toContain("Total abonado");
    expect(h.html).not.toContain("confirmed-step");
    expect(h.html).not.toContain("Pedido recibido");
  });
  it.each([
    {},
    { paymentMethod: "cash", paymentState: "pending_cash_collection" },
    { paymentMethod: "cash", paymentState: "pending", cashWithoutCardApproved: true },
    { paymentMethod: "stripe", paymentState: "pending_payment", cashWithoutCardApproved: true },
    { paymentMethod: "cash", paymentState: "pending_cash_collection", cashWithoutCardApproved: "true" },
  ])("missing/unapproved/noncanonical payment %j cannot borrow upstream timeline confirmation", payment => {
    const data = { ...order, ...payment, timeline: upstreamTimeline };
    const h = harness(data);
    expect(h.orderTimeline(data.operationalStatus, data).every((step: any) => !step.completed)).toBe(true);
    expect(h.html).not.toContain("Total abonado");
    expect(h.html).not.toContain("confirmed-step");
    expect(h.html).toContain("Consultar verificación del pedido");
  });
  it("authorized card allows operations without claiming a collected total", () => {
    const data = { ...order, paymentMethod: "stripe", paymentState: "authorized" };
    const h = harness(data);
    expect(h.html).toContain("Autorización confirmada");
    expect(h.html).not.toContain("Total abonado");
    expect(h.orderTimeline(data.operationalStatus, data)[0].completed).toBe(false);
    expect(h.orderTimeline(data.operationalStatus, data)[1].completed).toBe(true);
  });
  it("only the canonical paid state permits Total abonado", () => {
    const h = harness({ ...order, paymentMethod: "stripe", paymentState: "paid", timeline: upstreamTimeline });
    expect(h.html).toContain("Total abonado");
    expect(h.html).toContain(">Abonado<");
  });
  it.each([null, { ...cash, id: "not-the-requested-order" }])("null/mismatched owner lookup %j never exposes a detail or tracking callback", data => {
    const h = harness(data);
    expect(h.html).toContain("No se pudo cargar este pedido");
    expect(buttons(h.tree)).toHaveLength(1);
  });
  it("a failed refetch with stale cached data cannot expose its details", () => {
    const h = harness(cash, { isError: true });
    expect(h.html).toContain("No se pudo cargar este pedido");
    expect(buttons(h.tree)).toHaveLength(1);
  });
  it.each([cash, { ...order, paymentMethod: "stripe", paymentState: "pending_payment" }])("list retains the clickable ficha and canonical title for %j", data => {
    const h = harness(data); const onOpen = vi.fn();
    const tree = h.OrdersPanel({ orders: [data], loading: false, onBack: vi.fn(), onOpen });
    expect(renderToStaticMarkup(tree)).toContain(customerOrderTrackingMessage({ id: data.id, ...customerOrderPayment(data) }).title);
    const clickable = buttons(tree);
    expect(clickable).toHaveLength(3);
    const openCard = clickable.find(button => button.props["aria-label"] === "Ver el pedido 254");
    expect(openCard).toBeDefined(); openCard!.props.onClick();
    expect(onOpen).toHaveBeenCalledWith(data.id);
    // "Volver a pedir" solo pide al servidor el carrito reconstruido; no abre el pedido ni lo modifica.
    const reorderCard = clickable.find(button => button.props["aria-label"] === `Volver a pedir de ${data.restaurant}`);
    expect(reorderCard).toBeDefined(); reorderCard!.props.onClick();
    expect(h.reorderMutate).toHaveBeenCalledExactlyOnceWith({ id: data.id });
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
  it.each([cash, { ...order, paymentMethod: "stripe", paymentState: "pending_payment" }, order])("detail event keeps canonical fields without inventing a stage for %j", data => {
    expect(onTrackSource).not.toBe("");
    const dispatchEvent = vi.fn(); const setPanel = vi.fn();
    const onTrack = evaluate(`const onTrack = ${onTrackSource};`, {
      customerOrderPayment, setPanel, window: { dispatchEvent },
      CustomEvent: class { constructor(public type: string, public options: any) {} },
    }, "onTrack");
    onTrack(data);
    const event = dispatchEvent.mock.calls[0][0];
    expect(event.type).toBe("piki:open-order");
    expect(event.options.detail).toEqual({ id: data.id, shortOrderNumber: data.shortOrderNumber, restaurant: data.restaurant, totalCents: data.totalCents, ...customerOrderPayment(data) });
    expect(event.options.detail).not.toHaveProperty("stage");
    expect(setPanel).toHaveBeenCalledWith(null);
  });
  it("Home ignores callback confirmation hints and requests its authenticated owner lookup", () => {
    const home = readFileSync(new URL("../pages/Home.tsx", import.meta.url), "utf8");
    const homeAst = ts.createSourceFile("Home.tsx", home, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    let effect = "";
    function find(node: ts.Node) {
      if (ts.isCallExpression(node) && node.expression.getText(homeAst) === "useEffect" && node.arguments[0]?.getText(homeAst).includes('window.addEventListener("piki:open-order"')) effect = node.arguments[0].getText(homeAst);
      ts.forEachChild(node, find);
    }
    find(homeAst); expect(effect).not.toBe("");
    const addEventListener = vi.fn(); const setRequestedOrderId = vi.fn(); const setTracking = vi.fn();
    const run = evaluate(`const effect = ${effect};`, {
      hasPersistedCustomerOrderId, setRequestedOrderId, setTracking, setChatOpen: vi.fn(), setTrackingDismissedOrderId: vi.fn(),
      window: { addEventListener, removeEventListener: vi.fn() },
    }, "effect");
    run(); const listener = addEventListener.mock.calls[0][1];
    listener({ detail: { id: cash.id, stage: "confirmed", paymentState: "paid" } });
    expect(setRequestedOrderId).toHaveBeenCalledWith(cash.id);
    expect(setTracking).toHaveBeenCalledExactlyOnceWith(null);
    expect(home).toContain("liveTracking.id !== requestedOrderId");
    expect(home).toContain("enabled: isAuthenticated");
  });
});
