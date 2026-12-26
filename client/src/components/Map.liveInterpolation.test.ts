import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("./Map.tsx", import.meta.url), "utf8");
const liveSource = readFileSync(new URL("./CustomerLiveTracking.tsx", import.meta.url), "utf8");
const interpSource = readFileSync(new URL("../lib/liveInterpolation.ts", import.meta.url), "utf8");

describe("interpolacion GPS del seguimiento en vivo", () => {
  it("mueve la moto sobre el marcador persistente sin recrearlo", () => {
    expect(source).toContain("liveMarkersRef");
    expect(source).toContain("requestAnimationFrame");
    expect(source).toContain("marker!.setPosition(pos)");
    expect(source).toContain("label?.setPosition(pos)");
    // La ruta se actualiza sobre la misma polyline, no se recrea en cada GPS
    expect(source).toContain("liveRouteRef.current.setPath(route)");
  });

  it("solo el seguimiento en vivo usa etiquetas fijas y estilo nocturno", () => {
    expect(source).toContain("liveLabels");
    expect(source).toContain("NIGHT_MAP_STYLES");
    expect(liveSource).toContain("liveLabels");
    expect(liveSource).toContain("followRider");
  });

  it("los mapas clasicos conservan paleta y etiquetas anteriores", () => {
    expect(source).toContain("#143b2b");
    expect(source).toContain('"R"');
    expect(source).toContain('point.kind === "pickup" ? "P"');
  });

  it("la duracion se adapta al intervalo y a la distancia, sin 900 ms fijos", () => {
    expect(source).toContain("riderInterpolationDurationMs");
    expect(source).toContain("haversineMeters");
    expect(source).toContain("lastRiderPointAtRef");
    expect(source).not.toContain("const duration = 900");
    expect(interpSource).toContain("RIDER_INTERPOLATION_MAX_MS = 8000");
    expect(interpSource).toContain("RIDER_INTERPOLATION_STALE_GAP_MS = 60_000");
    expect(interpSource).toContain("RIDER_INTERPOLATION_SNAP_METERS = 12");
  });
});
