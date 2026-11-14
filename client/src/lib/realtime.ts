import { customerSessionHeaders, notifyCustomerAuthRequired } from "./customerSessionHeaders";

export type CustomerRealtimeEvent = { id?: string; type: string; payload: Record<string, unknown>; occurredAt?: string };
type CustomerRealtimeOptions = { isCurrent?: () => boolean; accountKey?: string };

/** Fetch SSE uses the same authenticated headers/cookies as tRPC. */
export function connectCustomerRealtime(onEvent: (event: CustomerRealtimeEvent) => void, options: CustomerRealtimeOptions = {}) {
  const controller = new AbortController();
  const storageKey = `piki-realtime-last-event:customer:${options.accountKey || "session"}`;
  const current = () => !controller.signal.aborted && (options.isCurrent?.() ?? true);
  const sleep = () => new Promise<void>(resolve => {
    const finish = () => { clearTimeout(timer); controller.signal.removeEventListener("abort", finish); resolve(); };
    const timer = setTimeout(finish, 1_500);
    controller.signal.addEventListener("abort", finish, { once: true });
  });
  const run = async () => {
    while (current()) {
      try {
        let lastId = "";
        try { lastId = sessionStorage.getItem(storageKey) || ""; } catch {}
        const response = await fetch("/api/v1/realtime/events", {
          signal: controller.signal,
          credentials: "include",
          headers: customerSessionHeaders(lastId ? { "Last-Event-ID": lastId } : {}),
        });
        if (!current()) { await response.body?.cancel().catch(() => {}); return; }
        if (response.status === 401 || response.status === 403) {
          notifyCustomerAuthRequired(response.status);
          return;
        }
        const contentType = response.headers.get("content-type") || "";
        if (!response.ok || !response.body || !contentType.includes("text/event-stream")) {
          throw new Error(`SSE_HTTP_${response.status}_CONTENT_TYPE`);
        }
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        try {
          while (current()) {
            const { value, done } = await reader.read();
            if (done || !current()) break;
            buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
            const frames = buffer.split("\n\n");
            buffer = frames.pop() || "";
            for (const frame of frames) {
              if (!current()) break;
              const lines = frame.split("\n");
              const eventId = lines.find(line => line.startsWith("id: "))?.slice(4);
              const data = lines.filter(line => line.startsWith("data: ")).map(line => line.slice(6)).join("\n");
              if (!data) continue;
              let event: CustomerRealtimeEvent;
              try { event = JSON.parse(data) as CustomerRealtimeEvent; } catch { continue; }
              if (!event.type || !event.payload || typeof event.payload !== "object") continue;
              if (eventId) { try { sessionStorage.setItem(storageKey, eventId); } catch {} }
              window.dispatchEvent(new CustomEvent("piki:realtime", { detail: event }));
              if (current()) onEvent(event);
            }
          }
        } finally { await reader.cancel().catch(() => {}); }
      } catch { /* transient failures reconnect only within the verified session */ }
      if (current()) await sleep();
    }
  };
  void run();
  return () => controller.abort();
}
