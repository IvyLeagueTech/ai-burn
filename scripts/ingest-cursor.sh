#!/usr/bin/env bash
# Portable hourly Cursor ingest for ai-burn (draft — do not install until approved).
set -euo pipefail

export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DATA_DIR="${AI_BURN_DATA_DIR:-$HOME/.local/share/ai-burn}"
mkdir -p "$DATA_DIR"

cd "$ROOT"
bun run src/cli.ts ingest cursor --days 2 >>"$DATA_DIR/ingest.log" 2>&1
