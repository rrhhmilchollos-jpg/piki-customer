import { PartnerApiError, type PartnerApi } from "./partnerApi";

export type PartnerRealtimeEvent = { id?: string; type: string; payload: Record<string, unknown>; occurredAt?: string };
export type PartnerRealtimeState = "live" | "reconnecting" | "fallback" | "denied";

export function createPartnerEventDecoder() {
  const decoder = new TextDecoder();
  let buffer = "";
  return (chunk: Uint8Array): PartnerRealtimeEvent[] => {
    buffer += decoder.decode(chunk, { stream: true });
    if (buffer.length > 1_048_576) throw new Error("PARTNER_EVENT_TOO_LARGE");
    const frames = buffer.split(/\r?\n\r?\n/);
    buffer = frames.pop() || "";
    const events: PartnerRealtimeEvent[] = [];
    for (const frame of frames) {
      const lines = frame.split(/\r?\n/);
      const data = lines.filter(line => line.startsWith("data:")).map(line => line.slice(5).replace(/^ /, "")).join("\n");
      if (!data) continue;
      try {
        const event = JSON.parse(data) as PartnerRealtimeEvent;
        if (!event || typeof event !== "object" || typeof event.type !== "string" || !event.payload || typeof event.payload !== "object" || Array.isArray(event.payload)) continue;
        const id = lines.find(line => line.startsWith("id:"))?.slice(3).trim();
        events.push({ ...event, ...(id && !/[\x00-\x1f\x7f]/.test(id) && id.length <= 256 ? { id } : { id: undefined }) });
      } catch { /* A malformed frame cannot update the tray. */ }
    }
    return events;
  };
}

/** Events are invalidation hints, NOT order snapshots or tenant authority.
 * Cursor and credentials live only for this selected-location connection. */
export function connectPartnerRealtime(input: {
  api: PartnerApi; restaurantId: string;
  onEvent: (event: PartnerRealtimeEvent) => void;
  onState?: (state: PartnerRealtimeState) => void;
}) {
  const controller = new AbortController();
  const scope = input.api.scope();
  let cursor = "";
  const valid = () => !controller.signal.aborted && input.api.current(scope);
  const wait = (ms: number) => new Promise<void>(resolve => {
    const done = () => { clearTimeout(timer); controller.signal.removeEventListener("abort", done); resolve(); };
    const timer = setTimeout(done, ms);
    controller.signal.addEventListener("abort", done, { once: true });
    if (controller.signal.aborted) done();
  });
  const run = async () => {
    let attempt = 0;
    while (valid()) {
      let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
      try {
        input.onState?.("reconnecting");
        const response = await input.api.openEvents(input.restaurantId, controller.signal, cursor || undefined);
        if (!valid()) { await response.body?.cancel(); break; }
        attempt = 0;
        input.onState?.("live");
        reader = response.body!.getReader();
        const decode = createPartnerEventDecoder();
        while (valid()) {
          const { value, done } = await reader.read();
          if (done) break;
          if (!valid()) break;
          for (const event of decode(value)) {
            if (event.id) cursor = event.id;
            if (event.type !== "ready" && event.payload.restaurantId === input.restaurantId) input.onEvent(event);
          }
        }
      } catch (error) {
        if (controller.signal.aborted) break;
        if (error instanceof PartnerApiError && [401, 403, 428].includes(error.status)) {
          input.onState?.("denied");
          break;
        }
      } finally { await reader?.cancel().catch(() => undefined); }
      if (!valid()) break;
      input.onState?.("fallback");
      attempt++;
      await wait(Math.min(30_000, 1_000 * 2 ** Math.min(attempt, 5)));
    }
  };
  void run();
  return () => controller.abort();
}
