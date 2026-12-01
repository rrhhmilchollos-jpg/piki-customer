import type { Express, Request, Response } from "express";
import { Pool } from "pg";
import { calculateDeliveryQuote } from "./operationalCore";
import { PostgisOperationalRepository } from "./postgisOperationalRepository";

function number(value: unknown) {
  const parsed = typeof value === "string" || typeof value === "number" ? Number(value) : NaN;
  return Number.isFinite(parsed) ? parsed : null;
}

function sendUnavailable(response: Response) {
  response.status(503).json({ error: "PIKI_POSTGIS_NOT_CONFIGURED", message: "El motor operativo aún no está conectado a una base PostGIS PIKI identificada." });
}

export function registerPostgisOperationalRoutes(app: Express) {
  const connectionString = process.env.PIKI_POSTGIS_DATABASE_URL?.trim();
  if (!connectionString) {
    app.get("/api/v1/delivery/coverage", (_request, response) => sendUnavailable(response));
    app.get("/api/v1/delivery/quote", (_request, response) => sendUnavailable(response));
    app.get("/api/v1/delivery/health", (_request, response) => response.status(503).json({ enabled: false, reason: "PIKI_POSTGIS_DATABASE_URL_missing" }));
    return { enabled: false as const, close: async () => undefined };
  }

  const pool = new Pool({ connectionString, max: Number(process.env.PIKI_POSTGIS_POOL_MAX ?? 5), application_name: "piki-delivery-operational-core" });
  const repository = new PostgisOperationalRepository(pool);
  app.get("/api/v1/delivery/coverage", async (request: Request, response: Response) => {
    const latitude = number(request.query.latitude);
    const longitude = number(request.query.longitude);
    if (latitude == null || longitude == null || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      response.status(400).json({ error: "INVALID_COORDINATES" });
      return;
    }
    try {
      const snapshot = await repository.coverage({ latitude, longitude });
      response.json({ covered: Boolean(snapshot.zone && snapshot.rate), waitlist: !snapshot.zone, zone: snapshot.zone, restaurants: snapshot.restaurants });
    } catch (error) {
      console.error("[PostGIS] coverage failed", error);
      response.status(503).json({ error: "POSTGIS_UNAVAILABLE" });
    }
  });

  app.get("/api/v1/delivery/quote", async (request: Request, response: Response) => {
    const latitude = number(request.query.latitude);
    const longitude = number(request.query.longitude);
    const distanceKm = number(request.query.distanceKm);
    const subtotalCents = number(request.query.subtotalCents);
    if (latitude == null || longitude == null || distanceKm == null || subtotalCents == null || distanceKm < 0 || subtotalCents < 0) {
      response.status(400).json({ error: "INVALID_QUOTE_INPUT" });
      return;
    }
    try {
      const snapshot = await repository.coverage({ latitude, longitude });
      if (!snapshot.zone || !snapshot.rate) {
        response.status(422).json({ error: "OUT_OF_COVERAGE", waitlist: true });
        return;
      }
      response.json({ covered: true, zone: snapshot.zone, ...calculateDeliveryQuote(snapshot.rate, { distanceKm, subtotalCents, promotionCode: typeof request.query.promotionCode === "string" ? request.query.promotionCode : null }) });
    } catch (error) {
      console.error("[PostGIS] quote failed", error);
      response.status(503).json({ error: "POSTGIS_UNAVAILABLE" });
    }
  });

  app.get("/api/v1/delivery/health", async (_request, response) => {
    try { await pool.query("SELECT 1"); response.json({ enabled: true, store: "postgis" }); }
    catch { response.status(503).json({ enabled: false, reason: "POSTGIS_UNAVAILABLE" }); }
  });
  return { enabled: true as const, pool, repository, close: () => pool.end() };
}
