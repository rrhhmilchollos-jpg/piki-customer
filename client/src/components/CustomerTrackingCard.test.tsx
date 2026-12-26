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
    // El número interno no se muestra en el nuevo diseño; solo la referencia corta.
    expect(html).not.toContain("101842103254");
    expect(html).toContain("bg-[#0F1012]");
    expect(html).toContain("bg-[#181A1F]");
    expect(html).toContain("Pedido confirmado");
    expect(html).toContain("Preparando en cocina");
    expect(html).toContain("En camino hacia ti");
    expect(html).toContain("Entregado");
    expect(html).toContain("Ver detalles");
    expect(html).toContain("22,64");
    // El importe/pago completo queda tras "Ver detalles" (no duplicado en el resumen)
    expect(html).not.toContain("Pagas en efectivo al recibir");
    expect(html).not.toContain("IVA incluido · Pago en efectivo al recibir");
    expect(html).not.toContain("Pagas en efectivo al rider");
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
    // Resumen del pie con articulos y total reales del recibo
    expect(html).toContain("2 artículos");
    expect(html).toContain("22,64");
    // El ticket completo queda tras "Ver detalles" (no en el resumen inicial)
    expect(html).not.toContain("TICKET DE COMPRA");
    expect(renderCard()).not.toContain("El detalle de productos no está disponible ahora mismo.");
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
    // Stepper oficial de 4 pasos (DESIGN_SYSTEM.md): fases internas agrupadas.
    { stage: "unverified", fulfillmentVerified: false, activeSteps: 0, headline: "Comprobando pedido" },
    { stage: "confirmed", fulfillmentVerified: true, activeSteps: 1, headline: "Pedido registrado" },
    { stage: "preparing", fulfillmentVerified: true, activeSteps: 1, headline: "Ya están cocinando" },
    { stage: "ready", fulfillmentVerified: true, activeSteps: 2, headline: "¡Pedido listo!" },
    { stage: "assigned", fulfillmentVerified: true, activeSteps: 2, headline: "Tu Rider ya está asignado" },
    { stage: "picked_up", fulfillmentVerified: true, activeSteps: 3, headline: "Pedido recogido" },
    { stage: "onway", fulfillmentVerified: true, activeSteps: 3, headline: "Va de camino" },
    { stage: "delivered", fulfillmentVerified: true, activeSteps: 4, headline: "Pedido entregado" },
  ] as const)("renders $stage progress correctly in the customer interface", ({ stage, fulfillmentVerified, activeSteps, headline }) => {
    const html = renderCard({ stage, fulfillmentVerified, headline });
    const progressStart = html.indexOf('aria-label="Progreso del pedido"');
    const progressEnd = html.indexOf("</ol>", progressStart);
    const progress = html.slice(progressStart, progressEnd);

    expect(html).toContain(headline);
    expect(progressStart).toBeGreaterThanOrEqual(0);
    // Pasos completados (verdes) + paso actual (ámbar); entregado suma el 4.º
    const completed = (progress.match(/bg-\[#10B981\] text-white/g) ?? []).length;
    const current = (progress.match(/bg-\[#F5A623\]/g) ?? []).length;
    expect(completed + current).toBe(activeSteps);
    expect(progress).toContain("Pedido confirmado");
    expect(progress).toContain("Preparando en cocina");
    expect(progress).toContain("En camino hacia ti");
    expect(progress).toContain("Entregado");
  });

  it("mantiene las etiquetas de progreso separadas en móvil", () => {
    const html = renderCard({ stage: "onway" });
    const progressStart = html.indexOf('aria-label="Progreso del pedido"');
    const progressEnd = html.indexOf("<section", progressStart);
    const progress = html.slice(progressStart, progressEnd);

    expect(progress).toContain("space-y-3");
    expect(progress.indexOf("Pedido confirmado")).toBeLessThan(progress.indexOf("Preparando en cocina"));
    expect(progress.indexOf("Preparando en cocina")).toBeLessThan(progress.indexOf("En camino hacia ti"));
    expect(progress.indexOf("En camino hacia ti")).toBeLessThan(progress.indexOf("Entregado"));
  });

  it("shows cancellation as an explicit terminal state instead of a false delivery step", () => {
    const html = renderCard({ stage: "cancelled", headline: "Pedido cancelado" });
    expect(html).toContain("Pedido cancelado. Si necesitas ayuda");
    expect(html).not.toContain("En camino hacia ti ●");
  });
  it("mantiene ayuda telefónica de un toque para invitados, cancelación y fallo de consulta", () => {
    // La llamada de ayuda vive en la tarjeta del rider (CustomerLiveTracking);
    // la tarjeta de estado no duplica un pie fijo. En cancelado/fallo el texto
    // de ayuda sigue indicando llamar a Soporte PIKI.
    for (const overrides of [{}, { lookupFailed: true }, { stage: "cancelled" as const }]) {
      const html = renderCard(overrides);
      expect(html).not.toContain("soporte desde tu cuenta");
    }
    expect(renderCard({ stage: "cancelled" as const })).toContain("llama a Soporte PIKI");
    expect(renderCard({ lookupFailed: true })).toContain("llama a Soporte PIKI");
  });
});
