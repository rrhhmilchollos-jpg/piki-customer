import { Capacitor } from "@capacitor/core";
import { customerSessionHeaders, notifyCustomerAuthRequired } from "./customerSessionHeaders";

export type CustomerRealtimeEvent = { id?: string; type: string; payload: Record<string, unknown>; occurredAt?: string };
type CustomerRealtimeOptions = {
  isCurrent?: () => boolean;
  accountKey?: string;
  guestOrder?: { publicCode: string; guestToken: string };
  onDenied?: (status: number) => void;
};
export const CUSTOMER_REALTIME_READY = "piki:realtime-ready";
const STREAM_IDLE_MS = 45_000; // API heartbeat: 20 s. A silent stream must reconnect.

export function customerRealtimeUrl(native = Capacitor.isNativePlatform(), apiUrl = import.meta.env.VITE_API_URL): string {
  const origin = native ? (apiUrl || "https://api.pikidelivery.com").replace(/\/$/, "") : "";
  return `${origin}/api/v1/realtime/events`;
}

/** Fetch SSE uses the same authenticated headers/cookies as tRPC. */
export function connectCustomerRealtime(onEvent: (event: CustomerRealtimeEvent) => void, options: CustomerRealtimeOptions = {}) {
  const controller = new AbortController();
  const storageKey = `piki-realtime-last-event:customer:${options.accountKey || "session"}`;
  // A guest cursor lives only inside this verified order/token subscription.
  let guestLastId = "";
  const current = () => !controller.signal.aborted && (options.isCurrent?.() ?? true);
  const sleep = () => new Promise<void>(resolve => {
    const finish = () => { clearTimeout(timer); controller.signal.removeEventListener("abort", finish); resolve(); };
    const timer = setTimeout(finish, 1_500);
    controller.signal.addEventListener("abort", finish, { once: true });
  });
  const run = async () => {
    while (current()) {
      const connection = new AbortController();
      const abort = () => connection.abort();
      controller.signal.addEventListener("abort", abort, { once: true });
      let idleTimer: ReturnType<typeof setTimeout> | undefined;
      const touch = () => { clearTimeout(idleTimer); idleTimer = setTimeout(abort, STREAM_IDLE_MS); };
      try {
        let lastId = "";
        if (options.guestOrder) lastId = guestLastId;
        else { try { lastId = sessionStorage.getItem(storageKey) || ""; } catch {} }
        touch();
        const response = await fetch(customerRealtimeUrl(), {
          signal: connection.signal,
          credentials: "include",
          cache: "no-store",
          ...(options.guestOrder ? { method: "POST", body: JSON.stringify({ surface: "customer", ...options.guestOrder }) } : {}),
          headers: customerSessionHeaders({ Accept: "text/event-stream", ...(options.guestOrder ? { "Content-Type": "application/json" } : {}), ...(lastId ? { "Last-Event-ID": lastId } : {}) }),
        });
        if (!current()) { await response.body?.cancel().catch(() => {}); return; }
        if (response.status === 401 || response.status === 403) {
          options.onDenied?.(response.status);
          if (!options.guestOrder) notifyCustomerAuthRequired(response.status);
          await response.body?.cancel().catch(() => {});
          return;
        }
        const contentType = response.headers.get("content-type") || "";
        if (!response.ok || !response.body || !contentType.includes("text/event-stream")) {
          await response.body?.cancel().catch(() => {});
          throw new Error("SSE_UNAVAILABLE");
        }
        const reader = response.body.getReader();
        // Cancel stalled reads as well as fetch, including after headers arrived.
        const cancelReader = () => { void reader.cancel().catch(() => {}); };
        connection.signal.addEventListener("abort", cancelReader, { once: true });
        const decoder = new TextDecoder();
        let buffer = "";
        try {
          while (current() && !connection.signal.aborted) {
            const { value, done } = await reader.read();
            if (done || !current() || connection.signal.aborted) break;
            touch();
            // Keep raw delimiters until complete: CRLF can span network chunks.
            buffer += decoder.decode(value, { stream: true });
            if (buffer.length > 262_144) throw new Error("SSE_FRAME_TOO_LARGE");
            let separator: RegExpExecArray | null;
            while ((separator = /\r?\n\r?\n/.exec(buffer))) {
              const frame = buffer.slice(0, separator.index);
              buffer = buffer.slice(separator.index + separator[0].length);
              if (!current() || connection.signal.aborted) break;
              const lines = frame.split(/\r?\n/);
              const field = (name: string) => lines.find(line => line.startsWith(`${name}:`))?.slice(name.length + 1).replace(/^ /, "");
              const data = lines.filter(line => line.startsWith("data:")).map(line => line.slice(5).replace(/^ /, "")).join("\n");
              if (!data) continue;
              let parsed: unknown;
              try { parsed = JSON.parse(data); } catch { continue; }
              if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) continue;
              if (field("event") === "ready") {
                if ((parsed as { channel?: unknown }).channel === "customer") window.dispatchEvent(new Event(CUSTOMER_REALTIME_READY));
                continue;
              }
              const event = parsed as CustomerRealtimeEvent;
              if (typeof event.type !== "string" || !event.payload || typeof event.payload !== "object" || Array.isArray(event.payload)) continue;
              const eventId = field("id");
              if (eventId && !eventId.includes("\0")) {
                if (options.guestOrder) guestLastId = eventId;
                else { try { sessionStorage.setItem(storageKey, eventId); } catch {} }
              }
              window.dispatchEvent(new CustomEvent("piki:realtime", { detail: event }));
              if (current()) onEvent(event);
            }
          }
        } finally {
          connection.signal.removeEventListener("abort", cancelReader);
          await reader.cancel().catch(() => {});
        }
      } catch { /* transient failures reconnect only within the verified session */ }
      finally {
        clearTimeout(idleTimer);
        controller.signal.removeEventListener("abort", abort);
        connection.abort();
      }
      if (current()) await sleep();
    }
  };
  void run();
  return () => controller.abort();
}
