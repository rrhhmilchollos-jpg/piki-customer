import { describe, expect, it } from "vitest";
import { buildOrderQuote, restaurants } from "./catalog";

describe("buildOrderQuote", () => {
  it("calcula complementos y bebida solo con precios validados en servidor", () => {
    const { quote } = buildOrderQuote("brasa-callejera", [
      {
        id: "brasa-1",
        quantity: 2,
        selections: [
          { groupId: "side", optionIds: ["fries"] },
          { groupId: "drink", optionIds: ["coca-cola"] },
        ],
      },
    ]);

    expect(quote.displayLines).toEqual([
      expect.objectContaining({
        itemId: "brasa-1",
        name: "La Clásica · Patatas fritas con salsa · Coca-Cola",
        quantity: 2,
        unitCents: 2042,
      }),
    ]);
    expect(quote.subtotalCents).toBe(4084);
    expect(quote.deliveryCents).toBe(0);
    expect(quote.serviceCents).toBe(0);
    expect(quote.totalCents).toBe(4084);
  });

  it("aplica envío gratis (> 8 €) y tarifa estándar (<= 8 €) independientemente del partner", () => {
    const catalogue = [{
      id: "golden",
      name: "Partner Golden",
      fee: 3.99,
      freeDeliveryEligible: true,
      freeDeliveryOrdersRemaining: 30,
      menu: [
        { id: "menu-golden", name: "Plato Golden", description: "", price: 10 },
        { id: "menu-small", name: "Plato pequeño", description: "", price: 5 },
      ],
    }];

    const { quote } = buildOrderQuote("golden", [{ id: "menu-golden", quantity: 1 }], catalogue);
    expect(quote.deliveryCents).toBe(0);
    expect(quote.serviceCents).toBe(0);
    expect(quote.totalCents).toBe(1180);

    const { quote: smallQuote } = buildOrderQuote("golden", [{ id: "menu-small", quantity: 1 }], catalogue);
    expect(smallQuote.deliveryCents).toBe(399);
    expect(smallQuote.totalCents).toBe(989);
  });

  it("rechaza precios y opciones que no pertenecen al producto", () => {
    expect(() =>
      buildOrderQuote("brasa-callejera", [
        {
          id: "brasa-1",
          quantity: 1,
          selections: [{ groupId: "drink", optionIds: ["inventada"] }],
        },
      ])
    ).toThrow("Opción no válida");

    expect(() =>
      buildOrderQuote("brasa-callejera", [
        {
          id: "brasa-1",
          quantity: 1,
          selections: [{ groupId: "side", optionIds: ["fries", "bravas"] }],
        },
      ])
    ).toThrow("Puedes elegir hasta 1 opción");
  });

  it("incluye verticales retail y B2B sin requerir datos privados del cliente", () => {
    expect(restaurants.map((restaurant) => restaurant.category)).toEqual(expect.arrayContaining([
      "Supermercados",
      "Farmacias",
      "Ferretería y hogar",
      "Mascotas",
      "Deporte",
      "B2B y logística",
    ]));
    const { quote } = buildOrderQuote("piki-market-xativa", [{ id: "market-1", quantity: 1 }]);
    expect(quote.deliveryCents).toBe(0);
    expect(quote.totalCents).toBe(939);
  });
});
