# ai-burn — ship plan

## Alpha `0.1.0-alpha.0` (2026-08-10)

| Item | State |
|---|---|
| CLI + SQLite meter | Done |
| CSV ingest (personal Cursor) | Done |
| Local dashboard | Done |
| ADA + anti-vibe pass | Done — **PASS** (`docs/AUDIT-ADA-VIBE.md`); axe e2e green; VoiceOver recording PASS |
| LICENSE / CHANGELOG / CONTRIBUTING / SECURITY | Done |
| Tests | `bun test` + `bun run test:a11y` green |
| `package.json` | `@ivyleaguetech/ai-burn` · `"private": false` · `files` allowlist · GitHub `repository` |
| Public GitHub | Done — https://github.com/IvyLeagueTech/ai-burn |
| npm publish | **Founder** — `npm login`, ensure `@ivyleaguetech` org exists, then `npm publish` |

## Mint checklist (founder)

1. Rotate any Cursor API key that may have appeared in shell history / chat transcripts
2. ~~`gh repo create` + push~~ Done
3. Optional: create npm org `@ivyleaguetech` → `npm publish` (scoped; bare `ai-burn` taken)
4. Optional: weekly CSV reminder (launchd calendar — not Admin API)

## After alpha

1. Re-run `productionalize` skill when that skill exists
2. Keep axe e2e in CI when GitHub Actions lands

## Personal habit

Weekly: export CSV → ingest (CLI or dash). Session start/end when attribution matters.

Enterprise Admin API: `AI_BURN_ALLOW_ADMIN_INGEST=1` required for `ingest cursor` / launchd script.
