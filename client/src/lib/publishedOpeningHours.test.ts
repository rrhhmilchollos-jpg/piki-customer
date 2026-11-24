import { describe, expect, it, vi } from "vitest";
import type { Restaurant } from "../../../server/catalog";
import { nextOpeningSlots, publishedClosingSoon, publishedHoursLabel, publishedWeeklyHoursLabel, type PublishedOpeningInterval } from "./publishedOpeningHours";

const sundayEarly = new Date("2026-11-22T03:30:00.000Z"); // 04:30 en Europe/Madrid
const schedule = {
  timeZone: "Europe/Madrid",
  regularHours: {
    domingo: [{ open: "11:30", close: "16:30" }, { open: "19:30", close: "00:00", endsNextDay: true }],
    lunes: [{ open: "11:30", close: "16:30" }, { open: "19:30", close: "00:00", endsNextDay: true }],
  },
  hourOverrides: [],
};
const restaurant = (partnerProfile: Restaurant["partnerProfile"]): Restaurant => ({
  id: "kazoku-xativa-mwbj9yzr",
  name: "Kazoku Xàtiva",
  partnerProfile,
} as Restaurant);

describe("published opening hours", () => {
  it("formats today's published intervals in the Partner timezone", () => {
    expect(publishedHoursLabel(restaurant(schedule), sundayEarly)).toBe("Horario hoy · 11:30–16:30 · 19:30–00:00");
  });

  it("converts future opening slots from Europe/Madrid wall time to UTC", () => {
    expect(nextOpeningSlots(restaurant(schedule), sundayEarly, 4).map((slot) => slot.value)).toEqual([
      "2026-11-22T10:30:00.000Z",
      "2026-11-22T18:30:00.000Z",
      "2026-11-23T10:30:00.000Z",
      "2026-11-23T18:30:00.000Z",
    ]);
  });

  it("respects a published one-day closure exception and uses the next published day", () => {
    const holiday = restaurant({
      ...schedule,
      hourOverrides: [{ date: "2026-11-22", closed: true, intervals: [] }],
    });
    expect(nextOpeningSlots(holiday, sundayEarly, 2).map((slot) => slot.value)).toEqual([
      "2026-11-23T10:30:00.000Z",
      "2026-11-23T18:30:00.000Z",
    ]);
  });

  it("does not invent hours when the schedule or its timezone is missing", () => {
    expect(publishedHoursLabel(restaurant(undefined), sundayEarly)).toBe("Horario no publicado");
    expect(nextOpeningSlots(restaurant(undefined), sundayEarly)).toEqual([]);
    expect(publishedHoursLabel(restaurant({ regularHours: schedule.regularHours }), sundayEarly)).toBe("Horario no publicado");
    expect(nextOpeningSlots(restaurant({ regularHours: schedule.regularHours }), sundayEarly)).toEqual([]);
  });

  it("shows the real recurring week independently of whether the restaurant is open now", () => {
    const weekly = restaurant({
      timeZone: "Europe/Madrid",
      regularHours: {
        lunes: [{ open: "11:30", close: "16:30" }, { open: "19:30", close: "00:30", endsNextDay: true }],
        martes: [],
        miércoles: [{ open: "12:00", close: "16:00" }],
      },
      hourOverrides: [],
    });
    expect(publishedWeeklyHoursLabel(weekly)).toBe("Semana · Lun 11:30–16:30 · 19:30–00:30 | Mar Cerrado | Mié 12:00–16:00");
  });

  it("does not invent a weekly schedule when timezone or recurring hours are absent", () => {
    expect(publishedWeeklyHoursLabel(restaurant({ regularHours: schedule.regularHours }))).toBeNull();
    expect(publishedWeeklyHoursLabel(restaurant(undefined))).toBeNull();
  });
});

const overrideRestaurant = (timeZone: string, date: string, intervals: PublishedOpeningInterval[]) => restaurant({
  timeZone,
  hourOverrides: [{ date, closed: false, intervals }],
});

describe("conversiones seguras durante cambios de zona", () => {
  it.each([
    ["primavera", "2026-03-29", "2026-03-28T21:00:00Z", "2026-03-29T00:00:00.000Z", "2026-03-29T01:15:00.000Z"],
    ["otoño", "2026-10-25", "2026-10-24T21:00:00Z", "2026-10-24T23:00:00.000Z", "2026-10-25T02:15:00.000Z"],
  ])("omite tanto la apertura como el cierre inexistente o ambiguo en Madrid (%s)", (_season, date, now, first, last) => {
    const r = overrideRestaurant("Europe/Madrid", date, [
      { open: "01:00", close: "01:30" },
      { open: "01:45", close: "02:15" },
      { open: "02:15", close: "03:15" },
      { open: "03:15", close: "04:00" },
    ]);
    expect(nextOpeningSlots(r, new Date(now)).map(slot => slot.value)).toEqual([first, last]);
  });

  it.each([
    ["salto de media hora", "2026-10-04", "2026-10-03T11:00:00Z", "02:15", "2026-10-03T14:30:00.000Z", "2026-10-03T16:00:00.000Z"],
    ["repetición de media hora", "2026-04-05", "2026-04-04T11:00:00Z", "01:45", "2026-04-04T14:00:00.000Z", "2026-04-04T16:30:00.000Z"],
  ])("evita instantes no únicos en Lord Howe: %s", (_change, date, now, problematic, first, last) => {
    const r = overrideRestaurant("Australia/Lord_Howe", date, [
      { open: "01:00", close: "01:20" },
      { open: "01:00", close: problematic },
      { open: problematic, close: "03:00" },
      { open: "03:00", close: "04:00" },
    ]);
    expect(nextOpeningSlots(r, new Date(now)).map(slot => slot.value)).toEqual([first, last]);
  });

  it("no ofrece el día omitido al cruzar la línea de fecha en Apia", () => {
    const r = restaurant({ timeZone: "Pacific/Apia", hourOverrides: [
      { date: "2011-12-30", closed: false, intervals: [{ open: "09:00", close: "10:00" }] },
      { date: "2011-12-31", closed: false, intervals: [{ open: "09:00", close: "10:00" }] },
    ] });
    expect(nextOpeningSlots(r, new Date("2011-12-29T00:00:00Z")).map(slot => slot.value)).toEqual(["2011-12-30T19:00:00.000Z"]);
  });

  it("no elige arbitrariamente una de las dos horas repetidas tras un retroceso de 23 horas", () => {
    const r = restaurant({ timeZone: "Pacific/Kwajalein", hourOverrides: [
      { date: "1969-09-30", closed: false, intervals: [{ open: "12:00", close: "13:00" }] },
      { date: "1969-10-01", closed: false, intervals: [{ open: "09:00", close: "10:00" }] },
    ] });
    expect(nextOpeningSlots(r, new Date("1969-09-28T00:00:00Z")).map(slot => slot.value)).toEqual(["1969-10-01T21:00:00.000Z"]);
  });

  it("mantiene los segundos de los offsets históricos", () => {
    const r = overrideRestaurant("Europe/Paris", "1890-01-01", [{ open: "12:00", close: "13:00" }]);
    expect(nextOpeningSlots(r, new Date("1890-01-01T00:00:00Z")).map(slot => slot.value)).toEqual(["1890-01-01T11:50:39.000Z"]);
  });

  it.each(["2026-03-29T00:15:00Z", "2026-10-25T00:15:00Z", "2026-10-25T01:15:00Z"])("no anuncia un cierre inexistente o repetido (%s)", (now) => {
    const r = restaurant({ timeZone: "Europe/Madrid", regularHours: {
      sábado: [], domingo: [{ open: "01:00", close: "02:30" }], lunes: [],
    }, hourOverrides: [] });
    const orderable = { ...r, canOrder: true, isOpen: true, withinHours: true, menu: [{ id: "1", name: "A", description: "", price: 1 }] };
    expect(publishedClosingSoon(orderable, new Date(now))).toBeNull();
  });

  it.each([
    ["2026-03-28", "2026-03-28T18:00:00Z", "2026-03-28T22:00:00.000Z"],
    ["2026-10-24", "2026-10-24T18:00:00Z", "2026-10-24T21:00:00.000Z"],
  ])("valida el cierre del día siguiente incluso al cruzar un cambio horario (%s)", (date, now, value) => {
    const r = overrideRestaurant("Europe/Madrid", date, [
      { open: "23:00", close: "02:30", endsNextDay: true },
      { open: "23:00", close: "03:30", endsNextDay: true },
    ]);
    expect(nextOpeningSlots(r, new Date(now)).map(slot => slot.value)).toEqual([value]);
  });

  it("respeta los overrides de varios días y no ofrece un turno nocturno terminado bajo otro override", () => {
    const r = restaurant({ timeZone: "Europe/Madrid", regularHours: {
      sábado: [{ open: "18:00", close: "02:00", endsNextDay: true }],
      domingo: [{ open: "12:00", close: "16:00" }],
      lunes: [{ open: "12:00", close: "16:00" }],
      martes: [{ open: "12:00", close: "16:00" }],
    }, hourOverrides: [{ date: "2026-11-22", endDate: "2026-11-23", closed: true, intervals: [] }] });
    expect(nextOpeningSlots(r, new Date("2026-11-21T08:00:00Z"), 1).map(slot => slot.value)).toEqual(["2026-11-24T11:00:00.000Z"]);
  });

  it("omite el día con dos excepciones solapadas", () => {
    const r = restaurant({ timeZone: "Europe/Madrid", hourOverrides: [
      { date: "2026-11-22", closed: false, intervals: [{ open: "12:00", close: "16:00" }] },
      { date: "2026-11-22", closed: true, intervals: [] },
      { date: "2026-11-23", closed: false, intervals: [{ open: "12:00", close: "16:00" }] },
    ] });
    expect(nextOpeningSlots(r, new Date("2026-11-22T00:00:00Z")).map(slot => slot.value)).toEqual(["2026-11-23T11:00:00.000Z"]);
  });
});

describe("coste acotado de los horarios en Home", () => {
  it("no barre 4.321 minutos por fecha y reutiliza la caché en consultas repetidas", () => {
    const r = overrideRestaurant("Europe/Helsinki", "2037-05-03", [{ open: "10:00", close: "11:00" }]);
    const spy = vi.spyOn(Intl.DateTimeFormat.prototype, "formatToParts");
    try {
      const now = new Date("2037-05-03T04:00:00Z");
      const first = nextOpeningSlots(r, now);
      expect(first.map(slot => slot.value)).toEqual(["2037-05-03T07:00:00.000Z"]);
      expect(spy.mock.calls.length).toBeLessThanOrEqual(80);
      const coldCalls = spy.mock.calls.length;
      expect(nextOpeningSlots(r, now)).toEqual(first);
      expect(spy.mock.calls.length - coldCalls).toBeLessThanOrEqual(5);
    } finally {
      spy.mockRestore();
    }
  });

  it("acota el cálculo frío de seis fechas y las tres consultas del detalle", () => {
    const regularHours = Object.fromEntries(["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"].map(day => [day, [{ open: "10:00", close: "22:00" }]]));
    const r = restaurant({ timeZone: "America/Los_Angeles", regularHours, hourOverrides: [] });
    const now = new Date("2041-08-05T12:00:00Z");
    const spy = vi.spyOn(Intl.DateTimeFormat.prototype, "formatToParts");
    try {
      const first = nextOpeningSlots(r, now, 6);
      expect(first).toHaveLength(6);
      expect(spy.mock.calls.length).toBeLessThanOrEqual(470);
      const coldCalls = spy.mock.calls.length;
      for (let i = 0; i < 2; i += 1) expect(nextOpeningSlots(r, now, 6)).toEqual(first);
      expect(spy.mock.calls.length - coldCalls).toBeLessThanOrEqual(30);
    } finally {
      spy.mockRestore();
    }
  });

  it("comparte los offsets entre tarjetas y evita barrer por cada una", () => {
    const regularHours = Object.fromEntries(["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"].map(day => [day, [{ open: "09:00", close: "23:00" }]]));
    const r = { ...restaurant({ timeZone: "Europe/Madrid", regularHours, hourOverrides: [] }), canOrder: true, isOpen: true, withinHours: true, menu: [{ id: "1", name: "A", description: "", price: 1 }] };
    const now = new Date("2038-05-04T20:15:00Z");
    const spy = vi.spyOn(Intl.DateTimeFormat.prototype, "formatToParts");
    try {
      expect(publishedClosingSoon(r, now)).toBe("Cierra según horario en 45 min");
      expect(spy.mock.calls.length).toBeLessThanOrEqual(230);
      const coldCalls = spy.mock.calls.length;
      for (let i = 0; i < 30; i += 1) expect(publishedClosingSoon(r, now)).toBe("Cierra según horario en 45 min");
      expect(spy.mock.calls.length - coldCalls).toBeLessThanOrEqual(30 * 8);
    } finally {
      spy.mockRestore();
    }
  });
});
