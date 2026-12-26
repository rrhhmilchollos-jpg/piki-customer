import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CustomerTrackingCard } from "./CustomerTrackingCard";

const renderCard = (
  overrides: Partial<React.ComponentProps<typeof CustomerTrackingCard>> = {}
) =>
  renderToStaticMarkup(
    createElement(CustomerTrackingCard, {
      headline: "Ya están cocinando",
      restaurant: "Kazoku Xàtiva",
      statusLabel: "en cocina",
      stage: "preparing",
      fulfillmentVerified: true,
      paymentTitle: "Pedido registrado · efectivo al recibir",
      paymentDescription:
        "Pagas en efectivo al recibir. Todavía no hemos registrado el cobro.",
      paymentLabel: "Pagas en efectivo al rider",
      receiptPaymentLabel: "Pago en efectivo al recibir",
      totalCents: 2264,
      cashDue: true,
      pickupReady: false,
      lookupFailed: false,
      onClose: vi.fn(),
      children: null,
      ...overrides,
    })
  );

describe("CustomerTrackingCard", () => {
  it("presenta estado, local, importe y aviso real de efectivo", () => {
    const html = renderCard({ reference: "#254", orderNumber: "101842103254" });
    expect(html).toContain("Ya están cocinando");
    expect(html).toContain("Kazoku Xàtiva");
    expect(html).toContain("#254");
    expect(html).toContain("101842103254");
    expect(html).toContain("bg-[#173f2d]");
    expect(html).toContain("bg-[radial-gradient(ellipse_at_top,#fffdf5_0%,#f6f4ec_75%)]");
    expect(html).toContain("22,64");
    expect(html).toContain("Pagas en efectivo al recibir");
    expect(html).toContain("IVA incluido · Pago en efectivo al recibir");
    expect((html.match(/Pagas en efectivo al rider/g) ?? [])).toHaveLength(1);
    expect(html).not.toContain("22.64 €");
  });

  it("muestra el detalle del ticket disponible y una indicación si falta", () => {
    const html = renderCard({
      receipt: {
        items: [
          {
            name: "Ramen",
            quantity: 2,
            unitPriceCents: 900,
            options: ["Picante"],
          },
        ],
        scheduledFor: "2026-11-22T10:30:00.000Z",
        scheduledTimeZone: "Europe/Madrid",
        subtotalCents: 1800,
        deliveryFeeCents: 300,
        serviceFeeCents: 164,
        creditAppliedCents: 0,
        promoDiscountCents: 0,
        totalCents: 2264,
      },
    });
    expect(html).toContain("TICKET DE COMPRA");
    expect(html).toContain("Ramen");
    expect(html).toContain("Picante");
    expect(html).toContain("Gastos de gestión");
    expect(html).toContain("PEDIDO PROGRAMADO · HORA LOCAL DEL COMERCIO");
    expect(html).toContain("11:30");
    expect(renderCard()).toContain(
      "El detalle de productos no está disponible ahora mismo."
    );
  });

  it("no muestra importes ni el ticket cuando la búsqueda del pedido falla", () => {
    const html = renderCard({
      lookupFailed: true,
      paymentTitle: "Pedido no verificado",
      totalCents: 2264,
    });
    expect(html).toContain("Pedido no verificado");
    expect(html).not.toContain("22,64");
    expect(html).not.toContain("TICKET DE COMPRA");
  });

  it.each([
    { stage: "unverified", fulfillmentVerified: false, activeSteps: 0, headline: "Comprobando pedido" },
    { stage: "confirmed", fulfillmentVerified: true, activeSteps: 1, headline: "Pedido registrado" },
    { stage: "preparing", fulfillmentVerified: true, activeSteps: 2, headline: "Ya están cocinando" },
    { stage: "ready", fulfillmentVerified: true, activeSteps: 3, headline: "¡Pedido listo!" },
    { stage: "assigned", fulfillmentVerified: true, activeSteps: 4, headline: "Tu Rider ya está asignado" },
    { stage: "picked_up", fulfillmentVerified: true, activeSteps: 5, headline: "Pedido recogido" },
    { stage: "onway", fulfillmentVerified: true, activeSteps: 6, headline: "Va de camino" },
    { stage: "delivered", fulfillmentVerified: true, activeSteps: 7, headline: "Pedido entregado" },
  ] as const)("renders $stage progress correctly in the customer interface", ({ stage, fulfillmentVerified, activeSteps, headline }) => {
    const html = renderCard({ stage, fulfillmentVerified, headline });
    const progressStart = html.indexOf('aria-label="Progreso del pedido"');
    const progressEnd = html.indexOf("<section", progressStart);
    const progress = html.slice(progressStart, progressEnd);

    expect(html).toContain(headline);
    expect(progressStart).toBeGreaterThanOrEqual(0);
    expect(progress.split("bg-[#FFD72E]").length - 1).toBe(activeSteps);
  });

  it("mantiene las etiquetas de progreso separadas y desplazables en móvil", () => {
    const html = renderCard({ stage: "onway" });
    const progressStart = html.indexOf('aria-label="Progreso del pedido"');
    const progressEnd = html.indexOf("<section", progressStart);
    const progress = html.slice(progressStart, progressEnd);

    expect(progress).toContain("min-w-[36rem]");
    expect(progress).toContain("whitespace-nowrap");
    expect(progress.indexOf("Recogido")).toBeLessThan(progress.indexOf("En ruta"));
    expect(progress.indexOf("En ruta")).toBeLessThan(progress.indexOf("Entregado"));
  });

  it("shows cancellation as an explicit terminal state instead of a false delivery step", () => {
    const html = renderCard({ stage: "cancelled", headline: "Pedido cancelado" });
    expect(html).toContain("Pedido cancelado. Si necesitas ayuda");
    expect(html).not.toContain("En ruta");
  });
  it("mantiene ayuda telefónica de un toque para invitados, cancelación y fallo de consulta", () => {
    for (const overrides of [{}, { lookupFailed: true }, { stage: "cancelled" as const }]) {
      const html = renderCard(overrides);
      expect(html).toContain('href="tel:+34634038662"');
      expect(html).toContain("Ayuda PIKI · 634 038 662");
      expect(html).not.toContain("soporte desde tu cuenta");
    }
  });
});
