import { afterEach, describe, expect, it, vi } from "vitest";
import { connectPartnerRealtime, createPartnerEventDecoder } from "./partnerRealtime";
import { createPartnerApi, PartnerApiError, type PartnerApi } from "./partnerApi";
import { partnerFixtureIds as ids } from "./partnerTestFixtures";

const bytes = (value: string) => new TextEncoder().encode(value);
afterEach(() => vi.useRealTimers());

describe("Partner realtime transport", () => {
  it("decodes fragmented CRLF, multi-line data and UTF-8 without trusting malformed frames", () => {
    const decode = createPartnerEventDecoder();
    const frame = bytes('id: synthetic-cursor\r\ndata: {"type":"order.created",\r\ndata: "payload":{"restaurantId":"synthetic","name":"Café"}}\r\n\r\n');
    const split = frame.findIndex((value, index) => value === 0xc3 && frame[index + 1] === 0xa9) + 1;
    expect(decode(frame.slice(0, split))).toEqual([]);
    expect(decode(frame.slice(split))).toEqual([{ id: "synthetic-cursor", type: "order.created", payload: { restaurantId: "synthetic", name: "Café" } }]);
    expect(decode(bytes('data: nonsense\n\ndata: {"type":"order.created","payload":null}\n\n'))).toEqual([]);
    expect(() => decode(bytes("x".repeat(1_048_577)))).toThrow("PARTNER_EVENT_TOO_LARGE");
  });
  it("passes only selected-location invalidation hints; clean EOF has backoff and cleanup stops reconnect", async () => {
    vi.useFakeTimers();
    const events = vi.fn(), state = vi.fn();
    const stream = new ReadableStream<Uint8Array>({ start(controller) {
      controller.enqueue(bytes(`id: 1\ndata: {"type":"order.created","payload":{"restaurantId":"${ids.otherStore}"}}\n\n`));
      controller.enqueue(bytes(`id: 2\ndata: {"type":"order.created","payload":{"restaurantId":"${ids.store}","order":{"publicCode":"UNTRUSTED"}}}\n\n`));
      controller.close();
    } });
    const api = { scope: () => 1, current: (scope: number) => scope === 1, openEvents: vi.fn(async () => new Response(stream, { headers: { "Content-Type": "text/event-stream" } })) } as unknown as PartnerApi;
    const stop = connectPartnerRealtime({ api, restaurantId: ids.store, onEvent: events, onState: state });
    await vi.advanceTimersByTimeAsync(0);
    expect(events).toHaveBeenCalledTimes(1); expect(events.mock.calls[0][0].payload.restaurantId).toBe(ids.store);
    expect(api.openEvents).toHaveBeenCalledTimes(1);
    expect(state).toHaveBeenCalledWith("live"); expect(state).toHaveBeenCalledWith("fallback");
    stop(); await vi.advanceTimersByTimeAsync(30_000); expect(api.openEvents).toHaveBeenCalledTimes(1);
  });
  it.each([401, 403, 428])("stops instead of reconnecting indefinitely on authorization denial %s", async status => {
    vi.useFakeTimers();
    const api = { scope: () => 1, current: () => true, openEvents: vi.fn(async () => { throw new PartnerApiError("AUTH_REJECTED", status); }) } as unknown as PartnerApi;
    const state = vi.fn(); const stop = connectPartnerRealtime({ api, restaurantId: ids.store, onEvent: vi.fn(), onState: state });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(api.openEvents).toHaveBeenCalledTimes(1); expect(state).toHaveBeenLastCalledWith("denied"); stop();
  });
  it("does not apply an event that finishes reading after the session epoch changes", async () => {
    let valid = true;
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    const stream = new ReadableStream<Uint8Array>({ start(value) { controller = value; } });
    const api = { scope: () => 1, current: () => valid, openEvents: vi.fn(async () => new Response(stream, { headers: { "Content-Type": "text/event-stream" } })) } as unknown as PartnerApi;
    const events = vi.fn(); const stop = connectPartnerRealtime({ api, restaurantId: ids.store, onEvent: events });
    await new Promise(resolve => setTimeout(resolve, 0));
    valid = false;
    controller.enqueue(bytes(`data: {"type":"order.created","payload":{"restaurantId":"${ids.store}"}}\n\n`));
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(events).not.toHaveBeenCalled(); stop();
  });
});
