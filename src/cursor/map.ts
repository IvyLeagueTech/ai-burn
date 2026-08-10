import type { Database } from "bun:sqlite";
import type { CursorUsageEvent } from "./client.ts";
import type { ActorType, Plane } from "../types.ts";

export type MappedUsageRow = {
  eventId: string;
  ts: string;
  plane: Plane;
  projectId: string;
  conversationId: string | null;
  workItem: string | null;
  actorType: ActorType;
  actorId: string | null;
  model: string | null;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  chargedCents: number;
  cursorTokenFeeCents: number;
  kind: string | null;
  hostingType: string | null;
  sourceRef: string;
  /** API-equivalent value even when plan marks usage Included (optional). */
  valueCents?: number;
};

function resolvePlane(ev: CursorUsageEvent): Plane {
  if (ev.automationId) return "automation";
  if (ev.cloudAgentId || ev.isHeadless) return "cloud";
  return "ide";
}

function resolveActor(ev: CursorUsageEvent): {
  actorType: ActorType;
  actorId: string | null;
} {
  if (ev.automationId) {
    return { actorType: "automation", actorId: ev.automationId };
  }
  if (ev.serviceAccountId) {
    return {
      actorType: "service_account",
      actorId: ev.serviceAccountName ?? ev.serviceAccountId,
    };
  }
  return { actorType: "user", actorId: ev.userEmail ?? null };
}

function eventIdFor(ev: CursorUsageEvent): string {
  const parts = [
    ev.timestamp,
    ev.conversationId ?? "",
    ev.model ?? "",
    String(ev.chargedCents ?? ev.tokenUsage?.totalCents ?? 0),
    String(ev.tokenUsage?.inputTokens ?? 0),
    String(ev.tokenUsage?.outputTokens ?? 0),
    ev.automationId ?? "",
    ev.cloudAgentId ?? "",
  ];
  const raw = parts.join("|");
  const hash = Bun.hash(raw).toString(16);
  return `cur_${hash}`;
}

export function mapCursorEvent(
  db: Database,
  ev: CursorUsageEvent,
): MappedUsageRow {
  const conversationId = ev.conversationId ?? null;
  let projectId = "unattributed";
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
    } else {
      const sessionHit = db
        .prepare(
          `SELECT project_id, work_item, conversation_ids_json
           FROM sessions
           WHERE conversation_ids_json LIKE ?
           ORDER BY started_at DESC
           LIMIT 1`,
        )
        .get(`%${conversationId}%`) as
        | {
            project_id: string;
            work_item: string | null;
            conversation_ids_json: string;
          }
        | null;
      if (sessionHit) {
        const ids = JSON.parse(sessionHit.conversation_ids_json) as string[];
        if (ids.includes(conversationId)) {
          projectId = sessionHit.project_id;
          workItem = sessionHit.work_item;
        }
      }
    }
  }

  const actor = resolveActor(ev);
  const tokens = ev.tokenUsage;

  return {
    eventId: eventIdFor(ev),
    ts: new Date(Number(ev.timestamp)).toISOString(),
    plane: resolvePlane(ev),
    projectId,
    conversationId,
    workItem,
    actorType: actor.actorType,
    actorId: actor.actorId,
    model: ev.model ?? null,
    inputTokens: tokens?.inputTokens ?? 0,
    outputTokens: tokens?.outputTokens ?? 0,
    cacheReadTokens: tokens?.cacheReadTokens ?? 0,
    cacheWriteTokens: tokens?.cacheWriteTokens ?? 0,
    chargedCents: Number(ev.chargedCents ?? tokens?.totalCents ?? 0),
    cursorTokenFeeCents: Number(ev.cursorTokenFee ?? 0),
    kind: ev.kind ?? null,
    hostingType: null,
    sourceRef: "cursor:filtered-usage-events",
  };
}

export function upsertUsageEvent(db: Database, row: MappedUsageRow): boolean {
  const existing = db
    .prepare(`SELECT event_id FROM usage_events WHERE event_id = ?`)
    .get(row.eventId);
  if (existing) return false;

  db.prepare(
    `INSERT INTO usage_events (
      event_id, ts, plane, project_id, conversation_id, work_item,
      actor_type, actor_id, model, input_tokens, output_tokens,
      cache_read_tokens, cache_write_tokens, charged_cents,
      cursor_token_fee_cents, kind, hosting_type, source_ref, value_cents
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    row.eventId,
    row.ts,
    row.plane,
    row.projectId,
    row.conversationId,
    row.workItem,
    row.actorType,
    row.actorId,
    row.model,
    row.inputTokens,
    row.outputTokens,
    row.cacheReadTokens,
    row.cacheWriteTokens,
    row.chargedCents,
    row.cursorTokenFeeCents,
    row.kind,
    row.hostingType,
    row.sourceRef,
    row.valueCents ?? row.chargedCents,
  );
  return true;
}
