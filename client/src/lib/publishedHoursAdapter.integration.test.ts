import { describe, expect, it } from "vitest";
import { mapPublicCataloguePayload } from "../../../server/publicCatalogAdapter";
import { nextDeliverySlots, nextOpeningSlots, publishedClosingSoon, publishedHoursLabel } from "./publishedOpeningHours";

const madrid = "Europe/Madrid";
const baseRegular = {
  sábado: [{ open: "18:00", close: "02:00", endsNextDay: true }],
  domingo: [] as Array<{ open: string; close: string; endsNextDay?: boolean }>,
  lunes: [{ open: "12:00", close: "16:00" }],
};
const overnight = new Date("2026-11-22T00:30:00Z"); // domingo 01:30 Madrid

function adapted(partnerProfile: unknown, availability: Record<string, unknown> = {}) {
  const result = mapPublicCataloguePayload({ restaurants: [{
    id: "horas-fixture", name: "Restaurante", isActive: true, onboardingStatus: "approved",
    availabilityStatus: "available", menu: [{ id: "dish", name: "Plato", price: 1 }],
    isOpen: true, withinHours: true, canOrder: true, partnerProfile, ...availability,
  }] });
  expect(result).toHaveLength(1);
  return result![0];
}

const deliveryProfile = (overrides: unknown, regular: unknown = baseRegular) => ({
  deliveryHours: { timeZone: madrid, regular, overrides },
});

describe("API → adaptador → horario publicado", () => {
  it("ofrece horas concretas de entrega cada 30 minutos con el horario publicado actual de Kazoku", () => {
    const liveLikeKazoku = adapted({
      openingHours: {
        lunes: { morning: { open: "11:30", close: "16:30", closed: false }, evening: { open: "19:00", close: "00:00", closed: false }, closed: false },
        martes: { morning: { open: "11:30", close: "16:30", closed: false }, evening: { open: "19:30", close: "00:00", closed: false }, closed: false },
      },
      timeZone: madrid,
      regularHours: {
        lunes: [{ open: "11:30", close: "16:30" }, { open: "19:00", close: "00:00", endsNextDay: true }],
        martes: [{ open: "11:30", close: "16:30" }, { open: "19:30", close: "00:00", endsNextDay: true }],
      },
      hourOverrides: [],
    }, { canOrder: false, isOpen: false, withinHours: false });
    const now = new Date("2026-11-23T23:45:00.000Z"); // martes 00:45 Europe/Madrid
    const slots = nextDeliverySlots(liveLikeKazoku, now, 4);
    expect(slots.map((slot) => slot.value)).toEqual([
      "2026-11-24T10:30:00.000Z",
      "2026-11-24T11:00:00.000Z",
      "2026-11-24T11:30:00.000Z",
      "2026-11-24T12:00:00.000Z",
    ]);
    expect(slots.every((slot) => slot.label.includes("mar"))).toBe(true);
  });

  it("no ofrece horas pasadas, con menos de 30 minutos de margen ni en excepciones cerradas", () => {
    const restaurant = adapted(deliveryProfile([{ date: "2026-11-22", closed: true, intervals: [] }]));
    const now = new Date("2026-11-22T10:05:00.000Z");
    const slots = nextDeliverySlots(restaurant, now, 1);
    expect(slots[0]?.value).toBe("2026-11-23T11:00:00.000Z");
    expect(Date.parse(slots[0].value) - now.getTime()).toBeGreaterThanOrEqual(30 * 60_000);
  });

  it("no dice cerrado hoy durante el turno de ayer y conserva la cuenta atrás", () => {
    const restaurant = adapted(deliveryProfile([]));
    expect(publishedHoursLabel(restaurant, overnight)).toBe("Sin aperturas publicadas hoy");
    expect(publishedClosingSoon(restaurant, overnight)).toBe("Cierra según horario en 30 min");
    expect(publishedClosingSoon(restaurant, new Date("2026-11-22T01:00:00Z"))).toBeNull();
    expect(publishedHoursLabel(restaurant, new Date("2026-11-22T01:00:00Z"))).toBe("Sin aperturas publicadas hoy");
  });

  it("aplica overrides del día anterior y del día actual sin invalidar señales de API", () => {
    const previousOverride = adapted(deliveryProfile([{ date: "2026-11-21", closed: false, intervals: [{ open: "18:00", close: "01:45", endsNextDay: true }] }]));
    expect(publishedClosingSoon(previousOverride, overnight)).toBe("Cierra según horario en 15 min");
    const closure = adapted(deliveryProfile([{ date: "2026-11-22", closed: true, intervals: [] }]));
    expect(publishedClosingSoon(closure, overnight)).toBeNull();
    expect(publishedHoursLabel(closure, overnight)).toBe("Sin aperturas publicadas hoy");
    expect(nextOpeningSlots(closure, overnight, 1)[0].value).toBe("2026-11-23T11:00:00.000Z");
    const vetoed = adapted(deliveryProfile([]), { canOrder: false });
    expect(vetoed.canOrder).toBe(false);
    expect(publishedClosingSoon(vetoed, overnight)).toBeNull();
  });

  it("acepta un override de varios días y no ofrece una noche terminada bajo otro override", () => {
    const restaurant = adapted(deliveryProfile([{ date: "2026-11-22", endDate: "2026-11-23", closed: true, intervals: [] }]));
    expect(nextOpeningSlots(restaurant, new Date("2026-11-21T08:00:00Z"), 10).every(slot => !slot.value.startsWith("2026-11-21T17:00"))).toBe(true);
    expect(publishedClosingSoon(restaurant, overnight)).toBeNull();
    expect(nextOpeningSlots(restaurant, overnight, 10).every(slot => !slot.value.startsWith("2026-11-23"))).toBe(true);
  });

  it.each([
    ["entrada null", [null]],
    ["colección no-array", { date: "2026-11-22", closed: true, intervals: [] }],
    ["sin fecha", [{ closed: true, intervals: [] }]],
    ["fecha imposible", [{ date: "2026-02-30", closed: true, intervals: [] }]],
    ["endDate no válido", [{ date: "2026-11-22", endDate: 123, closed: true, intervals: [] }]],
    ["rango invertido", [{ date: "2026-11-22", endDate: "2026-11-21", closed: true, intervals: [] }]],
    ["closed ilegible", [{ date: "2026-11-22", closed: "true", intervals: [] }]],
    ["intervalos ausentes", [{ date: "2026-11-22", closed: true }]],
    ["intervalo incompleto junto a uno válido", [{ date: "2026-11-22", closed: false, intervals: [{ open: "12:00", close: "16:00" }, { open: "18:00" }] }]],
    ["hora imposible", [{ date: "2026-11-22", closed: false, intervals: [{ open: "25:00", close: "26:00" }] }]],
    ["marca nocturna ilegible", [{ date: "2026-11-22", closed: false, intervals: [{ open: "18:00", close: "02:00", endsNextDay: "true" }] }]],
  ])("suprime señales y reservas con %s", (_name, overrides) => {
    const restaurant = adapted(deliveryProfile(overrides));
    expect(restaurant.partnerProfile?.hasInvalidOpeningHours).toBe(true);
    expect(restaurant.canOrder).toBe(true);
    expect(publishedHoursLabel(restaurant, overnight)).toBe("Horario no publicado");
    expect(publishedClosingSoon(restaurant, overnight)).toBeNull();
    expect(nextOpeningSlots(restaurant, overnight)).toEqual([]);
  });

  it("detecta tanto overrides de nivel superior como anidados y no elimina los válidos", () => {
    const valid = { date: "2026-11-23", closed: true, intervals: [] };
    const restaurant = adapted({ timeZone: madrid, regularHours: baseRegular, hourOverrides: [valid, { date: "2026-11-22" }] });
    expect(restaurant.partnerProfile?.hourOverrides).toEqual([valid]);
    expect(restaurant.partnerProfile?.hasInvalidOpeningHours).toBe(true);
    expect(publishedClosingSoon(restaurant, overnight)).toBeNull();
    expect(nextOpeningSlots(restaurant, overnight)).toEqual([]);
    const shadowed = adapted({ ...deliveryProfile([null]), hourOverrides: [] });
    expect(shadowed.partnerProfile?.hasInvalidOpeningHours).toBe(true);
    expect(nextOpeningSlots(shadowed, overnight)).toEqual([]);
  });

  it("conserva intervalos representables pero ambiguos sin convertirlos en señales", () => {
    const ambiguous = { open: "18:00", close: "02:00" };
    const restaurant = adapted(deliveryProfile([], { ...baseRegular, sábado: [ambiguous] }));
    expect(restaurant.partnerProfile?.regularHours?.sábado).toEqual([ambiguous]);
    expect(restaurant.partnerProfile?.hasInvalidOpeningHours).toBe(true);
    expect(publishedClosingSoon(restaurant, overnight)).toBeNull();
    expect(nextOpeningSlots(restaurant, overnight)).toEqual([]);
  });

  it("no convierte un día con intervalos regulares ilegibles en un falso cierre", () => {
    const restaurant = adapted(deliveryProfile([], { ...baseRegular, domingo: [{ open: "12:00" }] }));
    expect(restaurant.partnerProfile?.hasInvalidOpeningHours).toBe(true);
    expect(publishedHoursLabel(restaurant, overnight)).toBe("Horario no publicado");
    expect(publishedClosingSoon(restaurant, overnight)).toBeNull();
    expect(nextOpeningSlots(restaurant, overnight)).toEqual([]);
    const malformedContainer = adapted({ timeZone: madrid, regularHours: "ilegible", hourOverrides: [] });
    expect(malformedContainer.partnerProfile?.hasInvalidOpeningHours).toBe(true);
    expect(nextOpeningSlots(malformedContainer, overnight)).toEqual([]);
  });

  it("omite un día con overrides solapados en vez de elegir uno arbitrariamente", () => {
    const restaurant = adapted(deliveryProfile([
      { date: "2026-11-23", closed: false, intervals: [{ open: "12:00", close: "16:00" }] },
      { date: "2026-11-23", closed: true, intervals: [] },
    ]));
    expect(nextOpeningSlots(restaurant, overnight, 10).every(slot => !slot.value.startsWith("2026-11-23"))).toBe(true);
  });
});

describe("API → adaptador → franjas en cambios horarios", () => {
  it("rechaza la hora inexistente de primavera, pero conserva las horas vecinas válidas", () => {
    const regular = { domingo: [
      { open: "01:30", close: "01:50" },
      { open: "02:30", close: "03:15" },
      { open: "03:30", close: "04:30" },
    ] };
    const restaurant = adapted(deliveryProfile([], regular));
    const slots = nextOpeningSlots(restaurant, new Date("2026-03-28T22:00:00Z"), 3);
    expect(slots.slice(0, 2).map(slot => slot.value)).toEqual(["2026-03-29T00:30:00.000Z", "2026-03-29T01:30:00.000Z"]);
    expect(slots.slice(0, 2).map(slot => slot.label)).toEqual([expect.stringContaining("01:30–01:50"), expect.stringContaining("03:30–04:30")]);
    expect(slots[2].value).toBe("2026-04-04T23:30:00.000Z");
  });

  it("rechaza la hora repetida de otoño sin elegir una de las dos ocurrencias", () => {
    const regular = { domingo: [
      { open: "01:30", close: "01:50" },
      { open: "02:30", close: "03:15" },
      { open: "03:30", close: "04:30" },
    ] };
    const restaurant = adapted(deliveryProfile([], regular));
    const slots = nextOpeningSlots(restaurant, new Date("2026-10-24T21:00:00Z"), 3);
    expect(slots.slice(0, 2).map(slot => slot.value)).toEqual(["2026-10-24T23:30:00.000Z", "2026-10-25T02:30:00.000Z"]);
    expect(slots[2].value).toBe("2026-11-01T00:30:00.000Z");
    const betweenOccurrences = nextOpeningSlots(restaurant, new Date("2026-10-25T00:45:00Z"), 1);
    expect(betweenOccurrences[0].value).toBe("2026-10-25T02:30:00.000Z");
  });

  it("rechaza también una hora repetida por un cambio de media hora en otra zona", () => {
    const restaurant = adapted({ deliveryHours: { timeZone: "Australia/Lord_Howe", regular: { domingo: [{ open: "01:45", close: "02:30" }, { open: "03:00", close: "04:00" }] }, overrides: [] } });
    expect(nextOpeningSlots(restaurant, new Date("2026-04-04T11:00:00Z"), 1)[0].value).toBe("2026-04-04T16:30:00.000Z");
  });

  it.each([
    ["2026-03-29T00:15:00Z", "2026-03-29"],
    ["2026-10-25T00:15:00Z", "2026-10-25"],
    ["2026-10-25T01:15:00Z", "2026-10-25"],
  ])("rechaza también un cierre inexistente o ambiguo (%s)", (now, date) => {
    const regular = { sábado: [], domingo: [{ open: "01:00", close: "02:30" }], lunes: [] };
    const restaurant = adapted(deliveryProfile([], regular));
    expect(publishedClosingSoon(restaurant, new Date(now))).toBeNull();
    const before = new Date(Date.parse(`${date}T00:00:00Z`) - 4 * 60 * 60_000);
    const invalidOpening = date === "2026-03-29" ? "2026-03-29T00:00:00.000Z" : "2026-10-24T23:00:00.000Z";
    expect(nextOpeningSlots(restaurant, before, 10).map(slot => slot.value)).not.toContain(invalidOpening);
  });
});
