import express, { type Express } from "express";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createRouter, errorHandler } from "./routes.js";

// Builds the Express app. Kept separate from index.ts so tests can create an
// app instance (with its own fresh in-memory store) without binding a port.
export function createServer(): Express {
  const app = express();
  app.use(express.json());

  app.get("/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.use("/api", createRouter());

  // Serve the minimal frontend from web/ (resolved relative to this file so it
  // works whether run via tsx from src/ or compiled into dist/).
  const here = dirname(fileURLToPath(import.meta.url));
  app.use(express.static(join(here, "..", "..", "web")));

  // Error handler must be registered after all routes.
  app.use(errorHandler);

  return app;
}
