import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CustomerLiveTracking, type CustomerTrackingView } from "./CustomerLiveTracking";
vi.mock("./Map", () => ({ MapView: (props: { points: Array<{ label: string; kind?: string }>; route?: Array<unknown>; followRider?: boolean }) => createElement("div", { "data-map-label": props.points[0]?.label, "data-dropoff-label": props.points.find(point => point.kind === "dropoff")?.label, "data-route-points": props.route?.length, "data-follow-rider": String(props.followRider) }) }));
const assigned: CustomerTrackingView = { riderId: "r-1", riderName: "María G.", riderPhotoUrl: "https://photos.example/rider.jpg", assignmentState: "assigned", available: false };
const render = (tracking: CustomerTrackingView | null, authenticated = true) => renderToStaticMarkup(createElement(CustomerLiveTracking, { isAuthenticated: authenticated, tracking, loading: false }));
describe("customer rider public identity without GPS", () => {
  it("keeps assigned rider name and own photo even when GPS is unavailable", () => {
    const html = render(assigned); expect(html).toContain("María G."); expect(html).toContain('alt="Foto de María G."'); expect(html).toContain("señal reciente"); expect(html).not.toContain("data-map-label");
  });
  it("does not assert an assignment or show a phantom rider without riderId", () => {
    const html = render({ ...assigned, riderId: null, available: true, latitude: 39, longitude: -0.5 });
    expect(html).toContain("Todavía no hay un rider asignado confirmado"); expect(html).not.toContain("María G."); expect(html).not.toContain("data-map-label"); expect(html).not.toContain("Tu rider ya está asignado");
  });
  it.each(["delivered", "cancelled"])("removes rider identity at %s even if endpoints retain its old fields", status => {
    expect(render({ ...assigned, status })).not.toContain("María G.");
  });
  it("retires released assignment identity and uses a neutral missing-photo fallback", () => {
    expect(render({ ...assigned, assignmentState: "released" })).not.toContain("María G.");
    const html = render({ ...assigned, riderPhotoUrl: null }); expect(html).toContain("Sin foto"); expect(html).not.toContain("dicebear");
  });
  it("uses the same safe public backend name in card, alt and map without deriving a surname", () => {
    const html = render({ ...assigned, available: true, latitude: 38.99, longitude: -0.52, phase: "going_to_customer", status: "on_the_way", updatedAt: Date.now() });
    expect(html).toContain('alt="Foto de María G."'); expect(html).toContain('data-map-label="María G. · GPS"'); expect(html).toContain("María G. · Ubicación actual"); expect(html).not.toContain("García");
  });
  it("renders the server-provided road geometry and dropoff marker", () => {
    const html = render({ ...assigned, available: true, latitude: 38.99, longitude: -0.52, status: "on_the_way", destinationLatitude: 39.01, destinationLongitude: -0.51, updatedAt: Date.now(), routeGeometry: [{ lat: 38.99, lng: -0.52 }, { lat: 39, lng: -0.515 }, { lat: 39.01, lng: -0.51 }], phase: "going_to_customer" });
    expect(html).toContain('data-dropoff-label="Tu domicilio"'); expect(html).toContain('data-route-points="3"'); expect(html).toContain('data-follow-rider="true"');
  });
  it("renders only the new rider after reassignment and hides all on session loss", () => {
    const html = render({ ...assigned, riderId: "r-2", riderName: "Bea S.", riderPhotoUrl: null }); expect(html).toContain("Bea S."); expect(html).not.toContain("María G."); expect(render(assigned, false)).not.toContain("María G.");
  });
  it("renders verified guest tracking without a customer account, but not from an unverified access", () => {
    const verified = renderToStaticMarkup(createElement(CustomerLiveTracking, { isAuthenticated: false, guestAccessVerified: true, tracking: assigned, loading: false }));
    expect(verified).toContain("María G."); expect(verified).not.toContain("Inicia sesión");
    const unverified = render(assigned, false);
    expect(unverified).not.toContain("María G."); expect(unverified).toContain("acceso invitado guardado");
  });
});
