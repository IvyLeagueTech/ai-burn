import type { Database } from "bun:sqlite";

export type ProjectionOptions = {
  lookbackDays?: number;
  periodDays?: number;
  projectId?: string;
};

export type ProjectionReport = {
  lookbackDays: number;
  periodDays: number;
  dailyAvgUsd: number;
  projectedPeriodUsd: number;
  remainingDaysInPeriod: number;
  projectedRemainingUsd: number;
  byProject: {
    projectId: string;
    dailyAvgUsd: number;
    projectedPeriodUsd: number;
  }[];
};

/** Trailing average × remaining days (simple ops projection, not a forecast model). */
export function buildProjection(
  db: Database,
  opts: ProjectionOptions = {},
): ProjectionReport {
  const lookbackDays = opts.lookbackDays ?? 14;
  const periodDays = opts.periodDays ?? 30;
  const until = new Date();
  const since = new Date(until.getTime() - lookbackDays * 24 * 60 * 60 * 1000);
  const dayOfMonth = until.getUTCDate();
  const remainingDaysInPeriod = Math.max(periodDays - dayOfMonth + 1, 0);

  const rows = db
    .prepare(
      `SELECT
         project_id AS projectId,
         SUM(charged_cents) / 100.0 AS chargedUsd
       FROM usage_events
       WHERE ts >= ? AND ts <= ?
         AND (? IS NULL OR project_id = ?)
       GROUP BY project_id`,
    )
    .all(
      since.toISOString(),
      until.toISOString(),
      opts.projectId ?? null,
      opts.projectId ?? null,
    ) as { projectId: string; chargedUsd: number }[];

  const byProject = rows.map((r) => {
    const charged = Number(r.chargedUsd ?? 0);
    const dailyAvgUsd = charged / lookbackDays;
    return {
      projectId: r.projectId,
      dailyAvgUsd,
      projectedPeriodUsd: dailyAvgUsd * periodDays,
    };
  });

  const totalCharged = byProject.reduce((a, p) => a + p.dailyAvgUsd * lookbackDays, 0);
  const dailyAvgUsd = totalCharged / lookbackDays;

  return {
    lookbackDays,
    periodDays,
    dailyAvgUsd,
    projectedPeriodUsd: dailyAvgUsd * periodDays,
    remainingDaysInPeriod,
    projectedRemainingUsd: dailyAvgUsd * remainingDaysInPeriod,
    byProject: byProject.sort((a, b) => b.projectedPeriodUsd - a.projectedPeriodUsd),
  };
}
