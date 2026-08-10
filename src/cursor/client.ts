export type CursorUsageEvent = {
  timestamp: string;
  userEmail?: string;
  serviceAccountId?: string;
  serviceAccountName?: string;
  cloudAgentId?: string;
  automationId?: string;
  conversationId?: string;
  model?: string;
  kind?: string;
  maxMode?: boolean;
  requestsCosts?: number;
  isTokenBasedCall?: boolean;
  isChargeable?: boolean;
  isHeadless?: boolean;
  tokenUsage?: {
    inputTokens?: number;
    outputTokens?: number;
    cacheWriteTokens?: number;
    cacheReadTokens?: number;
    totalCents?: number;
    discountPercentOff?: number;
  };
  chargedCents?: number;
  cursorTokenFee?: number;
};

type FilteredUsageResponse = {
  totalUsageEventsCount?: number;
  pagination?: {
    numPages?: number;
    currentPage?: number;
    pageSize?: number;
    hasNextPage?: boolean;
  };
  usageEvents?: CursorUsageEvent[];
};

export async function fetchUsageEvents(opts: {
  apiKey: string;
  startMs: number;
  endMs: number;
  pageSize?: number;
}): Promise<CursorUsageEvent[]> {
  const pageSize = opts.pageSize ?? 1000;
  const all: CursorUsageEvent[] = [];
  let page = 1;
  let hasNext = true;

  while (hasNext) {
    const res = await fetch("https://api.cursor.com/teams/filtered-usage-events", {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${opts.apiKey}:`).toString("base64")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        startDate: opts.startMs,
        endDate: opts.endMs,
        page,
        pageSize,
      }),
    });

    if (!res.ok) {
      const body = await res.text();
      if (res.status === 401 || res.status === 403) {
        throw new Error(
          [
            `Cursor filtered-usage-events failed (${res.status}): ${body.slice(0, 200)}`,
            "",
            "This usually means the Keychain key is a user/Cloud Agents key, not a Team Admin API key.",
            "Admin usage/spend APIs require an Enterprise team key (scope admin:*).",
            "Your key can still work for Cloud Agents (/v1/me) — token burn ingest needs Enterprise,",
            "or a dashboard CSV / manual import fallback.",
            "See: https://cursor.com/docs/api#available-apis",
          ].join("\n"),
        );
      }
      throw new Error(
        `Cursor filtered-usage-events failed (${res.status}): ${body.slice(0, 400)}`,
      );
    }

    const data = (await res.json()) as FilteredUsageResponse;
    const batch = data.usageEvents ?? [];
    all.push(...batch);
    hasNext = Boolean(data.pagination?.hasNextPage);
    page += 1;
    if (page > 500) {
      throw new Error("Pagination safety stop at 500 pages");
    }
  }

  return all;
}
