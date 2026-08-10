import type { Database } from "bun:sqlite";
import { buildDigest } from "../digest.ts";
import { buildProjection } from "../project.ts";
import { resolveDbPath } from "../db.ts";
import { userProjectsPath } from "../projects-config.ts";

export function dashboardPayload(db: Database, days: number) {
  const digest = buildDigest(db, { days });
  const projection = buildProjection(db, {
    lookbackDays: Math.min(days, 14),
    periodDays: 30,
  });

  const totals = db
    .prepare(
      `SELECT
         COUNT(*) AS events,
         COALESCE(SUM(input_tokens),0) AS inputTokens,
         COALESCE(SUM(output_tokens),0) AS outputTokens,
         COALESCE(SUM(cache_read_tokens),0) AS cacheReadTokens,
         COALESCE(SUM(cache_write_tokens),0) AS cacheWriteTokens,
         COALESCE(SUM(charged_cents),0)/100.0 AS chargedUsd
       FROM usage_events
       WHERE ts >= ?`,
    )
    .get(digest.since) as {
    events: number;
    inputTokens: number;
    outputTokens: number;
    cacheReadTokens: number;
    cacheWriteTokens: number;
    chargedUsd: number;
  };

  const byDay = db
    .prepare(
      `SELECT
         date(ts) AS day,
         COUNT(*) AS events,
         SUM(input_tokens)+SUM(output_tokens)+SUM(cache_read_tokens)+SUM(cache_write_tokens) AS tokens,
         SUM(charged_cents)/100.0 AS chargedUsd
       FROM usage_events
       WHERE ts >= ?
       GROUP BY date(ts)
       ORDER BY day`,
    )
    .all(digest.since) as {
    day: string;
    events: number;
    tokens: number;
    chargedUsd: number;
  }[];

  const sessions = db
    .prepare(
      `SELECT session_id, started_at, ended_at, project_id, work_item,
              human_minutes, outcome, notes
       FROM sessions
       ORDER BY started_at DESC
       LIMIT 20`,
    )
    .all() as Record<string, unknown>[];

  const unattributed = db
    .prepare(
      `SELECT COUNT(*) AS c FROM usage_events
       WHERE ts >= ? AND project_id = 'unattributed'`,
    )
    .get(digest.since) as { c: number };

  const totalTokens =
    Number(totals.inputTokens) +
    Number(totals.outputTokens) +
    Number(totals.cacheReadTokens) +
    Number(totals.cacheWriteTokens);

  return {
    meta: {
      dbPath: resolveDbPath(),
      projectsPath: userProjectsPath(),
      days,
      since: digest.since,
      until: digest.until,
    },
    kpis: {
      events: Number(totals.events),
      totalTokens,
      chargedUsd: Number(totals.chargedUsd),
      humanMinutes: digest.totalHumanMinutes,
      humanCostUsd: digest.humanCostUsd,
      unattributedEvents: Number(unattributed.c),
      unattributedPct:
        Number(totals.events) > 0
          ? (Number(unattributed.c) / Number(totals.events)) * 100
          : 0,
    },
    byDay,
    byModel: digest.byModel,
    byProject: digest.byProject,
    byPlane: digest.byPlane,
    projection,
    sessions,
  };
}
