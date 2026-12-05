import { readFileSync } from "node:fs";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";

const source = readFileSync(new URL("../pages/Home.tsx", import.meta.url), "utf8");
const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
const ast = ts.createSourceFile("Home.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const effects: string[] = [];
function visit(node: ts.Node) {
  if (ts.isCallExpression(node) && node.expression.getText(ast) === "useEffect" && node.arguments[0]?.getText(ast).includes("watchCustomerOrderTracking")) effects.push(node.arguments[0].getText(ast));
  ts.forEachChild(node, visit);
}
visit(ast);
function harness(overrides: Record<string, unknown> = {}) {
  const stopTracking = vi.fn(); const stopGuest = vi.fn(); const sameRequest = vi.fn(() => true);
  const context = {
    trackingRealtimeEnabled: true, trackingId: "order-fixture", trackingGuestToken: "opaque-offline-token-0123456789", isAuthenticated: false,
    setTrackingRealtimeClosedId: vi.fn(), orderTrackingQuery: { refetch: vi.fn(async () => undefined) }, customerTracking: { refetch: vi.fn(async () => undefined) },
    trackingSession: { scope: vi.fn(() => 12), sameRequest },
    watchCustomerOrderTracking: vi.fn(() => stopTracking), connectCustomerRealtime: vi.fn(() => stopGuest), ...overrides,
  };
  expect(effects).toHaveLength(1);
  const js = ts.transpileModule(`const effect = ${effects[0]};`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const cleanup = new Function(...Object.keys(context), `${js}; return effect();`)(...Object.values(context));
  return { ...context, cleanup, stopTracking, stopGuest, sameRequest };
}

describe("actual Home GPS effect with offline AST harness (not device E2E)", () => {
  it("never opens SSE or tracking callbacks without verified own snapshot eligibility", () => {
    const h = harness({ trackingRealtimeEnabled: false });
    expect(h.watchCustomerOrderTracking).not.toHaveBeenCalled(); expect(h.connectCustomerRealtime).not.toHaveBeenCalled();
    expect(source).toContain("Boolean(tracking && liveTracking && canReadTracking");
    expect(source).toContain("orderTrackingQuery.data?.id === trackingInput.id");
    expect(source).toContain("!loggingOut && trackingId");
  });
  it("reuses the global authenticated SSE rather than creating a duplicate", () => {
    const h = harness({ isAuthenticated: true });
    expect(h.watchCustomerOrderTracking).toHaveBeenCalledOnce(); expect(h.connectCustomerRealtime).not.toHaveBeenCalled();
    h.cleanup(); expect(h.stopTracking).toHaveBeenCalledOnce();
    expect(app).toContain('if (event.type !== "rider.location_updated")');
  });
  it("opens exactly the verified guest order and fences callbacks by credential epoch", async () => {
    const h = harness();
    expect(h.connectCustomerRealtime).toHaveBeenCalledOnce();
    const options = h.connectCustomerRealtime.mock.calls[0][1];
    expect(options.guestOrder).toEqual({ publicCode: "order-fixture", guestToken: "opaque-offline-token-0123456789" });
    expect(options.isCurrent()).toBe(true); expect(h.sameRequest).toHaveBeenCalledWith(12);
    h.sameRequest.mockReturnValue(false); expect(options.isCurrent()).toBe(false);
    options.onDenied(403); expect(h.setTrackingRealtimeClosedId).toHaveBeenCalledWith("order-fixture");
    const watcher = h.watchCustomerOrderTracking.mock.calls[0][0];
    await watcher.refetch();
    expect(h.orderTrackingQuery.refetch).toHaveBeenCalledWith({ cancelRefetch: false });
    expect(h.customerTracking.refetch).toHaveBeenCalledWith({ cancelRefetch: false });
    watcher.onEnd(); expect(h.setTrackingRealtimeClosedId).toHaveBeenCalledWith("order-fixture");
    h.cleanup(); expect(h.stopTracking).toHaveBeenCalledOnce(); expect(h.stopGuest).toHaveBeenCalledOnce();
  });
  it("does not start guest SSE without the saved token for this exact order", () => {
    const h = harness({ trackingGuestToken: undefined }); expect(h.connectCustomerRealtime).not.toHaveBeenCalled(); h.cleanup();
  });
});
