import type { Database } from "bun:sqlite";
import { fetchUsageEvents } from "./cursor/client.ts";
import { mapCursorEvent, upsertUsageEvent } from "./cursor/map.ts";
import { resolveCursorApiKey, keychainSetupHint } from "./secrets.ts";

export async function ingestCursor(
  db: Database,
  opts: { days?: number; dryRun?: boolean } = {},
): Promise<{
  fetched: number;
  inserted: number;
  skipped: number;
  unattributed: number;
}> {
  const apiKey = resolveCursorApiKey();
  if (!apiKey) {
    throw new Error(
      [
        "No Cursor API key in Keychain — and for personal plans you usually do not need one.",
        "Preferred path: export CSV from https://cursor.com/dashboard/usage then:",
        "  bun run src/cli.ts ingest csv ~/Downloads/usage-*.csv",
        "",
        "Team Admin API ingest is Enterprise-only. " + keychainSetupHint(),
      ].join("\n"),
    );
  }

  const days = opts.days ?? 7;
  const endMs = Date.now();
  const startMs = endMs - days * 24 * 60 * 60 * 1000;

  let events;
  try {
    events = await fetchUsageEvents({
      apiKey,
      startMs,
      endMs,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (message.includes("401") || message.includes("403") || message.includes("Team API")) {
      throw new Error(
        [
          message,
          "",
          "Personal / self-serve Cursor plans cannot use the Team Admin usage API.",
          "Use dashboard CSV instead:",
          "  1. Open https://cursor.com/dashboard/usage",
          "  2. Set date range → Export CSV",
          "  3. bun run src/cli.ts ingest csv ~/Downloads/<file>.csv",
        ].join("\n"),
      );
    }
    throw err;
  }

  let inserted = 0;
  let skipped = 0;
  let unattributed = 0;

  const run = db.transaction(() => {
    for (const ev of events) {
      const row = mapCursorEvent(db, ev);
      if (row.projectId === "unattributed") unattributed += 1;
      if (opts.dryRun) {
        skipped += 1;
        continue;
      }
      if (upsertUsageEvent(db, row)) inserted += 1;
      else skipped += 1;
    }
  });
  run();

  db.prepare(
    `INSERT INTO meta (key, value) VALUES ('last_cursor_ingest', ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
  ).run(new Date().toISOString());

  return {
    fetched: events.length,
    inserted: opts.dryRun ? 0 : inserted,
    skipped: opts.dryRun ? events.length : skipped,
    unattributed,
  };
}
