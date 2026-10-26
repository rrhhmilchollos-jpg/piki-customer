import express from "express";
import fs from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("vite", () => ({ createServer: vi.fn() }));
vi.mock("../../vite.config", () => ({ default: {} }));

import { serveStatic } from "./vite";
import { registerStorageProxy } from "./storageProxy";

async function withHttpApp<T>(app: express.Express, run: (origin: string) => Promise<T>): Promise<T> {
  const server = createServer(app);
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  try {
    const { port } = server.address() as AddressInfo;
    return await run(`http://127.0.0.1:${port}`);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
}

afterEach(() => vi.restoreAllMocks());

describe("Express 5 production compatibility", () => {
  it("registers the SPA and storage routes without unnamed-wildcard errors", () => {
    vi.spyOn(fs, "existsSync").mockReturnValue(true);
    const app = express();
    expect(() => registerStorageProxy(app)).not.toThrow();
    expect(() => serveStatic(app)).not.toThrow();
  });

  it("serves the root and nested SPA routes with an HTML response", async () => {
    vi.spyOn(fs, "existsSync").mockReturnValue(true);
    vi.spyOn(fs.promises, "readFile").mockResolvedValue('<html><head><title>PIKI</title></head><body><div id="root"></div></body></html>');
    const app = express();
    serveStatic(app);
    await withHttpApp(app, async origin => {
      for (const route of ["/", "/checkout", "/partners/orders", "/riders/orders"]) {
        const response = await fetch(`${origin}${route}`);
        expect(response.status).toBe(200);
        expect(response.headers.get("content-type")).toContain("text/html");
        expect(await response.text()).toContain('id="root"');
      }
    });
  });

  it("retains an explicit 400 response for an empty storage image key", async () => {
    const app = express();
    registerStorageProxy(app);
    await withHttpApp(app, async origin => {
      const response = await fetch(`${origin}/manus-storage/`);
      expect(response.status).toBe(400);
      expect(await response.text()).toBe("Missing storage key");
    });
  });

  it("continues rejecting private documents and invalid image keys", async () => {
    const app = express();
    registerStorageProxy(app);
    await withHttpApp(app, async origin => {
      for (const key of ["riders/secret.pdf", "partners/tenant/private.pdf", "generated/secret.txt", "partners/tenant/%252e%252e.webp"]) {
        const response = await fetch(`${origin}/manus-storage/${key}`);
        expect(response.status).toBe(404);
        expect(await response.text()).toBe("Not found");
      }
    });
  });
});
