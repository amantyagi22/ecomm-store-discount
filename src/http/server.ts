import express, { type Express } from "express";

// Builds the Express app. Kept separate from index.ts so tests can create an
// app instance without binding a port. Routes are mounted in a later step.
export function createServer(): Express {
  const app = express();
  app.use(express.json());

  app.get("/health", (_req, res) => {
    res.json({ ok: true });
  });

  return app;
}
