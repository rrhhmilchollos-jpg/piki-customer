import { describe, expect, it } from "vitest";
import {
  RIDER_INTERPOLATION_MAX_MS,
  RIDER_INTERPOLATION_MIN_MS,
  haversineMeters,
  riderInterpolationDurationMs,
  riderInterpolationEasing,
} from "./liveInterpolation";

const T0 = 1_000_000;

describe("haversineMeters", () => {
  it("mide 0 m para el mismo punto", () => {
    expect(haversineMeters({ lat: 38.99, lng: -0.52 }, { lat: 38.99, lng: -0.52 })).toBeCloseTo(0, 3);
  });

  it("mide ~111 m por cada 0,001° de latitud", () => {
    const meters = haversineMeters({ lat: 38.99, lng: -0.52 }, { lat: 38.991, lng: -0.52 });
    expect(meters).toBeGreaterThan(105);
    expect(meters).toBeLessThan(117);
  });
});

describe("riderInterpolationDurationMs", () => {
  it("conserva los 900 ms con cadencia frecuente (5 s y 42 m)", () => {
    const duration = riderInterpolationDurationMs({ lastDistinctAt: T0, now: T0 + 5000, distanceMeters: 42 });
    expect(duration).toBeGreaterThanOrEqual(RIDER_INTERPOLATION_MIN_MS);
    expect(duration).toBeLessThanOrEqual(4000);
  });

  it("estira el tramo con la cadencia real de subida (20 s y ~167 m)", () => {
    const duration = riderInterpolationDurationMs({ lastDistinctAt: T0, now: T0 + 20_000, distanceMeters: 167 });
    expect(duration).toBeGreaterThan(7000);
    expect(duration).toBeLessThanOrEqual(RIDER_INTERPOLATION_MAX_MS);
  });

  it("no supera los 8000 ms ni baja de 900 ms en tramos animados", () => {
    expect(riderInterpolationDurationMs({ lastDistinctAt: T0, now: T0 + 55_000, distanceMeters: 500 })).toBeLessThanOrEqual(RIDER_INTERPOLATION_MAX_MS);
    expect(riderInterpolationDurationMs({ lastDistinctAt: T0, now: T0 + 1000, distanceMeters: 30 })).toBeGreaterThanOrEqual(RIDER_INTERPOLATION_MIN_MS);
  });

  it("ante un hueco largo (latencia/reconexión) recoloca en 900 ms, sin arrastrarse", () => {
    expect(riderInterpolationDurationMs({ lastDistinctAt: T0, now: T0 + 90_000, distanceMeters: 400 })).toBe(RIDER_INTERPOLATION_MIN_MS);
  });

  it("hace snap (0 ms) con jitter de GPS en parado o sin desplazamiento", () => {
    expect(riderInterpolationDurationMs({ lastDistinctAt: T0, now: T0 + 20_000, distanceMeters: 5 })).toBe(0);
    expect(riderInterpolationDurationMs({ lastDistinctAt: T0, now: T0 + 20_000, distanceMeters: 12 })).toBe(0);
    expect(riderInterpolationDurationMs({ lastDistinctAt: T0, now: T0 + 20_000, distanceMeters: 0 })).toBe(0);
  });

  it("sin posición previa usa la duración mínima y nunca supera ~80 km/h visuales", () => {
    expect(riderInterpolationDurationMs({ lastDistinctAt: null, now: T0, distanceMeters: 80 })).toBe(RIDER_INTERPOLATION_MIN_MS);
    const duration = riderInterpolationDurationMs({ lastDistinctAt: T0, now: T0 + 3000, distanceMeters: 150 });
    expect(duration).toBeGreaterThanOrEqual((150 / 22) * 1000 - 1);
    expect(duration).toBeLessThanOrEqual(RIDER_INTERPOLATION_MAX_MS);
  });
});

describe("riderInterpolationEasing", () => {
  it("en tramos cortos conserva el ease-out cúbico anterior", () => {
    expect(riderInterpolationEasing(0, 900)).toBe(0);
    expect(riderInterpolationEasing(1, 900)).toBe(1);
    expect(riderInterpolationEasing(0.5, 900)).toBeCloseTo(0.875, 5);
  });

  it("en tramos largos usa easeInOut (punto medio en 0,5)", () => {
    expect(riderInterpolationEasing(0, 7000)).toBe(0);
    expect(riderInterpolationEasing(0.5, 7000)).toBeCloseTo(0.5, 5);
    expect(riderInterpolationEasing(1, 7000)).toBe(1);
  });
});
