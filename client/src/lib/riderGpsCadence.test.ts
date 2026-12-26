import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  RIDER_GPS_UPLOAD_DELIVERING_MS,
  RIDER_GPS_UPLOAD_IDLE_MS,
  isRiderGpsLiveStatus,
  riderGpsUploadIntervalMs,
  shouldUploadRiderLocation,
} from "./riderGpsCadence";

const ridersSource = readFileSync(new URL("../pages/Riders.tsx", import.meta.url), "utf8");

describe("riderGpsUploadIntervalMs", () => {
  it("sube cada 5 s durante el reparto (picked_up / delivering)", () => {
    expect(RIDER_GPS_UPLOAD_DELIVERING_MS).toBe(5_000);
    expect(riderGpsUploadIntervalMs("picked_up")).toBe(5_000);
    expect(riderGpsUploadIntervalMs("delivering")).toBe(5_000);
    expect(isRiderGpsLiveStatus("picked_up")).toBe(true);
    expect(isRiderGpsLiveStatus("delivering")).toBe(true);
  });

  it("mantiene 20 s en el resto del turno (assigned, sin pedido, sin estado)", () => {
    expect(RIDER_GPS_UPLOAD_IDLE_MS).toBe(20_000);
    expect(riderGpsUploadIntervalMs("assigned")).toBe(20_000);
    expect(riderGpsUploadIntervalMs(undefined)).toBe(20_000);
    expect(riderGpsUploadIntervalMs(null)).toBe(20_000);
    expect(isRiderGpsLiveStatus("assigned")).toBe(false);
  });
});

describe("shouldUploadRiderLocation", () => {
  const T0 = 1_000_000;

  it("en reparto respeta la ventana de 5 s", () => {
    expect(shouldUploadRiderLocation("delivering", T0, T0 + 4_999)).toBe(false);
    expect(shouldUploadRiderLocation("delivering", T0, T0 + 5_000)).toBe(true);
  });

  it("fuera del reparto respeta la ventana de 20 s", () => {
    expect(shouldUploadRiderLocation("assigned", T0, T0 + 19_999)).toBe(false);
    expect(shouldUploadRiderLocation("assigned", T0, T0 + 20_000)).toBe(true);
    expect(shouldUploadRiderLocation(undefined, T0, T0 + 20_000)).toBe(true);
  });
});

describe("cableado en Riders.tsx", () => {
  it("usa la cadencia por fase en el throttle de watchPosition", () => {
    expect(ridersSource).toContain("shouldUploadRiderLocation");
    expect(ridersSource).toContain("activeOrder?.status");
    expect(ridersSource).not.toContain("lastLocationSent.current < 20_000");
  });
});
