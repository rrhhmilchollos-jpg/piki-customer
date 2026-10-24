import type { Express, NextFunction, Request, Response } from "express";
import { isTrustedAppOrigin } from "../originPolicy";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const NATIVE_ORIGINS = new Set(["capacitor://localhost", "ionic://localhost"]);

export function mutationOriginAllowed(input: {
  method: string;
  origin: string | string[] | undefined;
  fetchSite?: string;
}): boolean {
  if (!MUTATING_METHODS.has(input.method.toUpperCase())) return true;
  if (input.fetchSite?.toLowerCase() === "cross-site") return false;
  if (typeof input.origin !== "string") return false;
  return NATIVE_ORIGINS.has(input.origin) || isTrustedAppOrigin(input.origin);
}

export function registerCsrfProtection(app: Express) {
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (mutationOriginAllowed({
      method: req.method,
      origin: req.headers.origin,
      fetchSite: req.headers["sec-fetch-site"],
    })) {
      next();
      return;
    }
    res.status(403).json({ error: "CSRF_ORIGIN_REJECTED", message: "Origen no autorizado para esta operación." });
  });
}
