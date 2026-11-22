import { describe, expect, it } from "vitest";
import { deriveCoverageCity, madridCivilDate, ridersOnRest } from "./quadrant";

describe("quadrant helpers", () => {
  it("uses Madrid civil date rather than UTC near midnight", () => {
    expect(madridCivilDate(new Date("2026-11-21T23:30:00.000Z"))).toBe("2026-11-22");
  });

  it("counts visible riders without active/planned shifts as resting, including riders without shifts", () => {
    const riders = [{ id: "active" }, { id: "planned" }, { id: "completed" }, { id: "no-shift" }];
    const shifts = [
      { riderId: "active", status: "active" },
      { riderId: "planned", status: "planned" },
      { riderId: "completed", status: "completed" },
    ];
    expect(ridersOnRest(riders, shifts)).toEqual([{ id: "completed" }, { id: "no-shift" }]);
  });

  it("derives locality from selected zones and ignores whitespace/case differences", () => {
    expect(deriveCoverageCity([
      { slug: "north", city: " Xàtiva " },
      { slug: "south", city: "xàtiva" },
      { slug: "other", city: "Valencia" },
    ], ["north", "south"])).toEqual({ city: "Xàtiva", mixed: false });
  });

  it("reports mixed localities and no locality for an empty selection", () => {
    const zones = [{ slug: "one", city: "Xàtiva" }, { slug: "two", city: "Valencia" }];
    expect(deriveCoverageCity(zones, ["one", "two"])).toEqual({ city: null, mixed: true });
    expect(deriveCoverageCity(zones, [])).toEqual({ city: null, mixed: false });
  });
});
