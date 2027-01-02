import express, { type NextFunction, type Request, type Response } from "express";
import type pg from "pg";
import { merchantsRouter } from "./routes/merchants.js";

// Builds the Express app. It takes its dependencies (the DB pool) as arguments
// instead of importing globals, so tests can pass in a test database.
export function createApp(deps: { db: pg.Pool }) {
  const app = express();
  app.use(express.json());

  // Health check: the load balancer (Phase 2) will call this to decide if this server is alive.
  app.get("/health", async (_req, res) => {
    await deps.db.query("SELECT 1");
    res.json({ status: "ok" });
  });

app.use("/v1/merchants", merchantsRouter(deps));

  // Unknown routes
  app.use((_req, res) => {
    res.status(404).json({ error: { code: "not_found", message: "Route not found" } });
  });

  // Last-resort error handler: never leak stack traces to API clients.
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error(err);
    res.status(500).json({ error: { code: "internal_error", message: "Something went wrong" } });
  });

  return app;
}
