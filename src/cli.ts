#!/usr/bin/env bun
import { openDb, resolveDbPath, seedProjects } from "./db.ts";
import { buildDigest, formatDigestMarkdown } from "./digest.ts";
import { ingestCursorCsv } from "./ingest-csv.ts";
import { ingestCursor } from "./ingest.ts";
import { buildProjection } from "./project.ts";
import {
  ensureUserProjectsFromExample,
  installProfile,
  loadProjects,
  userProjectsPath,
} from "./projects-config.ts";
import { keychainSetupHint, resolveCursorApiKey } from "./secrets.ts";
import {
  attachConversation,
  endSession,
  mapConversation,
  startSession,
} from "./sessions.ts";
import type { SessionOutcome } from "./types.ts";

function usage(): string {
  return `ai-burn — time + token burn meter (human sessions, agent usage, $)

Usage:
  ai-burn init
  ai-burn status
  ai-burn projects list
  ai-burn projects install example|ilt
  ai-burn session start --project <id> [--work-item <ref>] [--conversation <id>] [--notes "..."]
  ai-burn session end [--session <id>] [--human-minutes <n>] [--outcome done|partial|abandoned] [--conversation <id>] [--notes "..."]
  ai-burn session attach --conversation <id> [--session <id>]
  ai-burn map --conversation <id> --project <id> [--work-item <ref>]
  ai-burn ingest cursor [--days <n>] [--dry-run]
  ai-burn ingest csv <path> [--dry-run] [--project <id>]
  ai-burn digest [--days <n>] [--project <id>] [--markdown]
  ai-burn project [--lookback <n>] [--period <n>] [--project <id>]

Personal plan (recommended):
  Export CSV from https://cursor.com/dashboard/usage → ingest csv

Config:
  Projects: ${userProjectsPath()}
  DB:       ${resolveDbPath()}
  Key:      optional; Team Admin API is Enterprise-only
`;
}

function flag(args: string[], name: string): string | undefined {
  const idx = args.indexOf(name);
  if (idx === -1) return undefined;
  return args[idx + 1];
}

function has(args: string[], name: string): boolean {
  return args.includes(name);
}

function requireFlag(args: string[], name: string): string {
  const v = flag(args, name);
  if (!v) throw new Error(`Missing required ${name}`);
  return v;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const cmd = args[0];
  if (!cmd || cmd === "-h" || cmd === "--help") {
    console.log(usage());
    return;
  }

  const tail = args.slice(1);
  const sub =
    tail[0] && !tail[0].startsWith("-") ? tail[0] : undefined;
  const rest = sub ? tail.slice(1) : tail;

  if (cmd === "projects") {
    if (sub === "list") {
      const path = userProjectsPath();
      console.log(
        JSON.stringify(
          { path, projects: loadProjects() },
          null,
          2,
        ),
      );
      return;
    }
    if (sub === "install") {
      const profile = rest[0];
      if (profile !== "example" && profile !== "ilt") {
        throw new Error("Usage: ai-burn projects install example|ilt");
      }
      const path = installProfile(profile);
      const db = openDb();
      seedProjects(db);
      console.log(JSON.stringify({ installed: profile, path }, null, 2));
      return;
    }
    throw new Error(`Unknown projects subcommand: ${sub ?? "(none)"}`);
  }

  const db = openDb();

  switch (cmd) {
    case "init": {
      const projectsPath = ensureUserProjectsFromExample();
      seedProjects(db);
      console.log(
        JSON.stringify(
          {
            db: resolveDbPath(),
            projectsPath,
            tip: "For ILT dogfood: bun run src/cli.ts projects install ilt",
          },
          null,
          2,
        ),
      );
      break;
    }
    case "status": {
      const projects = db
        .prepare(`SELECT COUNT(*) AS c FROM projects`)
        .get() as { c: number };
      const events = db
        .prepare(`SELECT COUNT(*) AS c FROM usage_events`)
        .get() as { c: number };
      const sessions = db
        .prepare(`SELECT COUNT(*) AS c FROM sessions`)
        .get() as { c: number };
      const open = db
        .prepare(`SELECT COUNT(*) AS c FROM sessions WHERE outcome = 'open'`)
        .get() as { c: number };
      const unattr = db
        .prepare(
          `SELECT COUNT(*) AS c FROM usage_events WHERE project_id = 'unattributed'`,
        )
        .get() as { c: number };
      const last = db
        .prepare(`SELECT value FROM meta WHERE key = 'last_cursor_ingest'`)
        .get() as { value: string } | null;
      const key = resolveCursorApiKey();
      console.log(
        JSON.stringify(
          {
            db: resolveDbPath(),
            projectsPath: userProjectsPath(),
            projects: projects.c,
            usageEvents: events.c,
            sessions: sessions.c,
            openSessions: open.c,
            unattributedEvents: unattr.c,
            lastCursorIngest: last?.value ?? null,
            cursorApiKeyConfigured: Boolean(key),
          },
          null,
          2,
        ),
      );
      if (!key) {
        console.error("\n" + keychainSetupHint());
      }
      break;
    }
    case "session": {
      if (sub === "start") {
        const result = startSession(db, {
          projectId: requireFlag(rest, "--project"),
          workItem: flag(rest, "--work-item"),
          conversationId: flag(rest, "--conversation"),
          notes: flag(rest, "--notes"),
        });
        console.log(JSON.stringify(result, null, 2));
        break;
      }
      if (sub === "end") {
        const outcome = flag(rest, "--outcome") as SessionOutcome | undefined;
        const human = flag(rest, "--human-minutes");
        const result = endSession(db, {
          sessionId: flag(rest, "--session"),
          humanMinutes: human != null ? Number(human) : undefined,
          outcome,
          notes: flag(rest, "--notes"),
          conversationId: flag(rest, "--conversation"),
        });
        console.log(JSON.stringify(result, null, 2));
        break;
      }
      if (sub === "attach") {
        attachConversation(db, {
          conversationId: requireFlag(rest, "--conversation"),
          sessionId: flag(rest, "--session"),
        });
        console.log(JSON.stringify({ ok: true }, null, 2));
        break;
      }
      throw new Error(`Unknown session subcommand: ${sub ?? "(none)"}`);
    }
    case "map": {
      mapConversation(db, {
        conversationId: requireFlag(rest, "--conversation"),
        projectId: requireFlag(rest, "--project"),
        workItem: flag(rest, "--work-item"),
        notes: flag(rest, "--notes"),
      });
      console.log(JSON.stringify({ ok: true }, null, 2));
      break;
    }
    case "ingest": {
      if (sub === "csv") {
        const file = rest[0] && !rest[0].startsWith("-") ? rest[0] : flag(rest, "--file");
        if (!file) {
          throw new Error(
            "Usage: ai-burn ingest csv <path-to-usage.csv> [--project <id>] [--dry-run]",
          );
        }
        const result = ingestCursorCsv(db, file, {
          dryRun: has(rest, "--dry-run"),
          defaultProject: flag(rest, "--project"),
        });
        console.log(JSON.stringify(result, null, 2));
        break;
      }
      if (sub !== "cursor") {
        throw new Error(
          `Unknown ingest source: ${sub ?? "(none)"} (try: cursor | csv)`,
        );
      }
      if (process.env.AI_BURN_ALLOW_ADMIN_INGEST !== "1") {
        throw new Error(
          [
            "Admin API ingest is gated (Enterprise Team Admin key required).",
            "Personal/Pro: use `ai-burn ingest csv <export.csv>` instead.",
            "Enterprise: set AI_BURN_ALLOW_ADMIN_INGEST=1 and retry.",
          ].join("\n"),
        );
      }
      const days = Number(flag(rest, "--days") ?? "7");
      const dryRun = has(rest, "--dry-run");
      const result = await ingestCursor(db, { days, dryRun });
      console.log(JSON.stringify(result, null, 2));
      break;
    }
    case "digest": {
      const days = Number(flag(rest, "--days") ?? "7");
      const projectId = flag(rest, "--project");
      const report = buildDigest(db, { days, projectId });
      if (has(rest, "--markdown") || has(rest, "-md")) {
        console.log(formatDigestMarkdown(report));
      } else {
        console.log(JSON.stringify(report, null, 2));
      }
      break;
    }
    case "project": {
      const report = buildProjection(db, {
        lookbackDays: Number(flag(rest, "--lookback") ?? "14"),
        periodDays: Number(flag(rest, "--period") ?? "30"),
        projectId: flag(rest, "--project"),
      });
      console.log(JSON.stringify(report, null, 2));
      break;
    }
    default:
      throw new Error(`Unknown command: ${cmd}\n\n${usage()}`);
  }
}

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error(message);
  process.exit(1);
});
