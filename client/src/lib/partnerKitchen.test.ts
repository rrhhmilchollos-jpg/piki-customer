import { afterEach, describe, expect, it, vi } from "vitest";
import { createPartnerAlertController, formatPartnerInstant, kitchenReleased, partnerCanAlert, partnerCanPrint, partnerInstant } from "./partnerKitchen";
import { fixtureOrder } from "./partnerTestFixtures";

afterEach(() => vi.useRealTimers());

describe("Partner kitchen timing, durable release and alert effects", () => {
  it.each([null, "", "2026-12-23T20:00:00", "2026-02-30T20:00:00Z", "2026-12-23", "not-a-date", "2026-13-23T20:00:00Z"])("does not normalize ambiguous/invalid instants: %s", value => {
    expect(partnerInstant(value)).toBeNull();
  });
  it("accepts explicit UTC/offset timestamps representing the same instant", () => {
    expect(partnerInstant("2026-12-23T20:00:00+01:00")?.getTime()).toBe(partnerInstant("2026-12-23T19:00:00Z")?.getTime());
    expect(partnerInstant("2024-02-29T20:00:00Z")).not.toBeNull();
  });
  it("renders Madrid daylight-saving changes from the API zone, never the machine zone", () => {
    const before = formatPartnerInstant("2026-03-29T00:30:00Z", "Europe/Madrid");
    const after = formatPartnerInstant("2026-03-29T01:30:00Z", "Europe/Madrid");
    expect(before).toContain("1:30"); expect(after).toContain("3:30");
    expect(after).toContain("Europe/Madrid");
    expect(formatPartnerInstant("2026-12-23T19:30:00Z", "Europe/Madrid")).toContain("20:30");
    expect(formatPartnerInstant("2026-12-23T19:30:00Z", null)).toContain("19:30:00.000Z · zona no publicada");
    expect(formatPartnerInstant("2026-12-23T19:30:00Z", "Not/AZone")).toContain("zona no válida");
  });
  it("does not release, ring, accept or print just because the device clock passes releaseAt", () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-23T19:00:00Z"));
    const order = fixtureOrder({ scheduledFor: "2026-12-23T20:00:00Z", kitchenReleaseAt: "2026-12-23T19:40:00Z", kitchenReleasedAt: null });
    expect(kitchenReleased(order)).toBe(false); expect(partnerCanAlert(order)).toBe(false);
    vi.setSystemTime(new Date("2030-01-01T00:00:00Z"));
    expect(kitchenReleased(order)).toBe(false); expect(partnerCanPrint({ ...order, status: "accepted" })).toBe(false);
  });
  it.each(["scheduled", "reserved", "queued_for_open"])("blocks legacy reservation status/type: %s", held => {
    expect(partnerCanAlert(fixtureOrder({ status: held }))).toBe(false);
    expect(partnerCanAlert(fixtureOrder({ type: held }))).toBe(false);
    expect(partnerCanPrint(fixtureOrder({ status: "accepted", orderType: held }))).toBe(false);
  });
  it("starts exactly once after a durable API release and stops after accepted ACK", () => {
    const start = vi.fn(), stop = vi.fn(), alerts = createPartnerAlertController({ start, stop });
    const held = fixtureOrder({ scheduledFor: "2026-12-23T20:00:00Z", kitchenReleaseAt: "2026-12-23T19:40:00Z", kitchenReleasedAt: null });
    alerts.sync([held], true); expect(start).not.toHaveBeenCalled();
    const released = { ...held, kitchenReleasedAt: "2026-12-23T19:40:01Z" };
    alerts.sync([released], true); alerts.sync([{ ...released }], true);
    expect(start).toHaveBeenCalledExactlyOnceWith(released);
    expect(partnerCanPrint(released)).toBe(false);
    const accepted = { ...released, status: "accepted" };
    expect(partnerCanPrint(accepted)).toBe(true);
    alerts.sync([accepted], true); expect(stop).toHaveBeenCalledExactlyOnceWith(released);
  });
  it("handles multiple pending orders, silence, sound opt-in, [] ACK and per-location isolation", () => {
    const start = vi.fn(), stop = vi.fn(), alerts = createPartnerAlertController({ start, stop });
    const first = fixtureOrder(), second = fixtureOrder({ _id: "999999999999999999999999", publicCode: "SECOND-SYNTHETIC" });
    alerts.sync([first, second], false); expect(start).not.toHaveBeenCalled();
    alerts.sync([first, second], true); alerts.silence(first._id);
    alerts.sync([first, second], true); expect(start.mock.calls.map(call => call[0]._id)).toEqual([first._id, second._id]);
    alerts.sync([], true); expect(stop).toHaveBeenCalledTimes(2);
    const otherLocation = createPartnerAlertController({ start, stop });
    otherLocation.sync([first], true); expect(start).toHaveBeenCalledTimes(3);
    otherLocation.stop(); expect(stop).toHaveBeenCalledTimes(3);
  });
  it("stops effects immediately when stale data, permission denial or offline disables alerts", () => {
    const start = vi.fn(), stop = vi.fn(), alerts = createPartnerAlertController({ start, stop });
    alerts.sync([fixtureOrder()], true);
    alerts.sync([fixtureOrder()], false);
    expect(stop).toHaveBeenCalledTimes(1);
    alerts.sync([fixtureOrder()], false); expect(start).toHaveBeenCalledTimes(1);
  });
  it("never rings or prints malformed scheduled timestamps even with a release-like value", () => {
    const invalid = fixtureOrder({ scheduledFor: "2026-12-23T20:00:00", kitchenReleasedAt: "2026-12-23T19:40:00Z" });
    expect(partnerCanAlert(invalid)).toBe(false);
    expect(partnerCanPrint({ ...invalid, status: "accepted" })).toBe(false);
    expect(partnerCanAlert(fixtureOrder({ scheduledFor: "2026-12-23T20:00:00Z", kitchenReleasedAt: "invalid" }))).toBe(false);
  });
});
