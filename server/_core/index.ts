import "dotenv/config";
import express from "express";
import { createServer } from "http";
import net from "net";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { registerStorageProxy } from "./storageProxy";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import { registerStripeWebhook } from "../stripeWebhook";
import { registerCustomerRealtime } from "../realtimeHttp";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function allowedOrigins(request: express.Request) {
  const configured = (process.env.APP_ORIGINS ?? process.env.APP_URL ?? "")
    .split(",").map(origin => origin.trim().replace(/\/$/, "")).filter(Boolean);
  const defaults = process.env.NODE_ENV === "production"
    ? ["https://pikidelivery.com", "https://app.pikidelivery.com"]
    : ["http://localhost:3000", "http://127.0.0.1:3000"];
  const requestOrigin = `${request.protocol}://${request.get("host")}`.replace(/\/$/, "");
  return new Set([...defaults, ...configured, requestOrigin]);
}

function rejectCrossSiteMutations(request: express.Request, response: express.Response, next: express.NextFunction) {
  if (!MUTATING_METHODS.has(request.method)) return next();
  const origin = request.headers.origin;
  const fetchSite = request.headers["sec-fetch-site"];
  if (typeof origin === "string" && !allowedOrigins(request).has(origin.replace(/\/$/, ""))) {
    response.status(403).json({ error: "Origen no permitido" });
    return;
  }
  if (fetchSite === "cross-site" && !origin) {
    response.status(403).json({ error: "Solicitud cross-site no permitida" });
    return;
  }
  next();
}

function isPortAvailable(port: number): Promise<boolean> {
  return new Promise(resolve => {
    const server = net.createServer();
    server.listen(port, () => { server.close(() => resolve(true)); });
    server.on("error", () => resolve(false));
  });
}

async function findAvailablePort(startPort: number = 3000): Promise<number> {
  for (let port = startPort; port < startPort + 20; port++) if (await isPortAvailable(port)) return port;
  throw new Error(`No available port found starting from ${startPort}`);
}

async function startServer() {
  const app = express();
  app.disable("x-powered-by");
  app.use((_request, response, next) => {
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("X-Frame-Options", "DENY");
    response.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    next();
  });
  app.use(rejectCrossSiteMutations);
  const server = createServer(app);
  // Stripe needs the unmodified raw body for Stripe-Signature verification.
  app.use("/api/stripe/webhook", express.raw({ type: "application/json" }));
  registerStripeWebhook(app);
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  registerStorageProxy(app);
  registerOAuthRoutes(app);
  registerCustomerRealtime(app);
  app.get("/healthz", (_request, response) => response.json({ ok: true }));
  app.get("/readyz", async (_request, response) => {
    try {
      const { getDb } = await import("../db");
      if (!(await getDb())) return response.status(503).json({ ok: false, dependency: "database" });
      return response.json({ ok: true });
    } catch {
      return response.status(503).json({ ok: false, dependency: "database" });
    }
  });
  app.use("/api/trpc", createExpressMiddleware({ router: appRouter, createContext }));
  if (process.env.NODE_ENV === "development") await setupVite(app, server); else serveStatic(app);
  const preferredPort = parseInt(process.env.PORT || "3000");
  const port = await findAvailablePort(preferredPort);
  if (port !== preferredPort) console.log(`Port ${preferredPort} is busy, using port ${port} instead`);
  server.listen(port, () => console.log(`Server running on http://localhost:${port}/`));
}

startServer().catch(console.error);
