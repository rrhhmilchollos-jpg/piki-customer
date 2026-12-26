import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { RiderOfferAlert, offerCountdownLabel, type RiderOfferAlertData } from "./RiderOfferAlert";

const offer: RiderOfferAlertData = {
  id: "PK-4082",
  restaurant: "Go Tacos Canals",
  address: "Calle Major 42, 2ºB · Canals",
  payout: 4.8,
  distanceKm: 0.6,
  etaMinutes: 12,
  total: 33,
};

const render = (overrides: Partial<React.ComponentProps<typeof RiderOfferAlert>> = {}) =>
  renderToStaticMarkup(
    createElement(RiderOfferAlert, {
      offer,
      secondsLeft: 38,
      windowSeconds: 40,
      accepting: false,
      zoneLabel: "Canals",
      connected: true,
      shiftOrders: 7,
      shiftEarningsEuros: 34.2,
      gpsActive: true,
      onAccept: vi.fn(),
      ...overrides,
    })
  );

describe("RiderOfferAlert", () => {
  it("replica el diseno oficial: ganancia, recogida, entrega y solo aceptar", () => {
    const html = render();
    expect(html).toContain("Modo Rider · Canals");
    expect(html).toContain("Conectado");
    expect(html).toContain("Nuevo pedido entrante");
    expect(html).toContain("0:38");
    expect(html).toContain("4,80");
    expect(html).toContain("Ganancia estimada");
    expect(html).toContain("Recogida (600 m)");
    expect(html).toContain("Go Tacos Canals");
    expect(html).toContain("Calle Major 42, 2ºB · Canals");
    expect(html).toContain("Total cliente: 33,00");
    expect(html).toContain("Aceptar pedido ahora");
    expect(html).toContain("Si no respondes en 40s, el sistema reasignará automáticamente");
    expect(html).toContain("Turno hoy: 7 pedidos");
    expect(html).toContain("34,20");
    expect(html).toContain("GPS Activo");
    expect(html).toContain("bg-[#0F1012]");
    expect(html).toContain("bg-[#181A1F]");
    expect(html).toContain("text-[#F5A623]");
  });

  it("prohibe rechazar: no existe boton de rechazo ni cierre", () => {
    const html = render();
    expect(html).not.toMatch(/rechazar/i);
    expect(html).not.toContain("Más tarde");
    expect(html).not.toContain("Cerrar alerta");
  });

  it("cuenta atras con formato m:ss y nunca negativa", () => {
    expect(offerCountdownLabel(40)).toBe("0:40");
    expect(offerCountdownLabel(38)).toBe("0:38");
    expect(offerCountdownLabel(5)).toBe("0:05");
    expect(offerCountdownLabel(0)).toBe("0:00");
    expect(offerCountdownLabel(-3)).toBe("0:00");
  });

  it("sin senal GPS no afirma GPS Activo", () => {
    const html = render({ gpsActive: false });
    expect(html).toContain("GPS sin señal");
    expect(html).not.toContain("GPS Activo");
  });

  it("aceptando deshabilita el boton principal", () => {
    const html = render({ accepting: true });
    expect(html).toContain("Aceptando pedido");
    expect(html).toContain("disabled");
  });
});
