import { describe, expect, it } from "vitest";
import { checkoutResponseAction, hasApprovedCashWithoutCard, hasVerifiedPayment } from "./checkoutSafety";
import { customerCashWithoutCardAvailable } from "./customerPaymentMethods";
import { customerOrderCanTrackFulfillment, customerOrderPayment, customerOrderTrackingMessage, customerOrderTrackingStage } from "./customerOrderTracking";

const cash = { id: "mock-canonical-order", paymentMethod: "cash", paymentState: "pending_cash_collection", cashWithoutCardApproved: true };
describe("canonical cash acknowledgement and payment truth", () => {
  it("accepts approved persisted cash as a request, never as verified payment", () => {
    expect(checkoutResponseAction("cash", null, cash.paymentState, true, cash)).toBe("cash_request");
    expect(hasApprovedCashWithoutCard(cash)).toBe(true); expect(hasVerifiedPayment(cash.paymentState)).toBe(false);
    expect(customerOrderCanTrackFulfillment(cash)).toBe(true);
    expect(customerOrderTrackingMessage(cash).description).toContain("no se ha pagado todavía");
  });
  it.each([{ id: undefined }, { id: "" }, { id: " " }, { cashWithoutCardApproved: false }, { cashWithoutCardApproved: undefined }, { cashWithoutCardApproved: "true" }, { paymentMethod: "stripe" }, { paymentState: "pending" }, { paymentState: "success" }])("rejects noncanonical cash %j", changes => {
    const order = { ...cash, ...changes };
    expect(hasApprovedCashWithoutCard(order)).toBe(false);
    expect(checkoutResponseAction("cash", null, order.paymentState, true, order)).toBe("blocked");
    expect(customerOrderCanTrackFulfillment(order)).toBe(false);
  });
  it.each([{}, { cashCardGuaranteeRequired: true }, { cashCardGuaranteeRequired: undefined }, { cashCardGuaranteeRequired: "false" }])("global cash remains available without a card guarantee %j", policy => {
    expect(customerCashWithoutCardAvailable({ paymentMethods: ["cash"], ...policy } as any, true)).toBe(true);
  });
  it("requires published cash method and either explicit global or restaurant enablement", () => {
    expect(customerCashWithoutCardAvailable({ paymentMethods: ["cash"], cashCardGuaranteeRequired: false }, true)).toBe(true);
    expect(customerCashWithoutCardAvailable({ paymentMethods: ["cash"], cashCardGuaranteeRequired: false, cashPaymentsEnabled: true }, false)).toBe(true);
    expect(customerCashWithoutCardAvailable({ paymentMethods: ["stripe"], cashCardGuaranteeRequired: false }, true)).toBe(false);
    expect(customerCashWithoutCardAvailable({ paymentMethods: ["cash"], cashCardGuaranteeRequired: false }, false)).toBe(false);
  });
});

describe("customer tracking payment evidence", () => {
  it.each([{}, { paymentMethod: "stripe" }, { paymentMethod: "stripe", paymentState: "pending_payment" }, { paymentState: "pending" }, { paymentMethod: "bizum", paymentState: "pending_bizum_confirmation" }])("does not confirm list/get pending or missing fields %j even when operationally preparing", fields => {
    const order = { id: "mock", ...fields };
    expect(customerOrderTrackingStage("preparing", order)).toBe("unverified");
    expect(customerOrderCanTrackFulfillment(order)).toBe(false);
    expect(customerOrderTrackingMessage(order).title).not.toMatch(/confirmado|Lo tenemos/i);
  });
  it("keeps omitted canonical fields unknown instead of inferring from method, name or status", () => {
    expect(customerOrderPayment({ status: "preparing", name: "Kazoku", cashWithoutCardApproved: "true" })).toEqual({});
    expect(customerOrderPayment(cash)).toEqual({ paymentMethod: "cash", paymentState: "pending_cash_collection", cashWithoutCardApproved: true });
    expect(customerOrderPayment(null)).toEqual({});
  });
  it.each(["paid", "authorized"])("allows operational tracking only with actual %s state", paymentState => {
    expect(customerOrderTrackingStage("preparing", { id: "mock", paymentMethod: "stripe", paymentState })).toBe("preparing");
    expect(customerOrderTrackingStage("ready_for_pickup", { id: "mock", paymentMethod: "stripe", paymentState })).toBe("ready");
    expect(customerOrderTrackingStage("ready_for_pickup", { id: "mock", paymentMethod: "stripe", paymentState }, "assigned")).toBe("assigned");
    expect(customerOrderTrackingStage("picked_up", { id: "mock", paymentMethod: "stripe", paymentState })).toBe("picked_up");
    expect(customerOrderTrackingStage("on_the_way", { id: "mock", paymentMethod: "stripe", paymentState })).toBe("onway");
    expect(customerOrderTrackingStage("delivered", { id: "mock", paymentMethod: "stripe", paymentState })).toBe("delivered");
    expect(customerOrderTrackingStage("cancelled", { id: "mock", paymentMethod: "stripe", paymentState })).toBe("cancelled");
  });
  it("approved cash survives list/get normalization while its collection is still pending", () => {
    const payment = { id: cash.id, ...customerOrderPayment(cash) };
    expect(customerOrderTrackingStage("pending", payment)).toBe("confirmed");
    expect(customerOrderTrackingStage("ready_for_pickup", payment)).toBe("ready");
    expect(customerOrderTrackingMessage(payment).title).toBe("Pedido registrado · efectivo al recibir");
  });
  it("omitted get fields revoke earlier cash approval instead of borrowing restaurant policy", () => {
    expect(customerOrderTrackingStage("preparing", { id: cash.id, ...customerOrderPayment({ paymentMethod: "cash" }) })).toBe("unverified");
  });
});

describe("pedidos en efectivo cancelados o aceptados", () => {
  it("un pedido COD cancelado no muestra mensajes de Stripe y dice que no se cobró nada", () => {
    const cancelled = { id: cash.id, ...customerOrderPayment({ ...cash, status: "cancelled" }) };
    expect(customerOrderTrackingStage("cancelled", cancelled)).toBe("cancelled");
    const message = customerOrderTrackingMessage(cancelled);
    expect(message.title).toBe("Pedido cancelado · no se ha cobrado nada");
    expect(message.title).not.toMatch(/Stripe|pendiente de verificación/);
    expect(message.description).toContain("no se te ha cobrado nada");
  });
  it("efectivo aceptado por el servidor sin flag local se explica como efectivo al recibir", () => {
    expect(customerOrderTrackingMessage({ paymentMethod: "cash", paymentState: "pending_cash_collection" }).title).toBe("Efectivo al recibir");
  });
  it("un Stripe cancelado sin pago conserva el mensaje de pago no confirmado", () => {
    expect(customerOrderTrackingMessage({ id: "mock", paymentMethod: "stripe", paymentState: "cancelled" }).title).toBe("Pago no confirmado");
  });
  it("no copia el estado operativo no terminal como cancelación", () => {
    expect(customerOrderPayment({ status: "preparing" })).toEqual({});
    expect(customerOrderPayment({ status: "cancelled" })).toEqual({ status: "cancelled" });
  });
});
