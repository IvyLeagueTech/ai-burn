#!/usr/bin/env bash
# Portable hourly Cursor *Admin API* ingest for ai-burn.
# DO NOT install on personal/Pro plans — filtered-usage-events requires Enterprise
# Team Admin API keys. Prefer: ai-burn ingest csv <export.csv>
# Draft only — do not launchctl load until founder approves (see docs/SHIP.md).
set -euo pipefail

export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DATA_DIR="${AI_BURN_DATA_DIR:-$HOME/.local/share/ai-burn}"
mkdir -p "$DATA_DIR"

if [[ "${AI_BURN_ALLOW_ADMIN_INGEST:-}" != "1" ]]; then
  echo "ai-burn: refusing Admin API ingest (set AI_BURN_ALLOW_ADMIN_INGEST=1 for Enterprise only)." >&2
  echo "Personal/Pro: export CSV from cursor.com/dashboard/usage → bun run src/cli.ts ingest csv <file>" >&2
  exit 2
fi

cd "$ROOT"
bun run src/cli.ts ingest cursor --days 2 >>"$DATA_DIR/ingest.log" 2>&1
