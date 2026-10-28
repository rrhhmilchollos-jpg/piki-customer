import { describe, expect, it } from "vitest";
import { customerPollingInterval, nextPollingDelay } from "./polling";

describe("customer polling policy", () => {
  it("mantiene la cadencia base y aplica backoff solo tras fallos reales", () => {
    expect(nextPollingDelay(30_000, 0)).toBe(30_000);
    expect(nextPollingDelay(30_000, 1)).toBe(60_000);
    expect(nextPollingDelay(30_000, 4)).toBe(300_000);
    expect(nextPollingDelay(30_000, 99)).toBe(300_000);
  });

  it("permite mantener el seguimiento crítico aunque la pestaña no se pause", () => {
    const interval = customerPollingInterval(5_000, { pauseWhenHidden: false });
    expect(interval({ state: { fetchFailureCount: 0 } })).toBe(5_000);
    expect(interval({ state: { fetchFailureCount: 2 } })).toBe(20_000);
  });
});
