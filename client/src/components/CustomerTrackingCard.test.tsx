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
        "Pagas en efectivo al recibir. El servidor todavía no registra el cobro.",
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
    const html = renderCard({ reference: "PIKI-123" });
    expect(html).toContain("Ya están cocinando");
    expect(html).toContain("Kazoku Xàtiva");
    expect(html).toContain("PIKI-123");
    expect(html).toContain("22,64");
    expect(html).toContain("Pagas en efectivo al recibir");
    expect(html).toContain("IVA incluido · Pago en efectivo al recibir");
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
});
