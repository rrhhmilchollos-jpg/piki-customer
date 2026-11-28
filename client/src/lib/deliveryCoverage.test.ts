import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchDeliveryCoverage, parseCoveragePayload } from "./deliveryCoverage";

afterEach(() => vi.unstubAllGlobals());

describe("cobertura de reparto por punto exacto", () => {
  it("lee el veredicto de la API central y la tarifa oficial", () => {
    expect(parseCoveragePayload({ covered: true, reason: "COVERED", localityName: "Xàtiva", deliveryFeeCents: 399, minimumOrderCents: 800 })).toEqual({ covered: true, reason: "COVERED", localityName: "Xàtiva", deliveryFeeCents: 399, minimumOrderCents: 800 });
    expect(parseCoveragePayload({ covered: false, reason: "OUTSIDE_XATIVA_RADIUS", deliveryFeeCents: null }).covered).toBe(false);
  });

  it("rechaza respuestas sin veredicto booleano: nunca se interpreta como cobertura", () => {
    expect(() => parseCoveragePayload({ covered: "true" })).toThrow();
    expect(() => parseCoveragePayload({})).toThrow();
    expect(() => parseCoveragePayload(null)).toThrow();
  });

  it("consulta /api/v1/coverage con latitud y longitud del punto", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ covered: true }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await fetchDeliveryCoverage("https://api.pikidelivery.com/", { latitude: 38.9891, longitude: -0.5207 });
    const url = String((fetchMock.mock.calls[0] as unknown as [URL])[0]);
    expect(url).toBe("https://api.pikidelivery.com/api/v1/coverage?latitude=38.9891&longitude=-0.5207");
  });

  it("falla ante errores HTTP y puntos no válidos", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 503 })));
    await expect(fetchDeliveryCoverage("https://api.pikidelivery.com", { latitude: 1, longitude: 1 })).rejects.toThrow(/503/);
    await expect(fetchDeliveryCoverage("https://api.pikidelivery.com", { latitude: Number.NaN, longitude: 1 })).rejects.toThrow();
  });
});
