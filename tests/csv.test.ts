import { describe, expect, test, beforeEach, afterEach } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openDb } from "../src/db.ts";
import { ingestCursorCsv } from "../src/ingest-csv.ts";

let dir: string;
let db: Database;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "ai-burn-csv-"));
  const projectsPath = join(dir, "projects.json");
  writeFileSync(
    projectsPath,
    JSON.stringify([
      { id: "unattributed", tier: "ops", label: "Unattributed" },
      { id: "app-a", tier: "P0", label: "App A" },
    ]),
  );
  process.env.AI_BURN_PROJECTS_PATH = projectsPath;
  process.env.AI_BURN_DB_PATH = join(dir, "test.sqlite");
  db = openDb(join(dir, "test.sqlite"));
});

afterEach(() => {
  db.close();
  delete process.env.AI_BURN_PROJECTS_PATH;
  delete process.env.AI_BURN_DB_PATH;
  rmSync(dir, { recursive: true, force: true });
});

describe("csv ingest", () => {
  test("imports included + on-demand rows", () => {
    const result = ingestCursorCsv(
      db,
      join(import.meta.dir, "../fixtures/sample-usage.csv"),
      { defaultProject: "app-a" },
    );
    expect(result.fetched).toBe(3);
    expect(result.inserted).toBe(3);
    expect(result.includedRows).toBe(2);
    expect(result.onDemandRows).toBe(1);

    const sum = db
      .prepare(`SELECT SUM(charged_cents) AS c FROM usage_events`)
      .get() as { c: number };
    expect(Number(sum.c)).toBeCloseTo(25, 5);
  });
});
