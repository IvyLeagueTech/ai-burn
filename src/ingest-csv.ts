import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Database } from "bun:sqlite";
import { upsertUsageEvent, type MappedUsageRow } from "./cursor/map.ts";

type CsvRow = Record<string, string>;

/** Flexible ingest for Cursor dashboard Usage CSV (personal / self-serve plans). */
export function ingestCursorCsv(
  db: Database,
  filePath: string,
  opts: { dryRun?: boolean; defaultProject?: string } = {},
): {
  fetched: number;
  inserted: number;
  skipped: number;
  unattributed: number;
  includedRows: number;
  onDemandRows: number;
} {
  const text = readFileSync(filePath, "utf8");
  const rows = parseCsv(text);
  if (rows.length === 0) {
    throw new Error(`No data rows in CSV: ${filePath}`);
  }

  let inserted = 0;
  let skipped = 0;
  let unattributed = 0;
  let includedRows = 0;
  let onDemandRows = 0;

  const run = db.transaction(() => {
    for (const raw of rows) {
      const mapped = mapCsvRow(db, raw, opts.defaultProject);
      if (!mapped) {
        skipped += 1;
        continue;
      }
      if (mapped.chargedCents > 0) onDemandRows += 1;
      else includedRows += 1;
      if (mapped.projectId === "unattributed") unattributed += 1;
      if (opts.dryRun) {
        skipped += 1;
        continue;
      }
      if (upsertUsageEvent(db, mapped)) inserted += 1;
      else skipped += 1;
    }
  });
  run();

  db.prepare(
    `INSERT INTO meta (key, value) VALUES ('last_cursor_csv_ingest', ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
  ).run(new Date().toISOString());

  return {
    fetched: rows.length,
    inserted: opts.dryRun ? 0 : inserted,
    skipped,
    unattributed,
    includedRows,
    onDemandRows,
  };
}

function mapCsvRow(
  db: Database,
  raw: CsvRow,
  defaultProject?: string,
): MappedUsageRow | null {
  const get = (...aliases: string[]): string => {
    const keys = Object.keys(raw);
    for (const alias of aliases) {
      const hit = keys.find(
        (k) => normalizeHeader(k) === normalizeHeader(alias),
      );
      if (hit && raw[hit]?.trim()) return raw[hit]!.trim();
    }
    return "";
  };

  const tsRaw =
    get(
      "datetime_local",
      "datetime",
      "timestamp",
      "timestamp_ms",
      "date",
      "time",
      "created_at",
    ) || "";
  const ts = parseTimestamp(tsRaw);
  if (!ts) return null;

  const model = get("model", "model_name") || null;
  const kind = get("kind", "type", "billing_type", "usage_type") || null;
  const conversationId =
    get("conversation_id", "conversationId", "chat_id", "composer_id") || null;
  const cloudAgentId = get("cloud_agent_id", "Cloud Agent ID") || "";
  const automationId = get("automation_id", "Automation ID") || "";

  // Cursor dashboard export (2026):
  //   Input (w/ Cache Write)  ≈ cache write tokens
  //   Input (w/o Cache Write) ≈ billable/new input tokens
  //   Cache Read / Output Tokens
  const inputTokens = num(
    get(
      "input_(w/o_cache_write)",
      "input_(w/o cache write)",
      "input_tokens",
      "inputTokens",
      "prompt_tokens",
      "tokens_input",
      "Input (w/o Cache Write)",
    ),
  );
  const outputTokens = num(
    get(
      "output_tokens",
      "outputTokens",
      "completion_tokens",
      "tokens_output",
      "Output Tokens",
    ),
  );
  const cacheReadTokens = num(
    get("cache_read_tokens", "cacheReadTokens", "cache_read", "Cache Read"),
  );
  const cacheWriteTokens = num(
    get(
      "input_(w/_cache_write)",
      "input_(w/ cache write)",
      "cache_write_tokens",
      "cacheWriteTokens",
      "cache_write",
      "Input (w/ Cache Write)",
    ),
  );

  const costRaw = get(
    "cost",
    "charged_cents",
    "chargedCents",
    "value_cents",
    "price",
    "Cost",
  );
  const { chargedCents, included } = parseCost(costRaw);

  let projectId = defaultProject ?? "unattributed";
  let workItem: string | null = null;
  if (conversationId) {
    const mapped = db
      .prepare(
        `SELECT project_id, work_item FROM conversation_map WHERE conversation_id = ?`,
      )
      .get(conversationId) as
      | { project_id: string; work_item: string | null }
      | null;
    if (mapped) {
      projectId = mapped.project_id;
      workItem = mapped.work_item;
    }
  }

  const plane: MappedUsageRow["plane"] = automationId
    ? "automation"
    : cloudAgentId
      ? "cloud"
      : /cloud|headless|background/i.test(kind ?? "") ||
          get("is_headless", "isHeadless").toLowerCase() === "true"
        ? "cloud"
        : "ide";

  const hash = createHash("sha256")
    .update(
      [
        ts,
        model ?? "",
        conversationId ?? "",
        cloudAgentId,
        automationId,
        String(inputTokens),
        String(outputTokens),
        String(cacheReadTokens),
        String(cacheWriteTokens),
        String(chargedCents),
        kind ?? "",
      ].join("|"),
    )
    .digest("hex")
    .slice(0, 24);

  return {
    eventId: `csv_${hash}`,
    ts,
    plane,
    projectId,
    conversationId: conversationId || cloudAgentId || null,
    workItem,
    actorType: automationId
      ? "automation"
      : cloudAgentId
        ? "service_account"
        : "user",
    actorId:
      get("owning_user", "user", "email") ||
      automationId ||
      cloudAgentId ||
      null,
    model,
    inputTokens,
    outputTokens,
    cacheReadTokens,
    cacheWriteTokens,
    chargedCents,
    cursorTokenFeeCents: 0,
    kind: included ? `${kind ?? "usage"}|included` : kind,
    hostingType: null,
    sourceRef: "cursor:usage-csv",
  };
}

function parseCost(raw: string): { chargedCents: number; included: boolean } {
  if (!raw) return { chargedCents: 0, included: true };
  const lower = raw.toLowerCase().trim();
  if (lower === "included" || lower === "—" || lower === "-" || lower === "n/a") {
    return { chargedCents: 0, included: true };
  }
  // "$0.12" or "0.12" dollars, or "12" as cents if integer-looking with no dot
  const cleaned = lower.replace(/[$,]/g, "").trim();
  if (!cleaned) return { chargedCents: 0, included: true };
  const n = Number(cleaned);
  if (!Number.isFinite(n)) return { chargedCents: 0, included: true };
  if (cleaned.includes(".") || lower.includes("$")) {
    return { chargedCents: n * 100, included: n === 0 };
  }
  // bare integer: treat as cents if >= 1 and no dollar sign was present... ambiguous.
  // Prefer dollars when value looks like money under 1000 without decimal? Safer: dollars.
  return { chargedCents: n * 100, included: n === 0 };
}

function parseTimestamp(raw: string): string | null {
  if (!raw) return null;
  if (/^\d{13}$/.test(raw)) return new Date(Number(raw)).toISOString();
  if (/^\d{10}$/.test(raw)) return new Date(Number(raw) * 1000).toISOString();
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

function num(raw: string): number {
  if (!raw) return 0;
  const n = Number(raw.replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
}

function normalizeHeader(h: string): string {
  return h.trim().toLowerCase().replace(/[\s-]+/g, "_");
}

function parseCsv(text: string): CsvRow[] {
  const lines = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const headers = splitCsvLine(lines[0]!);
  const out: CsvRow[] = [];
  for (const line of lines.slice(1)) {
    const cells = splitCsvLine(line);
    const row: CsvRow = {};
    headers.forEach((h, i) => {
      row[h] = cells[i] ?? "";
    });
    out.push(row);
  }
  return out;
}

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      cells.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  cells.push(cur);
  return cells;
}
