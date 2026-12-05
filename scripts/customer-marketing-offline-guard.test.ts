import { describe, expect, it } from "vitest";
import { lookup, resolve4 } from "node:dns";
import { createConnection, createServer } from "node:net";
import { readFileSync } from "node:fs";
import { createServer as createHttpServer } from "node:http";

describe("Customer offline guard: only owned ephemeral loopback fixtures", () => {
  it("resolves the literal loopback without enabling external DNS", async () => {
    const address = await new Promise<string>((resolve, reject) => lookup("127.0.0.1", (error, value) => error ? reject(error) : resolve(value)));
    expect(address).toBe("127.0.0.1");
    expect(() => lookup("example.invalid", () => undefined)).toThrow("node:dns.lookup blocked");
    expect(() => resolve4("example.invalid", () => undefined)).toThrow("node:dns.resolve4 blocked");
  });
  it("blocks external APIs, unowned loopback ports, wildcard binds and env reads", () => {
    expect(() => fetch("https://api.pikidelivery.com/ready")).toThrow("fetch blocked");
    expect(() => createConnection({ host: "127.0.0.1", port: 9 })).toThrow("node:net.createConnection blocked");
    expect(() => createServer().listen(0, "0.0.0.0")).toThrow("non-fixture Server.listen blocked");
    expect(() => readFileSync("fixture/.env")).toThrow(".env read blocked");
  });
  it("allows an owned port only while that fixture is alive", async () => {
    const server = createHttpServer((_request, response) => response.end("offline fixture"));
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    const port = (server.address() as { port: number }).port;
    const url = `http://127.0.0.1:${port}/`;
    try {
      expect(await (await fetch(url)).text()).toBe("offline fixture");
    } finally {
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
    expect(() => fetch(url)).toThrow("fetch blocked");
  });
});
