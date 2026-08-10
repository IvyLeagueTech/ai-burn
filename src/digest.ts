import type { Database } from "bun:sqlite";

export type DigestOptions = {
  days?: number;
  projectId?: string;
  operatorRateUsd?: number;
  /** @deprecated use operatorRateUsd */
  founderRateUsd?: number;
};

export type ProjectBurn = {
  projectId: string;
  label: string;
  chargedUsd: number;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  events: number;
  humanMinutes: number;
  sessions: number;
  unattributedEvents: number;
};

export type DigestReport = {
  since: string;
  until: string;
  totalChargedUsd: number;
  totalHumanMinutes: number;
  humanCostUsd: number;
  unattributedUsd: number;
  byProject: ProjectBurn[];
  byModel: { model: string; chargedUsd: number; events: number }[];
  byPlane: { plane: string; chargedUsd: number; events: number }[];
};

export function buildDigest(
  db: Database,
  opts: DigestOptions = {},
): DigestReport {
  const days = opts.days ?? 7;
  const until = new Date();
  const since = new Date(until.getTime() - days * 24 * 60 * 60 * 1000);
  const sinceIso = since.toISOString();
  const untilIso = until.toISOString();
  const rate =
    opts.operatorRateUsd ??
    opts.founderRateUsd ??
    Number(
      process.env.AI_BURN_OPERATOR_RATE_USD ??
        process.env.AI_BURN_FOUNDER_RATE_USD ??
        process.env.AI_BURN_FOUNDED_RATE_USD ??
        "175",
    );

  const projectFilter = opts.projectId;

  const usageRows = db
    .prepare(
      `SELECT
         u.project_id AS projectId,
         p.label AS label,
         SUM(u.charged_cents) / 100.0 AS chargedUsd,
         SUM(u.input_tokens) AS inputTokens,
         SUM(u.output_tokens) AS outputTokens,
         SUM(u.cache_read_tokens) AS cacheReadTokens,
         COUNT(*) AS events
       FROM usage_events u
       JOIN projects p ON p.id = u.project_id
       WHERE u.ts >= ? AND u.ts <= ?
         AND (? IS NULL OR u.project_id = ?)
       GROUP BY u.project_id
       ORDER BY chargedUsd DESC`,
    )
    .all(sinceIso, untilIso, projectFilter ?? null, projectFilter ?? null) as {
    projectId: string;
    label: string;
    chargedUsd: number;
    inputTokens: number;
    outputTokens: number;
    cacheReadTokens: number;
    events: number;
  }[];

  const sessionRows = db
    .prepare(
      `SELECT
         project_id AS projectId,
         COALESCE(SUM(human_minutes), 0) AS humanMinutes,
         COUNT(*) AS sessions
       FROM sessions
       WHERE started_at >= ? AND started_at <= ?
         AND (? IS NULL OR project_id = ?)
       GROUP BY project_id`,
    )
    .all(sinceIso, untilIso, projectFilter ?? null, projectFilter ?? null) as {
    projectId: string;
    humanMinutes: number;
    sessions: number;
  }[];

  const sessionByProject = new Map(
    sessionRows.map((r) => [r.projectId, r] as const),
  );

  const unattributedCount = db
    .prepare(
      `SELECT COUNT(*) AS c FROM usage_events
       WHERE ts >= ? AND ts <= ? AND project_id = 'unattributed'`,
    )
    .get(sinceIso, untilIso) as { c: number };

  const byProject: ProjectBurn[] = usageRows.map((r) => {
    const s = sessionByProject.get(r.projectId);
    return {
      projectId: r.projectId,
      label: r.label,
      chargedUsd: Number(r.chargedUsd ?? 0),
      inputTokens: Number(r.inputTokens ?? 0),
      outputTokens: Number(r.outputTokens ?? 0),
      cacheReadTokens: Number(r.cacheReadTokens ?? 0),
      events: Number(r.events ?? 0),
      humanMinutes: Number(s?.humanMinutes ?? 0),
      sessions: Number(s?.sessions ?? 0),
      unattributedEvents:
        r.projectId === "unattributed" ? Number(unattributedCount.c) : 0,
    };
  });

  // Include projects that only have human time (no usage yet)
  for (const s of sessionRows) {
    if (!byProject.some((p) => p.projectId === s.projectId)) {
      const label = (
        db
          .prepare(`SELECT label FROM projects WHERE id = ?`)
          .get(s.projectId) as { label: string } | null
      )?.label;
      byProject.push({
        projectId: s.projectId,
        label: label ?? s.projectId,
        chargedUsd: 0,
        inputTokens: 0,
        outputTokens: 0,
        cacheReadTokens: 0,
        events: 0,
        humanMinutes: Number(s.humanMinutes),
        sessions: Number(s.sessions),
        unattributedEvents: 0,
      });
    }
  }

  const byModel = db
    .prepare(
      `SELECT
         COALESCE(model, '(unknown)') AS model,
         SUM(charged_cents) / 100.0 AS chargedUsd,
         COUNT(*) AS events
       FROM usage_events
       WHERE ts >= ? AND ts <= ?
         AND (? IS NULL OR project_id = ?)
       GROUP BY model
       ORDER BY chargedUsd DESC
       LIMIT 20`,
    )
    .all(sinceIso, untilIso, projectFilter ?? null, projectFilter ?? null) as {
    model: string;
    chargedUsd: number;
    events: number;
  }[];

  const byPlane = db
    .prepare(
      `SELECT
         plane,
         SUM(charged_cents) / 100.0 AS chargedUsd,
         COUNT(*) AS events
       FROM usage_events
       WHERE ts >= ? AND ts <= ?
         AND (? IS NULL OR project_id = ?)
       GROUP BY plane
       ORDER BY chargedUsd DESC`,
    )
    .all(sinceIso, untilIso, projectFilter ?? null, projectFilter ?? null) as {
    plane: string;
    chargedUsd: number;
    events: number;
  }[];

  const totalChargedUsd = byProject.reduce((a, p) => a + p.chargedUsd, 0);
  const totalHumanMinutes = byProject.reduce((a, p) => a + p.humanMinutes, 0);
  const unattributedUsd =
    byProject.find((p) => p.projectId === "unattributed")?.chargedUsd ?? 0;

  return {
    since: sinceIso,
    until: untilIso,
    totalChargedUsd,
    totalHumanMinutes,
    humanCostUsd: (totalHumanMinutes / 60) * rate,
    unattributedUsd,
    byProject,
    byModel: byModel.map((m) => ({
      model: m.model,
      chargedUsd: Number(m.chargedUsd ?? 0),
      events: Number(m.events ?? 0),
    })),
    byPlane: byPlane.map((m) => ({
      plane: m.plane,
      chargedUsd: Number(m.chargedUsd ?? 0),
      events: Number(m.events ?? 0),
    })),
  };
}

export function formatDigestMarkdown(report: DigestReport): string {
  const lines: string[] = [];
  lines.push(`# AI burn digest`);
  lines.push("");
  lines.push(`Window: ${report.since.slice(0, 10)} → ${report.until.slice(0, 10)}`);
  lines.push("");
  lines.push(`- Token/API charged (on-demand $): **$${report.totalChargedUsd.toFixed(2)}**`);
  lines.push(
    `- Events: **${report.byProject.reduce((a, p) => a + p.events, 0)}** · Input tokens: **${report.byProject.reduce((a, p) => a + p.inputTokens, 0).toLocaleString()}** · Output: **${report.byProject.reduce((a, p) => a + p.outputTokens, 0).toLocaleString()}**`,
  );
  lines.push(
    `- Human time: **${report.totalHumanMinutes.toFixed(0)} min** (~$${report.humanCostUsd.toFixed(0)} loaded)`,
  );
  lines.push(
    `- Unattributed AI spend: **$${report.unattributedUsd.toFixed(2)}**`,
  );
  lines.push("");
  lines.push(`## By project`);
  lines.push("");
  lines.push(`| Project | AI $ | Human min | Events | Cache-read tokens |`);
  lines.push(`|---|---:|---:|---:|---:|`);
  for (const p of report.byProject) {
    lines.push(
      `| ${p.projectId} | ${p.chargedUsd.toFixed(2)} | ${p.humanMinutes.toFixed(0)} | ${p.events} | ${p.cacheReadTokens} |`,
    );
  }
  lines.push("");
  lines.push(`## By model`);
  lines.push("");
  lines.push(`| Model | AI $ | Events |`);
  lines.push(`|---|---:|---:|`);
  for (const m of report.byModel) {
    lines.push(
      `| ${m.model} | ${m.chargedUsd.toFixed(2)} | ${m.events} |`,
    );
  }
  lines.push("");
  lines.push(`## By plane`);
  lines.push("");
  lines.push(`| Plane | AI $ | Events |`);
  lines.push(`|---|---:|---:|`);
  for (const m of report.byPlane) {
    lines.push(
      `| ${m.plane} | ${m.chargedUsd.toFixed(2)} | ${m.events} |`,
    );
  }
  lines.push("");
  return lines.join("\n");
}
