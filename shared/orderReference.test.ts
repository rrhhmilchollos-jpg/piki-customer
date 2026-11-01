import { describe, expect, it } from "vitest";
import {
  displayShortOrderNumber,
  shortOrderNumberFromServerId,
} from "./orderReference";

describe("short order references", () => {
  it("uses the trusted database ID with a three-digit minimum width", () => {
    expect(shortOrderNumberFromServerId(1)).toBe("001");
    expect(shortOrderNumberFromServerId(742)).toBe("742");
  });

  it("never truncates IDs once the database sequence exceeds three digits", () => {
    expect(shortOrderNumberFromServerId(1000)).toBe("1000");
    expect(displayShortOrderNumber("1000")).toBe("#1000");
  });

  it("refuses public codes and invalid sources instead of creating a collision-prone reference", () => {
    expect(shortOrderNumberFromServerId("742")).toBeNull();
    expect(shortOrderNumberFromServerId(0)).toBeNull();
    expect(shortOrderNumberFromServerId(742.5)).toBeNull();
    expect(displayShortOrderNumber("PIKI-742")).toBeNull();
  });
});
