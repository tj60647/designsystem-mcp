/**
 * Design System MCP — DB-Backed Data Store
 *
 * Same interface as the original in-memory dataStore but persists to
 * Neon PostgreSQL. The bundled JSON files serve as seed data when a
 * user/design-system row has no data yet.
 *
 * Two stores:
 *
 *   Scoped (getScopedData / setScopedData / resetScopedData): each person's
 *   own design systems, in Postgres, reached by (userId, designSystemId).
 *
 *   Shared (getData / setData / resetData): the one design system that the
 *   MCP tools and the chat agent read. It has two modes:
 *
 *     Bundled (the default): loaded from src/data/ once at module
 *     initialisation; setData() replaces a data set and resetData() restores
 *     the originals.
 *
 *     Remote (DESIGN_SYSTEM_DATA_URL is set): the seven data sets are fetched
 *     from <url>/<type>.json, for example a design system's own published
 *     files, and fetched again once they are older than
 *     DESIGN_SYSTEM_DATA_TTL_SECONDS (default 60). The shared store is then
 *     read-only: setData() and resetData() refuse, and the bundled sample is
 *     never served in its place. Call ensureFresh() before reading; it throws
 *     when no data has ever been fetched. The scoped store is unaffected.
 */

import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { getDb } from "./db/client.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname  = dirname(__filename);

export type DataType = "tokens" | "components" | "themes" | "icons" | "changelog" | "deprecations" | "style-guide";

const DATA_TYPES: DataType[] = ["tokens", "components", "themes", "icons", "changelog", "deprecations", "style-guide"];

const ALLOWED_DATA_FILES = new Set([
  "tokens.json", "components.json", "themes.json", "icons.json",
  "changelog.json", "deprecations.json", "style-guide.json",
]);

function loadJson(filename: string): unknown {
  if (!ALLOWED_DATA_FILES.has(filename)) {
    throw new Error(`Disallowed data file: "${filename}"`);
  }
  return JSON.parse(readFileSync(join(__dirname, "data", filename), "utf-8"));
}

/** The remote data address, without a trailing slash, or null in bundled mode. */
export function remoteDataUrl(): string | null {
  const url = process.env.DESIGN_SYSTEM_DATA_URL?.trim();
  return url ? url.replace(/\/+$/, "") : null;
}

/** True when the shared store comes from DESIGN_SYSTEM_DATA_URL and cannot be replaced at runtime. */
export function isReadOnly(): boolean {
  return remoteDataUrl() !== null;
}

function ttlMs(): number {
  const seconds = Number(process.env.DESIGN_SYSTEM_DATA_TTL_SECONDS ?? 60);
  return (Number.isFinite(seconds) && seconds >= 0 ? seconds : 60) * 1000;
}

// The shared store: what the MCP tools and the chat agent read. Replaced by
// setData(), restored by resetData(), or, in remote mode, by each successful fetch.
const fallbackStore: Record<DataType, unknown> = remoteDataUrl()
  ? { tokens: null, components: null, themes: null, icons: null, changelog: null, deprecations: null, "style-guide": null }
  : {
      tokens:        loadJson("tokens.json"),
      components:    loadJson("components.json"),
      themes:        loadJson("themes.json"),
      icons:         loadJson("icons.json"),
      changelog:     loadJson("changelog.json"),
      deprecations:  loadJson("deprecations.json"),
      "style-guide": loadJson("style-guide.json"),
    };

let fetchedAt = 0;
let inFlight: Promise<void> | null = null;
let lastError: string | null = null;

async function fetchAll(base: string): Promise<void> {
  const entries = await Promise.all(DATA_TYPES.map(async (type) => {
    const res = await fetch(`${base}/${type}.json`, { headers: { accept: "application/json" } });
    if (!res.ok) throw new Error(`${type}.json: HTTP ${res.status}`);
    return [type, await res.json()] as const;
  }));
  // Replace all seven together, so a reader never sees two versions mixed.
  for (const [type, data] of entries) fallbackStore[type] = data;
  fetchedAt = Date.now();
  lastError = null;
}

/**
 * In remote mode, make sure the shared data is no older than the TTL. A failed
 * refresh keeps serving the last good copy; with no good copy yet, it throws.
 * In bundled mode it does nothing.
 */
export async function ensureFresh(): Promise<void> {
  const base = remoteDataUrl();
  if (!base) return;
  if (fetchedAt && Date.now() - fetchedAt < ttlMs()) return;
  inFlight ??= fetchAll(base)
    .catch((err: unknown) => {
      lastError = err instanceof Error ? err.message : String(err);
      console.error(`Design system data: could not fetch from ${base}: ${lastError}`);
      if (!fetchedAt) throw new Error(`Design system data unavailable from ${base}: ${lastError}`);
    })
    .finally(() => { inFlight = null; });
  await inFlight;
}

/** Where the shared data comes from, for /health. */
export function dataSource(): { mode: "bundled" | "remote"; url?: string; fetchedAt?: string | null; lastError?: string | null } {
  const url = remoteDataUrl();
  if (!url) return { mode: "bundled" };
  return { mode: "remote", url, fetchedAt: fetchedAt ? new Date(fetchedAt).toISOString() : null, lastError };
}

// ── Scoped (DB-backed) accessors ──────────────────────────────────────────

export async function getScopedData(
  userId: string,
  designSystemId: string,
  type: DataType,
): Promise<unknown> {
  const sql = getDb();
  const rows = await sql`
    SELECT data FROM design_system_data
    WHERE design_system_id = ${designSystemId}
      AND user_id           = ${userId}
      AND data_type         = ${type}
    LIMIT 1
  `;
  if (rows.length > 0) return rows[0].data;
  // Seed from bundled JSON on first read
  return loadJson(`${type}.json`);
}

export async function setScopedData(
  userId: string,
  designSystemId: string,
  type: DataType,
  data: unknown,
): Promise<void> {
  const sql = getDb();
  await sql`
    INSERT INTO design_system_data (design_system_id, user_id, data_type, data)
    VALUES (${designSystemId}, ${userId}, ${type}, ${JSON.stringify(data)})
    ON CONFLICT (design_system_id, user_id, data_type)
    DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()
  `;
}

export async function resetScopedData(
  userId: string,
  designSystemId: string,
  type?: DataType,
): Promise<void> {
  const sql = getDb();
  const types = type ? [type] : DATA_TYPES;
  for (const t of types) {
    const seed = loadJson(`${t}.json`);
    await sql`
      INSERT INTO design_system_data (design_system_id, user_id, data_type, data)
      VALUES (${designSystemId}, ${userId}, ${t}, ${JSON.stringify(seed)})
      ON CONFLICT (design_system_id, user_id, data_type)
      DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()
    `;
  }
}

// ── Shared store accessors ───────────────────────────────────────────────

/** Return the shared data for the given type. */
export function getData(type: DataType): unknown {
  return fallbackStore[type];
}

/** Replace the shared data for the given type. Refused in remote mode. */
export function setData(type: DataType, data: unknown): void {
  if (isReadOnly()) throw new Error("This design system is read-only: it is served from DESIGN_SYSTEM_DATA_URL.");
  fallbackStore[type] = data;
}

/**
 * Reset the shared data back to the bundled originals: one type, or all seven.
 * Refused in remote mode.
 */
export function resetData(type?: DataType): void {
  if (isReadOnly()) throw new Error("This design system is read-only: it is served from DESIGN_SYSTEM_DATA_URL.");
  if (type) {
    fallbackStore[type] = loadJson(`${type}.json`);
  } else {
    for (const t of DATA_TYPES) {
      fallbackStore[t] = loadJson(`${t}.json`);
    }
  }
}
