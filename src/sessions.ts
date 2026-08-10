import type { Database } from "bun:sqlite";
import { newId, nowIso } from "./db.ts";
import type { SessionOutcome } from "./types.ts";

export function startSession(
  db: Database,
  opts: {
    projectId: string;
    workItem?: string;
    conversationId?: string;
    notes?: string;
  },
): { sessionId: string } {
  assertProject(db, opts.projectId);
  const sessionId = newId("ses");
  const conversationIds = opts.conversationId ? [opts.conversationId] : [];

  db.prepare(
    `INSERT INTO sessions (
      session_id, started_at, ended_at, project_id, work_item,
      human_minutes, conversation_ids_json, outcome, notes
    ) VALUES (?, ?, NULL, ?, ?, NULL, ?, 'open', ?)`,
  ).run(
    sessionId,
    nowIso(),
    opts.projectId,
    opts.workItem ?? null,
    JSON.stringify(conversationIds),
    opts.notes ?? null,
  );

  if (opts.conversationId) {
    mapConversation(db, {
      conversationId: opts.conversationId,
      projectId: opts.projectId,
      workItem: opts.workItem,
    });
  }

  return { sessionId };
}

export function endSession(
  db: Database,
  opts: {
    sessionId?: string;
    humanMinutes?: number;
    outcome?: SessionOutcome;
    notes?: string;
    conversationId?: string;
  },
): { sessionId: string } {
  const row = opts.sessionId
    ? (db
        .prepare(`SELECT * FROM sessions WHERE session_id = ?`)
        .get(opts.sessionId) as SessionRow | null)
    : (db
        .prepare(
          `SELECT * FROM sessions WHERE outcome = 'open' ORDER BY started_at DESC LIMIT 1`,
        )
        .get() as SessionRow | null);

  if (!row) {
    throw new Error("No open session to end (pass --session <id>)");
  }

  const ids = JSON.parse(row.conversation_ids_json) as string[];
  if (opts.conversationId && !ids.includes(opts.conversationId)) {
    ids.push(opts.conversationId);
    mapConversation(db, {
      conversationId: opts.conversationId,
      projectId: row.project_id,
      workItem: row.work_item ?? undefined,
    });
  }

  const outcome = opts.outcome ?? "done";
  const notes =
    opts.notes != null
      ? [row.notes, opts.notes].filter(Boolean).join("\n")
      : row.notes;

  db.prepare(
    `UPDATE sessions SET
      ended_at = ?,
      human_minutes = COALESCE(?, human_minutes),
      conversation_ids_json = ?,
      outcome = ?,
      notes = ?
     WHERE session_id = ?`,
  ).run(
    nowIso(),
    opts.humanMinutes ?? null,
    JSON.stringify(ids),
    outcome,
    notes,
    row.session_id,
  );

  return { sessionId: row.session_id };
}

export function attachConversation(
  db: Database,
  opts: { sessionId?: string; conversationId: string },
): void {
  const row = opts.sessionId
    ? (db
        .prepare(`SELECT * FROM sessions WHERE session_id = ?`)
        .get(opts.sessionId) as SessionRow | null)
    : (db
        .prepare(
          `SELECT * FROM sessions WHERE outcome = 'open' ORDER BY started_at DESC LIMIT 1`,
        )
        .get() as SessionRow | null);

  if (!row) {
    throw new Error("No session to attach conversation to");
  }

  const ids = JSON.parse(row.conversation_ids_json) as string[];
  if (!ids.includes(opts.conversationId)) {
    ids.push(opts.conversationId);
  }

  db.prepare(
    `UPDATE sessions SET conversation_ids_json = ? WHERE session_id = ?`,
  ).run(JSON.stringify(ids), row.session_id);

  mapConversation(db, {
    conversationId: opts.conversationId,
    projectId: row.project_id,
    workItem: row.work_item ?? undefined,
  });
}

export function mapConversation(
  db: Database,
  opts: {
    conversationId: string;
    projectId: string;
    workItem?: string;
    notes?: string;
  },
): void {
  assertProject(db, opts.projectId);
  db.prepare(
    `INSERT INTO conversation_map (conversation_id, project_id, work_item, mapped_at, notes)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(conversation_id) DO UPDATE SET
       project_id = excluded.project_id,
       work_item = COALESCE(excluded.work_item, conversation_map.work_item),
       mapped_at = excluded.mapped_at,
       notes = COALESCE(excluded.notes, conversation_map.notes)`,
  ).run(
    opts.conversationId,
    opts.projectId,
    opts.workItem ?? null,
    nowIso(),
    opts.notes ?? null,
  );

  // Re-attribute any previously ingested unattributed events for this conversation
  db.prepare(
    `UPDATE usage_events
     SET project_id = ?, work_item = COALESCE(?, work_item)
     WHERE conversation_id = ? AND project_id = 'unattributed'`,
  ).run(opts.projectId, opts.workItem ?? null, opts.conversationId);
}

type SessionRow = {
  session_id: string;
  project_id: string;
  work_item: string | null;
  conversation_ids_json: string;
  notes: string | null;
};

function assertProject(db: Database, projectId: string): void {
  const row = db
    .prepare(`SELECT id FROM projects WHERE id = ?`)
    .get(projectId);
  if (!row) {
    throw new Error(
      `Unknown project_id "${projectId}". Add it to ~/.config/ai-burn/projects.json (or run: ai-burn projects install ilt|example).`,
    );
  }
}
