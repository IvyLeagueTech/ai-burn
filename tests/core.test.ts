import { describe, expect, test, beforeEach, afterEach } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openDb } from "../src/db.ts";
import { buildDigest } from "../src/digest.ts";
import { mapCursorEvent, upsertUsageEvent } from "../src/cursor/map.ts";
import {
  endSession,
  mapConversation,
  startSession,
} from "../src/sessions.ts";
import type { CursorUsageEvent } from "../src/cursor/client.ts";

let dir: string;
let dbPath: string;
let db: Database;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "ai-burn-"));
  dbPath = join(dir, "test.sqlite");
  const projectsPath = join(dir, "projects.json");
  writeFileSync(
    projectsPath,
    JSON.stringify(
      [
        { id: "unattributed", tier: "ops", label: "Unattributed" },
        { id: "app-a", tier: "P0", label: "App A" },
        { id: "app-b", tier: "P1", label: "App B" },
      ],
      null,
      2,
    ),
  );
  process.env.AI_BURN_PROJECTS_PATH = projectsPath;
  process.env.AI_BURN_DB_PATH = dbPath;
  db = openDb(dbPath);
});

afterEach(() => {
  db.close();
  delete process.env.AI_BURN_PROJECTS_PATH;
  delete process.env.AI_BURN_DB_PATH;
  rmSync(dir, { recursive: true, force: true });
});

describe("sessions + attribution", () => {
  test("start/end session records human minutes", () => {
    const { sessionId } = startSession(db, {
      projectId: "app-a",
      workItem: "TASK-1",
      conversationId: "conv_abc",
    });
    endSession(db, {
      sessionId,
      humanMinutes: 30,
      outcome: "done",
    });
    const row = db
      .prepare(`SELECT human_minutes, outcome FROM sessions WHERE session_id = ?`)
      .get(sessionId) as { human_minutes: number; outcome: string };
    expect(row.human_minutes).toBe(30);
    expect(row.outcome).toBe("done");
  });

  test("map reattributes unattributed usage events", () => {
    const ev: CursorUsageEvent = {
      timestamp: String(Date.now()),
      conversationId: "conv_xyz",
      model: "gpt-test",
      chargedCents: 12.5,
      tokenUsage: {
        inputTokens: 100,
        outputTokens: 50,
        cacheReadTokens: 10,
        cacheWriteTokens: 0,
      },
      userEmail: "dev@example.com",
    };
    const mapped = mapCursorEvent(db, ev);
    expect(mapped.projectId).toBe("unattributed");
    upsertUsageEvent(db, mapped);

    mapConversation(db, {
      conversationId: "conv_xyz",
      projectId: "app-b",
      workItem: "demo",
    });

    const row = db
      .prepare(
        `SELECT project_id, work_item FROM usage_events WHERE conversation_id = ?`,
      )
      .get("conv_xyz") as { project_id: string; work_item: string };
    expect(row.project_id).toBe("app-b");
    expect(row.work_item).toBe("demo");
  });
});

describe("digest", () => {
  test("sums charged cents and human minutes", () => {
    startSession(db, { projectId: "app-a", conversationId: "c1" });
    endSession(db, { humanMinutes: 60, outcome: "done" });

    const ev: CursorUsageEvent = {
      timestamp: String(Date.now()),
      conversationId: "c1",
      model: "composer-test",
      chargedCents: 200,
      tokenUsage: { inputTokens: 1, outputTokens: 1 },
      userEmail: "dev@example.com",
    };
    upsertUsageEvent(db, mapCursorEvent(db, ev));

    const report = buildDigest(db, { days: 1, operatorRateUsd: 120 });
    expect(report.totalChargedUsd).toBeCloseTo(2, 5);
    expect(report.totalHumanMinutes).toBe(60);
    expect(report.humanCostUsd).toBe(120);
    expect(report.byProject[0]?.projectId).toBe("app-a");
  });
});
