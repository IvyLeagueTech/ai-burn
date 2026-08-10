export type Plane =
  | "ide"
  | "cloud"
  | "automation"
  | "product_api"
  | "manual";

export type ActorType = "user" | "service_account" | "automation" | "operator";

export type SessionOutcome = "done" | "partial" | "abandoned" | "open";

export type UsageEvent = {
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
};

export type SessionEnvelope = {
  sessionId: string;
  startedAt: string;
  endedAt: string | null;
  projectId: string;
  workItem: string | null;
  humanMinutes: number | null;
  conversationIds: string[];
  outcome: SessionOutcome;
  notes: string | null;
};
