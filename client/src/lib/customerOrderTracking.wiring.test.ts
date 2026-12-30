import { readFileSync } from "node:fs";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";
import { customerOrderPayment, customerOrderTrackingStage } from "./customerOrderTracking";
import { checkoutPaymentMessage, hasPersistedCustomerOrderId } from "./checkoutSafety";

const source = readFileSync(new URL("../pages/Home.tsx", import.meta.url), "utf8");
const cardSource = readFileSync(new URL("../components/CustomerTrackingCard.tsx", import.meta.url), "utf8");
const accountHubSource = readFileSync(new URL("../components/AccountHub.tsx", import.meta.url), "utf8");
const promotionsSource = readFileSync(new URL("./promotions.ts", import.meta.url), "utf8");
const expansionSource = readFileSync(new URL('../components/ExpansionSearch.tsx', import.meta.url), 'utf8');
const ast = ts.createSourceFile("Home.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const effects: string[] = [];
function visit(node: ts.Node) {
  if (ts.isCallExpression(node) && node.expression.getText(ast) === "useEffect" && node.arguments[0]) effects.push(node.arguments[0].getText(ast));
  ts.forEachChild(node, visit);
}
visit(ast);
function runEffect(selector: string, context: Record<string, any>) {
  const selected = effects.filter(text => text.includes(selector));
  expect(selected).toHaveLength(1);
  const js = ts.transpileModule(`const effect = ${selected[0]};`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  return new Function(...Object.keys(context), `${js}\nreturn effect();`)(...Object.values(context));
}

describe("real Home tracking effects (AST with offline mocks; no DOM/E2E)", () => {
  it("accepts a guest token from the confirmation URL and replaces it with a token-free URL", () => {
    expect(source).toContain('const urlToken = params.get("token")');
    expect(source).toContain("saveGuestOrderAccess({ version: 1, id: orderId, guestToken: urlToken");
    expect(source).toContain('window.history.replaceState({}, "", `/?order_id=${encodeURIComponent(orderId)}`)');
  });

  it.each(["?order_id=mock-not-found", "?order_id=mock&checkout=success"])('URL %s requests verification without opening or confirming an order', search => {
    const setTracking = vi.fn(); const setRequestedOrderId = vi.fn();
    runEffect('const orderId = params.get("order_id")', {
      URLSearchParams, hasPersistedCustomerOrderId, checkoutPaymentMessage, setTracking, setRequestedOrderId, setCheckoutReturnOrderId: vi.fn(),
      readGuestOrderAccess: () => null, saveGuestOrderAccess: vi.fn(() => false), validGuestToken: () => false, setGuestAccess: vi.fn(),
      window: { location: { search, pathname: "/" }, history: { replaceState: vi.fn() } }, toast: Object.assign(vi.fn(), { success: vi.fn() }),
    });
    expect(setRequestedOrderId).toHaveBeenCalledOnce(); expect(setTracking).not.toHaveBeenCalled();
  });
  it.each([undefined, null, { id: "different", status: "preparing" }])("missing/mismatched lookup %j does not open requested order", liveTracking => {
    const setTracking = vi.fn();
    runEffect('if (!requestedOrderId || !canReadTracking || !liveTracking', {
      requestedOrderId: "mock", canReadTracking: true, liveTracking, setTracking, setRequestedOrderId: vi.fn(), customerOrderPayment, customerOrderTrackingStage,
    });
    expect(setTracking).not.toHaveBeenCalled();
  });
  it.each([{}, { paymentMethod: "stripe", paymentState: "pending_payment" }, { paymentMethod: "cash", paymentState: "pending_cash_collection" }])("owner-scoped list %j opens as payment-unverified, not confirmed", payment => {
    const setTracking = vi.fn();
    runEffect('if (!isAuthenticated || tracking || requestedOrderId)', {
      isAuthenticated: true, tracking: null, requestedOrderId: null, recentActiveOrders: [{ id: "mock", active: true, status: "preparing", total: 10, ...payment }],
      trackingDismissedOrderId: null, setTracking, customerOrderPayment, customerOrderTrackingStage,
    });
    expect(setTracking).toHaveBeenCalledWith(expect.objectContaining({ id: "mock", stage: "unverified", ...payment }));
  });
  it.each([
    { id: "order-kazoku", restaurant: "Kazoku Xàtiva", total: 22.64, paymentMethod: "cash", paymentState: "pending_cash_collection" },
    { id: "order-burgers", restaurant: "Eleven Burgers Xàtiva", total: 18.75, paymentMethod: "stripe", paymentState: "pending_payment" },
  ])("uses the signed-in customer's own active order data across merchants: %#", order => {
    const setTracking = vi.fn();
    runEffect('if (!isAuthenticated || tracking || requestedOrderId)', {
      isAuthenticated: true, tracking: null, requestedOrderId: null,
      recentActiveOrders: [{ ...order, active: true, status: "preparing" }],
      trackingDismissedOrderId: null, setTracking, customerOrderPayment, customerOrderTrackingStage,
    });
    expect(setTracking).toHaveBeenCalledWith(expect.objectContaining({
      id: order.id,
      restaurant: order.restaurant,
      totalCents: Math.round(order.total * 100),
      paymentMethod: order.paymentMethod,
      paymentState: order.paymentState,
    }));
  });
  it("owner-scoped get opens approved cash without inventing a paid state", () => {
    const setTracking = vi.fn(); const liveTracking = { id: "mock", status: "pending", paymentMethod: "cash", paymentState: "pending_cash_collection", cashWithoutCardApproved: true, totalCents: 1349 };
    runEffect('if (!requestedOrderId || !canReadTracking || !liveTracking', {
      requestedOrderId: "mock", canReadTracking: true, liveTracking, setTracking, setRequestedOrderId: vi.fn(), customerOrderPayment, customerOrderTrackingStage,
    });
    expect(setTracking).toHaveBeenCalledWith(expect.objectContaining({ stage: "confirmed", paymentState: "pending_cash_collection", cashWithoutCardApproved: true }));
  });
  it("missing/error UI cannot celebrate a list or callback confirmation", () => {
    expect(source).toContain('orderTrackingQuery.isError || (orderTrackingQuery.isSuccess && !liveTracking)');
    expect(source).toContain('trackingLookupFailed || !canReadTracking ? undefined');
    expect(cardSource).toContain('function displayStepIndex(stage: TrackingStage, fulfillmentVerified: boolean)');
    expect(cardSource).toContain('if (!fulfillmentVerified || stage === "unverified" || stage === "cancelled") return -1;');
    expect(accountHubSource).toContain('new CustomEvent("piki:open-order"');
    expect(source).toContain('window.addEventListener("piki:open-order", openOrder)');
    expect(source).toContain('<CustomerTrackingCard');
    expect(source).not.toContain('PikiPassBanner');
    expect(source).toContain('<ExpansionSearch onResolution={selectExpansionResolution}');
    expect(source).toContain('data-home-hero');
    expect(readFileSync(new URL('../components/ExpansionSearch.tsx', import.meta.url), 'utf8')).toContain('aria-label="Buscar mi zona"');
    expect(source).not.toContain('launchPromotion');
    expect(source).not.toContain('PIKI5');
    expect(promotionsSource).toContain('code: "BIENVENIDA"');
    expect(promotionsSource).toContain('2026-11-22T00:00:00+01:00');
    expect(promotionsSource).toContain('2027-01-01T00:00:00+01:00');
    expect(promotionsSource).toContain('active: false');
    expect(promotionsSource).toContain('BIENVENIDA está retirada y no se aplica a cuentas nuevas ni antiguas');
    expect(promotionsSource).not.toContain('5 € de regalo en tu primer pedido');
    expect(source).not.toContain('loadPublicWelcomePromotion(API_URL, signal)');
    expect(source).not.toContain('El mejor bocado');
    expect(source).toContain('catalogueMunicipality ? `Abierto ahora en ${catalogueMunicipality.name}` : "Abierto ahora cerca de ti"');
    expect(source).not.toContain('aria-label="Partners PIKI y fichas del catálogo"');
    expect(source).not.toContain('Fichas publicadas en esta localidad');
    expect(source).not.toContain('Llévate la ruta navideña de PIKI');
    expect(source).not.toContain('Catálogo por localidad');
    expect(source).not.toContain('¿Dónde te llevamos tu pedido?');
    expect(source).not.toContain('aria-label="Elegir dirección de entrega"');
    expect(source).not.toContain('InstallAppBanner');
    const homeAddressSurface = source.slice(source.indexOf('</header>'), source.indexOf('<main>'));
    const hero = source.slice(source.indexOf('<section data-home-hero'), source.indexOf('</section>', source.indexOf('<section data-home-hero')));
    // The modern hero retains explicit coverage/address controls. They never
    // acknowledge an order or payment; those guards remain asserted above/below.
    expect(homeAddressSurface).not.toContain('data-home-free-delivery-banner');
    expect(homeAddressSurface).not.toContain('¿Dónde te entregamos?');
    expect(expansionSource).toContain('aria-label="Buscar mi zona"');
    expect(hero).toContain('openAddressDialog');
    expect(hero).toContain('data-home-saved-address');
    expect(source).not.toContain('"¡Lo tenemos!"');
    expect(source).not.toContain('detail.stage || "confirmed"');
  });
});
