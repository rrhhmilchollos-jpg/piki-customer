export type PartnerRealtimeEvent = { id?: string; type: string; payload: Record<string, unknown>; occurredAt?: string };

export function connectPartnerRealtime(input: { onEvent: (event: PartnerRealtimeEvent) => void; onState?: (state: "live" | "reconnecting" | "fallback") => void }) {
  const controller = new AbortController();
  let cursor = sessionStorage.getItem("piki-partner-realtime-last-event") || "";
  const wait = (ms: number) => new Promise<void>(resolve => { const timer = window.setTimeout(resolve, ms); controller.signal.addEventListener("abort", () => { window.clearTimeout(timer); resolve(); }, { once: true }); });
  const run = async () => {
    let attempt = 0;
    while (!controller.signal.aborted) {
      try {
        input.onState?.(attempt ? "reconnecting" : "reconnecting");
        const response = await fetch("/api/v1/realtime/events?surface=partner", { credentials: "include", signal: controller.signal, headers: { Accept: "text/event-stream", ...(cursor ? { "Last-Event-ID": cursor } : {}) } });
        if (!response.ok || !response.body) throw new Error(`SSE_${response.status}`);
        attempt = 0; input.onState?.("live");
        const reader = response.body.getReader(); const decoder = new TextDecoder(); let buffer = "";
        while (!controller.signal.aborted) {
          const { value, done } = await reader.read(); if (done) break; buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split("\n\n"); buffer = frames.pop() || "";
          for (const frame of frames) { const id = frame.split(/\r?\n/).find(line => line.startsWith("id:"))?.slice(3).trim(); const data = frame.split(/\r?\n/).filter(line => line.startsWith("data:")).map(line => line.slice(5).replace(/^ /, "")).join("\n"); if (!data) continue; try { const event = JSON.parse(data) as PartnerRealtimeEvent; if (id) { cursor = id; sessionStorage.setItem("piki-partner-realtime-last-event", id); } if (event.type && event.type !== "ready") input.onEvent(event); } catch { /* ignore malformed frame */ } }
        }
      } catch { if (controller.signal.aborted) break; input.onState?.("fallback"); attempt += 1; await wait(Math.min(30_000, 1_000 * 2 ** Math.min(attempt, 5))); }
    }
  };
  void run();
  return () => controller.abort();
}
