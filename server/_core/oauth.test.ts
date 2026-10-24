import { describe, expect, it, vi } from "vitest";
import type { Express } from "express";
import { registerOAuthRoutes } from "./oauth";

describe("ruta de retorno OAuth", () => {
  it("registra GET /api/oauth/callback para la URI pública del cliente", () => {
    const get = vi.fn();
    registerOAuthRoutes({ get } as unknown as Express);
    expect(get).toHaveBeenCalledTimes(1);
    expect(get.mock.calls[0]?.[0]).toBe("/api/oauth/callback");
  });
});
