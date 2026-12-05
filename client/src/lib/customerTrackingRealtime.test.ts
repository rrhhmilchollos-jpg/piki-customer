import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CUSTOMER_GPS_STALE_MS, hasFreshCustomerGps, isCustomerOrderTrackingEvent, watchCustomerOrderTracking, type CustomerGpsSnapshot } from "./customerTrackingRealtime";
import { CUSTOMER_REALTIME_READY, type CustomerRealtimeEvent } from "./realtime";
import { latestRiderTracking } from "@shared/customerRiderIdentity";

const now = 1_800_000_000_000;
const location: CustomerGpsSnapshot = { riderId: "rider-fixture", assignmentState: "assigned", status: "on_the_way", available: true, latitude: 38.99, longitude: -0.52, updatedAt: now };
const flush = async () => { for (let n = 0; n < 20; n++) await Promise.resolve(); };
const gpsEvent = (publicCode = "order-fixture", extra: Record<string, unknown> = {}): CustomerRealtimeEvent => ({ type: "rider.location_updated", payload: { publicCode, orderId: "internal-fixture", ...extra } });
const dispatch = (event = gpsEvent()) => window.dispatchEvent(new CustomEvent("piki:realtime", { detail: event }));

beforeEach(() => {
  vi.useFakeTimers(); vi.setSystemTime(now);
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("document", Object.assign(new EventTarget(), { visibilityState: "visible" }));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("customer GPS freshness is capture time, never receipt time", () => {
  it.each([0, CUSTOMER_GPS_STALE_MS - 1])("accepts a real delivery observation aged %i ms", age => {
    expect(hasFreshCustomerGps({ ...location, updatedAt: now - age }, now)).toBe(true);
  });
  it.each([undefined, null, 0, NaN, Infinity, now + 1, now - CUSTOMER_GPS_STALE_MS, now - 200_000])("rejects missing/future/stale capture %s", updatedAt => {
    expect(hasFreshCustomerGps({ ...location, updatedAt }, now)).toBe(false);
  });
  it.each(["pending", "assigned", "preparing", "ready", "delivered", "cancelled", "completed"])("never shares location at %s", status => {
    expect(hasFreshCustomerGps({ ...location, status }, now)).toBe(false);
  });
  it.each([
    { riderId: null }, { assignmentState: "released" }, { available: false },
    { latitude: 91 }, { latitude: NaN }, { longitude: -181 }, { longitude: Infinity },
  ])("rejects unavailable or invalid snapshot %j", change => {
    expect(hasFreshCustomerGps({ ...location, ...change }, now)).toBe(false);
  });
  it("does not overwrite GPS capture with a later order update/ACK", () => {
    const gps = { ...location, updatedAt: now - 100_000 };
    const order = { riderId: location.riderId, assignmentState: "assigned", status: "on_the_way", updatedAt: now };
    const merged = latestRiderTracking<CustomerGpsSnapshot>(order, now, gps, now - 1);
    expect(merged?.updatedAt).toBe(gps.updatedAt);
    expect(hasFreshCustomerGps(merged, now)).toBe(false);
  });
  it("does not carry coordinates or timestamp omitted by an unavailable GPS snapshot", () => {
    const unavailable = { riderId: location.riderId, assignmentState: "assigned", status: "on_the_way", available: false };
    const merged = latestRiderTracking<CustomerGpsSnapshot>(location, now + 1, unavailable, now);
    expect(merged).not.toHaveProperty("latitude");
    expect(merged).not.toHaveProperty("updatedAt");
    expect(hasFreshCustomerGps(merged, now)).toBe(false);
  });
  it("never mixes two assigned riders or resurrects a delivered order", () => {
    const newRider = { riderId: "rider-next", assignmentState: "assigned", status: "on_the_way" };
    expect(latestRiderTracking(newRider, now + 1, location, now)).toEqual(newRider);
    const delivered = { ...location, status: "delivered" };
    expect(latestRiderTracking(delivered, now, location, now + 1)).toEqual(delivered);
    expect(hasFreshCustomerGps(delivered, now)).toBe(false);
  });
});

describe("own-order invalidation over the single existing SSE stream", () => {
  it("matches publicCode, never internal orderId or another customer's code", () => {
    expect(isCustomerOrderTrackingEvent(gpsEvent(), "order-fixture")).toBe(true);
    expect(isCustomerOrderTrackingEvent(gpsEvent("foreign", { orderId: "order-fixture" }), "order-fixture")).toBe(false);
    expect(isCustomerOrderTrackingEvent({ type: "catalog.updated", payload: { publicCode: "order-fixture" } }, "order-fixture")).toBe(false);
  });
  it("only refetches own snapshots; event coordinates/timestamp are never delivered to refetch", async () => {
    const refetch = vi.fn(async () => undefined); const onEnd = vi.fn();
    const stop = watchCustomerOrderTracking({ id: "order-fixture", refetch, onEnd });
    dispatch(gpsEvent("foreign")); await flush(); expect(refetch).not.toHaveBeenCalled();
    dispatch(gpsEvent("order-fixture", { latitude: 1, longitude: 2, recordedAt: new Date().toISOString() }));
    await flush(); expect(refetch).toHaveBeenCalledExactlyOnceWith(); expect(onEnd).not.toHaveBeenCalled();
    stop(); dispatch(); await flush(); expect(refetch).toHaveBeenCalledOnce();
  });
  it("revalidates on every ready/reconnect and visible focus/online, not hidden focus", async () => {
    const refetch = vi.fn(async () => undefined);
    const stop = watchCustomerOrderTracking({ id: "order-fixture", refetch, onEnd: vi.fn() });
    for (const name of [CUSTOMER_REALTIME_READY, CUSTOMER_REALTIME_READY, "focus", "online"]) {
      window.dispatchEvent(new Event(name)); await flush();
    }
    expect(refetch).toHaveBeenCalledTimes(4);
    Object.assign(document, { visibilityState: "hidden" });
    window.dispatchEvent(new Event("focus")); document.dispatchEvent(new Event("visibilitychange")); await flush();
    expect(refetch).toHaveBeenCalledTimes(4);
    Object.assign(document, { visibilityState: "visible" });
    document.dispatchEvent(new Event("visibilitychange")); await flush(); expect(refetch).toHaveBeenCalledTimes(5); stop();
  });
  it.each(["delivered", "cancelled"])("closes immediately at %s before a failed REST lookup", async status => {
    const refetch = vi.fn(async () => { throw new Error("offline fixture"); }); const onEnd = vi.fn();
    const stop = watchCustomerOrderTracking({ id: "order-fixture", refetch, onEnd });
    dispatch({ type: "order.status_changed", payload: { publicCode: "order-fixture", status } });
    expect(onEnd).toHaveBeenCalledOnce(); expect(refetch).not.toHaveBeenCalled(); await flush();
    expect(refetch).toHaveBeenCalledOnce();
    dispatch(); window.dispatchEvent(new Event("focus")); window.dispatchEvent(new Event(CUSTOMER_REALTIME_READY)); await flush();
    expect(refetch).toHaveBeenCalledOnce(); stop();
  });
  it("coalesces event bursts with one trailing snapshot and drops callbacks after cleanup", async () => {
    let resolve!: () => void;
    const refetch = vi.fn(() => new Promise<void>(r => { resolve = r; }));
    const stop = watchCustomerOrderTracking({ id: "order-fixture", refetch, onEnd: vi.fn() });
    dispatch(); await flush(); dispatch(); dispatch(); expect(refetch).toHaveBeenCalledOnce();
    resolve(); await flush(); expect(refetch).toHaveBeenCalledTimes(2);
    dispatch(); stop(); resolve(); await flush(); expect(refetch).toHaveBeenCalledTimes(2);
    window.dispatchEvent(new Event("focus")); await flush(); expect(refetch).toHaveBeenCalledTimes(2);
  });
});
