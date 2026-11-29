import type { Express } from "express";
import { seoHttpHandler } from "../seo/http.js";
import { isSeoPath } from "../seo/routing.js";

export function registerSeoRoutes(app: Express) {
  app.use((req, res, next) => {
    if (!isSeoPath(req.originalUrl)) return next();
    // Pathless middleware leaves req.url unmodified. The same parser is used
    // for original public paths and Vercel's rewritten internal paths.
    void seoHttpHandler(req, res).catch(next);
  });
}
