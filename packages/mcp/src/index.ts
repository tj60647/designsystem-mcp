/**
 * Design System MCP — Express HTTP Server
 * Author: Thomas J McLeish
 * License: MIT
 */

import "dotenv/config";
import express from "express";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import mcpRouter            from "./routes/mcp.js";
import dataRouter           from "./routes/data.js";
import agentRouter          from "./routes/agent.js";
import generateRouter       from "./routes/generate.js";
import chatRouter           from "./routes/chat.js";
import evalRouter           from "./routes/eval.js";
import designSystemsRouter  from "./routes/designSystems.js";
import { authMiddleware }   from "./middleware/auth.js";
import { initMetricsFromDb } from "./metrics.js";
import { dataSource, ensureFresh, isReadOnly } from "./dataStore.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname  = dirname(__filename);

const app = express();

app.use(express.json({ limit: "100kb" }));

app.use(express.static(join(__dirname, "../public")));

app.get("/demo", (_req, res) => { res.redirect("/demo.html"); });
// A deployment that serves one published design system (DESIGN_SYSTEM_DATA_URL)
// is an MCP server, not the demo: send visitors to its health and description.
app.get("/",     (_req, res) => { res.redirect(isReadOnly() ? "/health" : "/demo"); });
app.get("/eval", (_req, res) => { res.redirect("/eval.html"); });

app.get("/health", (_req, res) => {
  res.json({
    name: "Design System MCP",
    version: "0.4.0",
    status: "running",
    mcpEndpoint: "POST /mcp",
    data: dataSource(),
  });
});

// Auth middleware — attaches userId and designSystemId to req for all /api routes
app.use("/api", authMiddleware);

// ── Published design system data ─────────────────────────────────────────
// With DESIGN_SYSTEM_DATA_URL set, the shared design system (the one the MCP
// tools and the chat agent read) comes from its own published files. Every
// request that reads it first makes sure it is fresh, and the writes that
// would replace it are refused: the design system's own build is the only way
// to change it. A signed-in person's own design systems (a request carrying
// userId and designSystemId) live in Postgres and stay writable.
// ─────────────────────────────────────────────────────────────────────────
if (isReadOnly()) {
  const SHARED_WRITES = new Set(["/data", "/data/reset", "/generate-from-website"]);
  app.use("/api", (req, res, next) => {
    const scoped = Boolean(req.userId && req.designSystemId);
    const sharedWrite = req.method === "POST" && SHARED_WRITES.has(req.path)
      && (req.path === "/generate-from-website" || !scoped);
    if (sharedWrite) {
      res.status(403).json({ error: "This design system is read-only: it is served from its own published files." });
      return;
    }
    next();
  });
  app.use(["/mcp", "/api"], async (req, res, next) => {
    if (req.baseUrl === "/api" && req.path.startsWith("/design-systems")) { next(); return; }
    try {
      await ensureFresh();
      next();
    } catch (err) {
      res.status(503).json({ error: err instanceof Error ? err.message : "Design system data unavailable." });
    }
  });
}

// Route mounts
app.use(mcpRouter);
app.use("/api", dataRouter);
app.use(agentRouter);
app.use("/api", generateRouter);
app.use("/api", chatRouter);
app.use("/api", evalRouter);
app.use("/api", designSystemsRouter);

const isVercel = process.env.VERCEL === "1";

// Restore persisted metric counters from the DB so they survive process
// restarts.  Runs asynchronously and fails silently when DATABASE_URL is
// not configured (e.g. local dev without a DB).
void initMetricsFromDb();

if (!isVercel) {
  const PORT = process.env.PORT ?? "3000";
  app.listen(Number(PORT), () => {
    console.log(`\nDesign System MCP server running on http://localhost:${PORT}`);
  });
}

export default app;
