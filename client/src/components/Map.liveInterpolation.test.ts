import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("./Map.tsx", import.meta.url), "utf8");
const liveSource = readFileSync(new URL("./CustomerLiveTracking.tsx", import.meta.url), "utf8");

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
});
