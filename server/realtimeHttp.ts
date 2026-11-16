import type { Express, Request, Response } from "express";
import { sdk } from "./_core/sdk";
import { subscribeRealtime } from "./realtimeBroker";
import { listPartnerOrders } from "./db";

function writeEvent(response: Response, event: { id: string; type: string; payload: Record<string, unknown>; occurredAt: string }) {
  response.write(`id: ${event.id}\n`);
  response.write(`event: ${event.type}\n`);
  response.write(`data: ${JSON.stringify(event)}\n\n`);
}

/** Authenticated Customer SSE endpoint. Must be registered before serveStatic(). */
export function registerCustomerRealtime(app: Express) {
  app.get("/api/v1/realtime/events", async (request: Request, response: Response) => {
    let user;
    try {
      user = await sdk.authenticateRequest(request);
    } catch {
      response.setHeader("WWW-Authenticate", 'Bearer realm="PIKI Customer"');
      response.status(401).json({ error: "AUTHENTICATION_REQUIRED" });
      return;
    }

    const surface = request.query.surface === "partner" ? "partner" : "customer";
    if (surface === "partner" && user.role !== "partner" && user.role !== "admin") {
      response.status(403).json({ error: "PARTNER_ROLE_REQUIRED" });
      return;
    }
    response.status(200);
    response.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    response.setHeader("Cache-Control", "no-cache, no-transform");
    response.setHeader("Connection", "keep-alive");
    response.setHeader("X-Accel-Buffering", "no");
    response.flushHeaders();
    response.write(`event: ready\ndata: ${JSON.stringify({ channel: surface })}\n\n`);

    const topic = `${surface}:${user.openId}`;
    const unsubscribe = subscribeRealtime(topic, (event) => writeEvent(response, event));
    let previous = new Map<string, string>();
    let poll: NodeJS.Timeout | undefined;
    if (surface === "partner") {
      const emitChanges = async () => {
        try {
          const orders = await listPartnerOrders(user.openId);
          const next = new Map<string, string>();
          for (const order of orders) {
            const key = String(order.publicCode);
            const serialized = JSON.stringify(order);
            next.set(key, serialized);
            if (previous.get(key) !== serialized) {
              writeEvent(response, { id: `partner-${key}-${Date.now()}`, type: previous.has(key) ? "order.status_changed" : "order.awaiting_partner_acceptance", payload: { order }, occurredAt: new Date().toISOString() });
            }
          }
          previous = next;
        } catch { /* REST/tRPC polling remains the safe fallback in the client. */ }
      };
      void emitChanges();
      poll = setInterval(() => void emitChanges(), 2_000);
    }
    const heartbeat = setInterval(() => response.write(`: heartbeat ${Date.now()}\n\n`), 20_000);
    const close = () => {
      clearInterval(heartbeat);
      if (poll) clearInterval(poll);
      unsubscribe();
    };
    request.on("close", close);
    response.on("close", close);
  });
}
