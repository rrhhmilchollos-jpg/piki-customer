// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CustomerLiveTracking, type CustomerTrackingView } from "./CustomerLiveTracking";
import { CUSTOMER_GPS_STALE_MS } from "@/lib/customerTrackingRealtime";
vi.mock("./Map", () => ({ MapView: (props: { initialCenter: { lat: number; lng: number } }) => createElement("div", { "data-map": true, "data-lat": props.initialCenter.lat, "data-lng": props.initialCenter.lng }) }));

const capturedAt = 1_800_000_000_000;
const snapshot: CustomerTrackingView = { riderId: "rider-offline-fixture", riderName: "Rider de prueba", assignmentState: "assigned", status: "on_the_way", phase: "going_to_customer", available: true, latitude: 38.99, longitude: -0.52, updatedAt: capturedAt };
let root: Root; let node: HTMLDivElement;
const render = (tracking = snapshot, auth = true, guest = false) => act(() => root.render(createElement(CustomerLiveTracking, { tracking, isAuthenticated: auth, guestAccessVerified: guest, loading: false })));
beforeEach(() => {
  vi.useFakeTimers(); vi.setSystemTime(capturedAt); vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  node = document.createElement("div"); document.body.appendChild(node); root = createRoot(node);
});
afterEach(() => { act(() => root.unmount()); node.remove(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("GPS view capture-time lifetime (mock DOM, no maps/network)", () => {
  it("updates the marker props for new own-order snapshots without inventing motion", () => {
    render(); expect(node.querySelector("[data-map]")?.getAttribute("data-lat")).toBe("38.99");
    render({ ...snapshot, latitude: 38.99123, longitude: -0.52123, updatedAt: capturedAt + 1 });
    // Future data is not labelled current even if it arrives successfully.
    expect(node.querySelector("[data-map]")).toBeNull();
    vi.setSystemTime(capturedAt + 1); render({ ...snapshot, latitude: 38.99123, longitude: -0.52123, updatedAt: capturedAt + 1 });
    expect(node.querySelector("[data-map]")?.getAttribute("data-lat")).toBe("38.99123");
    expect(node.querySelector("[data-map]")?.getAttribute("data-lng")).toBe("-0.52123");
  });
  it("removes the map exactly at GPS TTL even without polling or a new render", () => {
    render(); act(() => vi.advanceTimersByTime(CUSTOMER_GPS_STALE_MS - 1));
    expect(node.textContent).toContain("Ubicación actual");
    act(() => vi.advanceTimersByTime(1));
    expect(node.querySelector("[data-map]")).toBeNull();
    expect(node.textContent).not.toContain("Ubicación actual");
    expect(node.textContent).toContain("señal reciente");
    expect(node.textContent).toContain("Rider de prueba");
  });
  it("does not rejuvenate an old coordinate when a fresh query ACK returns it", () => {
    render(); act(() => vi.advanceTimersByTime(CUSTOMER_GPS_STALE_MS + 5_000));
    render({ ...snapshot }); expect(node.querySelector("[data-map]")).toBeNull();
    act(() => window.dispatchEvent(new Event("focus"))); expect(node.querySelector("[data-map]")).toBeNull();
  });
  it.each(["delivered", "cancelled"])("closes all location and identity at %s", status => {
    render(); render({ ...snapshot, status });
    expect(node.querySelector("[data-map]")).toBeNull(); expect(node.textContent).not.toContain("Rider de prueba");
  });
  it("requires current session or verified order guest access and closes on credential loss", () => {
    render(snapshot, false, false); expect(node.querySelector("[data-map]")).toBeNull();
    render(snapshot, false, true); expect(node.querySelector("[data-map]")).not.toBeNull();
    render(snapshot, false, false); expect(node.querySelector("[data-map]")).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });
});
