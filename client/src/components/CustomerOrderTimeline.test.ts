import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CustomerOrderTimeline } from "./CustomerOrderTimeline";

const render = (status: string, paymentState = "paid", paymentMethod = "stripe") => renderToStaticMarkup(createElement(CustomerOrderTimeline, { order: { status, paymentState, paymentMethod } }));

describe("CustomerOrderTimeline", () => {
  it("shows the exact requested order of stages", () => {
    const html = render("placed");
    const labels = ["Abonado", "Partner", "Listo", "Rider", "En camino", "Recibido"];
    let previous = -1;
    for (const label of labels) {
      const index = html.indexOf(label);
      expect(index).toBeGreaterThan(previous);
      previous = index;
    }
  });

  it.each([
    ["placed", 0], ["accepted", 1], ["ready", 2], ["assigned", 3], ["picked_up", 4], ["delivering", 4], ["delivered", 5],
  ])("marks progress for status %s", (status, expectedDone) => {
    const html = render(status);
    expect((html.match(/aria-current="step"/g) || []).length).toBe(expectedDone + 1);
  });

  it("does not claim a pending card or cash order is paid", () => {
    expect(render("accepted", "pending")).toContain("Pago pendiente");
    expect(render("ready", "pending", "cash")).toContain("Efectivo pendiente");
  });
});
