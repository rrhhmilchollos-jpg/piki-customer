import express from "express";
import { createServer, type ClientRequest } from "node:http";
import type * as https from "node:https";
import { PassThrough, Writable } from "node:stream";
import { finished } from "node:stream/promises";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createPikiApiProxy, registerPikiApiProxy } from "./pikiApiProxy";

class ResponseSink extends Writable {
  statusCode = 200;
  headersSent = false;
  headers: Record<string, unknown> = {};
  chunks: Buffer[] = [];
  setHeader(name: string, value: unknown) { this.headers[name.toLowerCase()] = value; }
  flushHeaders() { this.headersSent = true; }
  _write(chunk: Buffer, _encoding: BufferEncoding, done: (error?: Error | null) => void) { this.headersSent = true; this.chunks.push(Buffer.from(chunk)); done(); }
  get body() { return Buffer.concat(this.chunks).toString(); }
}

async function proxyFixture(path: string, method: string, status = 200, payload = '{"orders":[]}', headers: Record<string, string> = {}) {
  const req = new PassThrough() as PassThrough & { url: string; method: string; headers: Record<string, string> };
  Object.assign(req, { url: path, method, headers: { host: "partner.example.test", origin: "https://partner.example.test", authorization: "Bearer synthetic-individual-token", "x-piki-restaurant-id": "333333333333333333333333", "x-piki-surface": "partner", ...headers } });
  const res = new ResponseSink(), next = vi.fn();
  const transport = vi.fn((options: unknown, callback: (response: unknown) => void) => {
    const upstream = new PassThrough() as PassThrough & { setTimeout: (ms: number, callback: () => void) => unknown };
    upstream.setTimeout = vi.fn(() => upstream);
    upstream.once("finish", () => {
      const incoming = new PassThrough() as PassThrough & { statusCode: number; headers: Record<string, unknown>; complete: boolean };
      incoming.statusCode = status; incoming.headers = { "content-type": "application/json", "cache-control": "private, no-store" }; incoming.complete = false;
      incoming.once("end", () => { incoming.complete = true; }); callback(incoming); incoming.end(payload);
    });
    return upstream as unknown as ClientRequest;
  });
  const proxy = createPikiApiProxy("https://central.example.test", transport as unknown as typeof https.request)!;
  const done = finished(res);
  proxy(req as never, res as never, next); req.end(method === "PATCH" ? '{"status":"accepted","expectedVersion":3}' : "");
  await done;
  return { req, res, transport, next };
}
afterEach(() => vi.unstubAllEnvs());

describe("central API production transport", () => {
  it.each([
    ["/api/trpc/partner.orders?batch=1", "POST"],
    ["/api/v1/auth/employee/login", "POST"],
    ["/api/v1/partners/kitchen/orders", "GET"],
    ["/api/v1/partners/kitchen/orders/scheduled?limit=50&offset=50", "GET"],
    ["/api/v1/partners/kitchen/orders/555555555555555555555555/status", "PATCH"],
  ])("routes %s upstream without falling through to the local authority", async (path, method) => {
    const state = await proxyFixture(path, method);
    expect(state.next).not.toHaveBeenCalled(); expect(state.transport).toHaveBeenCalledTimes(1);
    expect(state.transport.mock.calls[0][0]).toMatchObject({ protocol: "https:", hostname: "central.example.test", path, method, headers: { authorization: "Bearer synthetic-individual-token", "x-piki-restaurant-id": "333333333333333333333333", "x-piki-surface": "partner", host: "central.example.test" } });
    expect(state.res.body).toBe('{"orders":[]}'); expect(state.res.headers["cache-control"]).toBe("private, no-store");
  });
  it.each([401, 403, 409, 428, 503])("preserves upstream rejection %s and its bytes without a success fallback", async status => {
    const payload = ` {"error":"CENTRAL_DENIAL_${status}"}\n`;
    const state = await proxyFixture("/api/v1/partners/kitchen/orders", "GET", status, payload);
    expect(state.res.statusCode).toBe(status); expect(state.res.body).toBe(payload); expect(state.next).not.toHaveBeenCalled();
  });
  it("rejects cross-site mutations before dispatching an upstream request", async () => {
    const state = await proxyFixture("/api/v1/auth/employee/login", "POST", 200, "", { origin: "https://other.example.test", "sec-fetch-site": "cross-site" });
    expect(state.res.statusCode).toBe(403); expect(state.transport).not.toHaveBeenCalled(); expect(state.next).not.toHaveBeenCalled();
  });
  it("fails closed on a real production HTTP stack when PIKI_API_URL is missing", async () => {
    vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("PIKI_API_URL", "");
    const app = express(); registerPikiApiProxy(app);
    const local = vi.fn((_req, res) => res.json({ unsafeLocalAuthority: true }));
    app.use("/api", local); app.get("/health", (_req, res) => res.json({ ok: true }));
    const server = createServer(app); await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    try {
      const address = server.address(); if (!address || typeof address === "string") throw new Error("No fixture port");
      for (const path of ["/api/trpc/auth.me", "/api/v1/partners/kitchen/orders", "/api/v1/realtime/events?surface=partner"]) {
        const response = await fetch(`http://127.0.0.1:${address.port}${path}`);
        expect(response.status).toBe(503); expect(await response.json()).toEqual({ error: "PIKI_API_NOT_CONFIGURED" });
      }
      expect(local).not.toHaveBeenCalled();
      expect((await fetch(`http://127.0.0.1:${address.port}/health`)).status).toBe(200);
    } finally { server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve())); }
  });
});
