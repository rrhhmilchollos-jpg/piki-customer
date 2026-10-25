import { describe, expect, it } from "vitest";
import { isOrderTransitionAllowed, type OrderState } from "./orderStatePolicy";

describe("transiciones de pedidos", () => {
  it("permite progresión secuencial de Partner y operaciones", () => {
    expect(isOrderTransitionAllowed("partner", "placed", "accepted")).toBe(true);
    expect(isOrderTransitionAllowed("partner", "accepted", "ready")).toBe(true);
    expect(isOrderTransitionAllowed("admin", "placed", "accepted")).toBe(true);
    expect(isOrderTransitionAllowed("fleet_manager", "accepted", "ready")).toBe(true);
  });

  it("rechaza saltos, transiciones inversas y entrega genérica de Rider", () => {
    expect(isOrderTransitionAllowed("partner", "placed", "ready")).toBe(false);
    expect(isOrderTransitionAllowed("admin", "cancelled", "delivering")).toBe(false);
    expect(isOrderTransitionAllowed("admin", "delivered", "ready")).toBe(false);
    expect(isOrderTransitionAllowed("rider", "delivering", "delivered")).toBe(false);
    expect(isOrderTransitionAllowed("rider", "picked_up", "delivering")).toBe(true);
  });

  it("no permite alterar estados terminales ni confirmar PIN dos veces", () => {
    const terminal: OrderState[] = ["delivered", "cancelled"];
    for (const from of terminal) {
      for (const to of ["placed", "accepted", "ready", "assigned", "picked_up", "delivering", "delivered", "cancelled"] as const) {
        expect(isOrderTransitionAllowed("admin", from, to)).toBe(false);
      }
    }
  });
});
