import { describe, expect, it } from "vitest";
import type { Restaurant } from "../../../server/catalog";
import { nextOpeningSlots, publishedHoursLabel } from "./publishedOpeningHours";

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
});
