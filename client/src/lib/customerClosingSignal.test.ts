import { describe, expect, it } from "vitest";
import type { Restaurant } from "../../../server/catalog";
import { publishedClosingSoon } from "./publishedOpeningHours";

const profile = { timeZone: "Europe/Madrid", regularHours: {
  sábado: [{ open: "18:00", close: "02:00", endsNextDay: true }],
  domingo: [{ open: "11:30", close: "16:30" }, { open: "19:30", close: "00:00", endsNextDay: true }],
  lunes: [{ open: "11:30", close: "16:30" }],
}, hourOverrides: [] };
const open = (partnerProfile: Restaurant["partnerProfile"] = profile): Restaurant => ({ id: "shop", name: "Comercio", partnerProfile, menu: [{ id: "1", name: "A", description: "", price: 1 }], canOrder: true, isOpen: true, withinHours: true });

describe("cierre próximo según horario fiable", () => {
  it("cuenta solo durante el intervalo publicado y desaparece al cerrar", () => {
    expect(publishedClosingSoon(open(), new Date("2026-11-22T14:45:00Z"))).toBe("Cierra según horario en 45 min");
    expect(publishedClosingSoon(open(), new Date("2026-11-22T15:30:00Z"))).toBeNull();
    expect(publishedClosingSoon(open(), new Date("2026-11-22T13:00:00Z"))).toBeNull();
  });
  it("respeta horario nocturno del día anterior y el fin a medianoche", () => {
    expect(publishedClosingSoon(open(), new Date("2026-11-22T00:30:00Z"))).toBe("Cierra según horario en 30 min");
    expect(publishedClosingSoon(open(), new Date("2026-11-22T22:45:00Z"))).toBe("Cierra según horario en 15 min");
  });
  it("respeta excepciones cerradas, intervalos sustituidos y un override del día siguiente", () => {
    const closed = { ...profile, hourOverrides: [{ date: "2026-11-22", closed: true, intervals: [] }] };
    expect(publishedClosingSoon(open(closed), new Date("2026-11-22T14:45:00Z"))).toBeNull();
    expect(publishedClosingSoon(open(closed), new Date("2026-11-22T00:30:00Z"))).toBeNull();
    const shortened = { ...profile, hourOverrides: [{ date: "2026-11-22", closed: false, intervals: [{ open: "12:00", close: "16:00" }] }] };
    expect(publishedClosingSoon(open(shortened), new Date("2026-11-22T14:45:00Z"))).toBe("Cierra según horario en 15 min");
    const mondayClosed = { ...profile, hourOverrides: [{ date: "2026-11-23", closed: true, intervals: [] }] };
    expect(publishedClosingSoon(open(mondayClosed), new Date("2026-11-22T22:45:00Z"))).toBeNull();
  });
  it("no infiere horarios, estado abierto, zonas o datos ambiguos", () => {
    const time = new Date("2026-11-22T14:45:00Z");
    expect(publishedClosingSoon({ ...open(), isOpen: undefined }, time)).toBeNull();
    expect(publishedClosingSoon({ ...open(), canOrder: false }, time)).toBeNull();
    expect(publishedClosingSoon({ ...open(), isActive: false }, time)).toBeNull();
    expect(publishedClosingSoon(open({ ...profile, timeZone: "UTC" }), time)).toBeNull();
    expect(publishedClosingSoon(open({ ...profile, regularHours: {} }), time)).toBeNull();
    const invalid = { ...profile, regularHours: { ...profile.regularHours, domingo: [{ open: "19:00", close: "02:00" }] } };
    expect(publishedClosingSoon(open(invalid), time)).toBeNull();
    const overlap = { ...profile, regularHours: { ...profile.regularHours, domingo: [{ open: "12:00", close: "16:00" }, { open: "16:00", close: "18:00" }] } };
    expect(publishedClosingSoon(open(overlap), time)).toBeNull();
    const broken = { ...profile, hourOverrides: [{ date: "2026-13-99", closed: false, intervals: [] }] };
    expect(publishedClosingSoon(open(broken), time)).toBeNull();
    const missingClock = { ...profile, regularHours: { ...profile.regularHours, domingo: [{ open: "12:00" }] } } as unknown as Restaurant["partnerProfile"];
    expect(publishedClosingSoon(open(missingClock), time)).toBeNull();
  });
  it("no inventa instantes ambiguos durante el cambio horario", () => {
    const dst = { timeZone: "Europe/Madrid", regularHours: { sábado: [], domingo: [{ open: "01:00", close: "02:30" }], lunes: [] }, hourOverrides: [] };
    expect(publishedClosingSoon(open(dst), new Date("2026-10-25T00:15:00Z"))).toBeNull();
  });
});
