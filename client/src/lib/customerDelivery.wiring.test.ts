import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const homeSource = readFileSync(new URL("../pages/Home.tsx", import.meta.url), "utf8");
const trackingSource = readFileSync(new URL("../components/CustomerLiveTracking.tsx", import.meta.url), "utf8");
const cardSource = readFileSync(new URL("../components/CustomerTrackingCard.tsx", import.meta.url), "utf8");
const accountSource = readFileSync(new URL("../components/AccountHub.tsx", import.meta.url), "utf8");
const supportSource = readFileSync(new URL("../components/CustomerSupport.tsx", import.meta.url), "utf8");
const customerSources = [homeSource, trackingSource, cardSource, accountSource, supportSource].join("\n");

// Source wiring follows customerHome.wiring.test.ts: no live orders or backend changes.
// Map pins and the account's device-authentication PIN are unrelated to delivery credentials.
describe("customer delivery without QR/PIN credentials", () => {
  it("no monta un panel de credenciales encima del seguimiento de Home", () => {
    expect(homeSource).not.toContain("DeliveryCredentials");
    expect(homeSource).toContain("{tracking && <CustomerTrackingCard");
    expect(homeSource).toContain("</CustomerTrackingCard>}");
  });

  it("no consulta ni pollea credenciales de entrega desde las vistas de cliente", () => {
    expect(customerSources).not.toMatch(/\bdeliveryCredentials\b/);
    expect(customerSources).not.toMatch(/\b(?:deliveryPin|deliveryQrToken|qrToken)\b/);
  });

  it("Home no importa el generador QR ni produce una imagen de credenciales", () => {
    expect(homeSource).not.toMatch(/from\s+["']qrcode["']/);
    expect(homeSource).not.toContain("QRCode");
    expect(homeSource).not.toContain("toDataURL");
    expect(homeSource).not.toContain("qrDataUrl");
    expect(homeSource).not.toContain("setQrDataUrl");
  });

  it("Home no pide al cliente mostrar un PIN o QR para cerrar la entrega", () => {
    expect(homeSource).not.toMatch(/\b(?:QR|PIN)\b/);
    for (const phrase of [
      "Código de entrega seguro",
      "Muéstraselo al rider al recibir el pedido",
      "La entrega solo se cierra con este PIN o QR",
      "QR de confirmación de entrega",
      "PIN del cliente",
      "Pide al cliente su PIN",
    ]) {
      expect(customerSources, phrase).not.toContain(phrase);
    }
  });

  it("conserva las consultas verificadas del pedido y GPS para cuenta e invitado", () => {
    expect(homeSource).toContain("trpc.order.get.useQuery(trackingInput");
    expect(homeSource).toContain("trpc.order.customerTracking.useQuery(trackingInput");
    expect(homeSource).toContain("enabled: canReadTracking");
    expect(homeSource).toContain("guestAccessVerified={Boolean(trackingGuestToken && liveTracking)}");
    expect(homeSource).toContain("latestRiderTracking<CustomerTrackingView>");
    expect(homeSource).toContain("useVerifiedCustomerOrders(isAuthenticated)");
  });

  it("conserva el mapa y la identidad del rider sin reemplazarlos por credenciales", () => {
    expect(homeSource).toContain("<CustomerLiveTracking");
    expect(homeSource).toContain("tracking={riderTracking ?");
    expect(homeSource).toContain("onOpenChat={() => setChatOpen(true)}");
    expect(trackingSource).toContain("customerRiderIdentity(tracking)");
    expect(trackingSource).toContain("<MapView");
    expect(trackingSource).toContain("tracking!.latitude!");
    expect(trackingSource).toContain("tracking!.longitude!");
    expect(trackingSource).toContain('kind: "rider"');
  });

  it("conserva el chat privado y la llamada al soporte desde la cuenta", () => {
    expect(homeSource).toContain("<OrderChat orderId={tracking.id}");
    expect(homeSource).toContain("customerChatAvailable(liveTracking?.status)");
    expect(homeSource).toContain("customerChatFinished(liveTracking?.status)");
    expect(homeSource).toContain("trpc.order.messages.useQuery");
    expect(homeSource).toContain("trpc.order.sendMessage.useMutation");
    expect(homeSource).toContain("<AccountHub />");
    expect(accountSource).toContain("<CustomerSupport />");
    expect(supportSource).toContain('href="tel:+34634038662"');
  });

  it("conserva el cobro, la garantía, el recibo y el estado entregado del pedido", () => {
    expect(homeSource).toContain("cashNeedsGuaranteeVerification &&");
    expect(homeSource).toContain("<CodCardGuarantee orderId={tracking.id}");
    expect(homeSource).toContain("maxOrderCents={paymentPolicy?.cash.maxOrderCents ?? null}");
    expect(homeSource).toContain("totalCents={trackingTotalCents}");
    expect(homeSource).toContain("cashDue={!cashOrderCancelled && cashWithoutCardApproved && trackingPayment?.paymentState !== \"paid\"}");
    expect(homeSource).toContain("receipt={liveTracking?.receipt ?? null}");
    expect(cardSource).toContain("<OrderReceipt");
    expect(cardSource).toContain('stage === "delivered"');
    expect(cardSource).toContain("Pedido entregado. ¡Que aproveche!");
    expect(homeSource).not.toContain("trpc.rider.confirmDelivery");
  });
});
