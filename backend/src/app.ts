import * as path from "path";
import cors from "cors";
import express, { type ErrorRequestHandler, type Express } from "express";
import type { AppDeps } from "./deps";
import { HttpError } from "./errors";
import { log } from "./log";
import { adminRoutes } from "./routes/admin";
import { healthRoutes } from "./routes/health";
import { invoicesRoutes } from "./routes/invoices";
import { merchantsRoutes } from "./routes/merchants";
import { payRoutes } from "./routes/pay";
import { pricesRoutes } from "./routes/prices";
import { quoteRoutes } from "./routes/quote";
import { txRoutes } from "./routes/tx";

/** backend/public from both src/ (tsx) and dist/ (node). */
export const PUBLIC_DIR = path.join(__dirname, "..", "public");

/** Exact path segment, so a future /payments route gets the strict policy. */
export const isPay = (p: string) => p === "/pay" || p.startsWith("/pay/");

export function createApp(d: AppDeps): Express {
  const app = express();
  app.disable("x-powered-by");

  // One info line per request: method, path without query, status, duration. No headers.
  app.use((req, res, next) => {
    const started = Date.now();
    res.on("finish", () =>
      log.info("request", { method: req.method, path: req.path, status: res.statusCode, durationMs: Date.now() - started }),
    );
    next();
  });

  // CORS (design §7.7): /pay is open to any origin (wallets), everything else is allow-listed.
  const allowList = new Set(d.config.corsOrigins);
  const open = cors({ origin: "*", methods: ["GET", "POST", "OPTIONS"], allowedHeaders: ["Content-Type"], maxAge: 86400 });
  const strict = cors({
    origin: (o, cb) => cb(null, !o || allowList.has(o)),
    methods: ["GET", "POST", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  });
  app.use((req, res, next) => (isPay(req.path) ? open : strict)(req, res, next));

  app.use(express.json({ limit: "16kb" }));
  app.use("/static", express.static(PUBLIC_DIR, { fallthrough: true, index: false }));

  for (const routes of [healthRoutes, pricesRoutes, quoteRoutes, merchantsRoutes, invoicesRoutes, payRoutes, txRoutes, adminRoutes]) {
    app.use(routes(d));
  }

  app.use((_req, _res, next) => next(new HttpError(404, "NotFound", "Route not found")));

  const onError: ErrorRequestHandler = (err, req, res, _next) => {
    const send = (status: number, code: string, message: string) => res.status(status).json({ error: { code, message } });
    if (err instanceof HttpError) {
      (err.status >= 500 ? log.error : log.info)("http error", { path: req.path, status: err.status, code: err.code });
      return send(err.status, err.code, err.message);
    }
    const type = (err as { type?: unknown })?.type;
    if (typeof type === "string") {
      log.info("body rejected", { path: req.path, type });
      if (type === "entity.parse.failed") return send(400, "InvalidJson", "Request body is not valid JSON");
      if (type === "entity.too.large") return send(400, "PayloadTooLarge", "Request body exceeds 16 kB");
      return send(400, "InvalidBody", "Request body could not be read");
    }
    log.error("unhandled error", { path: req.path, stack: (err as Error)?.stack });
    return send(500, "InternalError", "Unexpected server error");
  };
  app.use(onError);
  return app;
}
