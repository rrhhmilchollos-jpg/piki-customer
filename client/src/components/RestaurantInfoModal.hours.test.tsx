import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { mapPublicCatalogueRestaurant } from "../../../server/publicCatalogAdapter";
import { RestaurantInfoModal } from "./RestaurantInfoModal";

function renderHours(overrides: unknown) {
  const restaurant = mapPublicCatalogueRestaurant({
    id: "shop", name: "Comercio", menu: [{ id: "dish", name: "Plato", price: 1 }],
    partnerProfile: { deliveryHours: { timeZone: "Europe/Madrid", regular: { domingo: [{ open: "12:00", close: "16:00" }] }, overrides } },
  });
  return renderToStaticMarkup(<RestaurantInfoModal restaurant={restaurant!} onClose={() => {}} />);
}

describe("horarios del detalle de restaurante", () => {
  it("no muestra la semana ni las excepciones parciales como si fueran fiables", () => {
    const html = renderHours([{ date: "2026-11-22", closed: true, intervals: [] }, null]);
    expect(html).toContain("Horario no disponible");
    expect(html).not.toContain("12:00–16:00");
    expect(html).not.toContain("Excepciones publicadas");
  });
  it("conserva los horarios y excepciones íntegros", () => {
    const html = renderHours([{ date: "2026-11-22", closed: true, intervals: [] }]);
    expect(html).toContain("12:00–16:00");
    expect(html).toContain("Excepciones publicadas");
    expect(html).toContain("2026-11-22");
  });
});
