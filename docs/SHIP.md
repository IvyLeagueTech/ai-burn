# ai-burn — ship plan

## Alpha `0.1.0-alpha.0` (2026-08-10)

| Item | State |
|---|---|
| CLI + SQLite meter | Done |
| CSV ingest (personal Cursor) | Done |
| Local dashboard | Done |
| ADA + anti-vibe pass | Done — **PASS** (`docs/AUDIT-ADA-VIBE.md`); axe e2e green |
| LICENSE / CHANGELOG / CONTRIBUTING / SECURITY | Done |
| Tests | `bun test` + `bun run test:a11y` green |
| `package.json` | `"private": false` with explicit `files` allowlist (ILT profile **not** in tarball) |
| Public GitHub remote | **Founder** — create + push when ready |
| npm publish | Not yet — founder runs `npm pack` review then publish |

## Mint checklist (founder)

1. Rotate any Cursor API key that may have appeared in shell history / chat transcripts
2. Optional VoiceOver smoke on dash (Refresh / CSV / session)
3. `gh repo create IvyLeagueTech/ai-burn` + push (private or public)
4. Optional: `npm pack --dry-run` then publish when ready
5. Optional: weekly CSV reminder (launchd calendar — not Admin API)

## After alpha

1. Re-run `productionalize` skill when that skill exists
2. Keep axe e2e in CI when GitHub Actions lands

## Personal habit

Weekly: export CSV → ingest (CLI or dash). Session start/end when attribution matters.

Enterprise Admin API: `AI_BURN_ALLOW_ADMIN_INGEST=1` required for `ingest cursor` / launchd script.
