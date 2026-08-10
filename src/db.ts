import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { Database } from "bun:sqlite";
import { loadProjects } from "./projects-config.ts";

const DEFAULT_DB = join(homedir(), ".local/share/ai-burn/ai-burn.sqlite");

export function resolveDbPath(override?: string): string {
  return (
    override ??
    process.env.AI_BURN_DB_PATH ??
    DEFAULT_DB
  );
}

export function openDb(path = resolveDbPath()): Database {
  mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path, { create: true });
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  migrate(db);
  return db;
}

function migrate(db: Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      tier TEXT NOT NULL,
      label TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS price_table (
      model TEXT NOT NULL,
      effective_from TEXT NOT NULL,
      input_per_m_usd REAL NOT NULL,
      output_per_m_usd REAL NOT NULL,
      cache_read_per_m_usd REAL NOT NULL DEFAULT 0,
      cache_write_per_m_usd REAL NOT NULL DEFAULT 0,
      notes TEXT,
      PRIMARY KEY (model, effective_from)
    );

    CREATE TABLE IF NOT EXISTS conversation_map (
      conversation_id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id),
      work_item TEXT,
      mapped_at TEXT NOT NULL,
      notes TEXT
    );

    CREATE TABLE IF NOT EXISTS sessions (
      session_id TEXT PRIMARY KEY,
      started_at TEXT NOT NULL,
      ended_at TEXT,
      project_id TEXT NOT NULL REFERENCES projects(id),
      work_item TEXT,
      human_minutes REAL,
      conversation_ids_json TEXT NOT NULL DEFAULT '[]',
      outcome TEXT NOT NULL DEFAULT 'open',
      notes TEXT
    );

    CREATE TABLE IF NOT EXISTS usage_events (
      event_id TEXT PRIMARY KEY,
      ts TEXT NOT NULL,
      plane TEXT NOT NULL,
      project_id TEXT NOT NULL REFERENCES projects(id),
      conversation_id TEXT,
      work_item TEXT,
      actor_type TEXT NOT NULL,
      actor_id TEXT,
      model TEXT,
      input_tokens INTEGER NOT NULL DEFAULT 0,
      output_tokens INTEGER NOT NULL DEFAULT 0,
      cache_read_tokens INTEGER NOT NULL DEFAULT 0,
      cache_write_tokens INTEGER NOT NULL DEFAULT 0,
      charged_cents REAL NOT NULL DEFAULT 0,
      cursor_token_fee_cents REAL NOT NULL DEFAULT 0,
      kind TEXT,
      hosting_type TEXT,
      source_ref TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_usage_ts ON usage_events(ts);
    CREATE INDEX IF NOT EXISTS idx_usage_project ON usage_events(project_id);
    CREATE INDEX IF NOT EXISTS idx_usage_conversation ON usage_events(conversation_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_project ON sessions(project_id);
  `);

  ensureColumn(
    db,
    "usage_events",
    "value_cents",
    "REAL NOT NULL DEFAULT 0",
  );

  seedProjects(db);

  db.prepare(
    `INSERT OR IGNORE INTO meta (key, value) VALUES ('schema_version', '2')`,
  ).run();
}

function ensureColumn(
  db: Database,
  table: string,
  column: string,
  ddl: string,
): void {
  const allowedTables = new Set(["usage_events", "sessions", "projects", "meta"]);
  const allowedColumns = new Set([
    "value_cents",
    "human_minutes",
    "work_item",
    "notes",
    "conversation_ids_json",
    "outcome",
  ]);
  const allowedDdl = /^[A-Z0-9_ (),]+$/i;
  if (!allowedTables.has(table) || !allowedColumns.has(column) || !allowedDdl.test(ddl)) {
    throw new Error(`Refusing unsafe schema change: ${table}.${column}`);
  }
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as {
    name: string;
  }[];
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${ddl}`);
  }
}

export function seedProjects(db: Database): void {
  const seed = db.prepare(
    `INSERT INTO projects (id, tier, label) VALUES (?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       tier = excluded.tier,
       label = excluded.label`,
  );
  for (const p of loadProjects()) {
    seed.run(p.id, p.tier, p.label);
  }
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
}
