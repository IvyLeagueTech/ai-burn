# Changelog

All notable changes to this project are documented in this file.

## [0.1.0-alpha.0] — 2026-08-10

### Added
- Local SQLite meter for human sessions + Cursor usage events
- CLI: `init`, `status`, `session`, `map`, `ingest csv`, `ingest cursor` (Enterprise), `digest`, `project`, `projects`
- Personal-plan path: Cursor dashboard CSV ingest (no Teams required)
- Local dashboard (`bun run dash`) on `127.0.0.1:8787` — KPIs, charts, CSV upload, sessions
- Configurable projects via `~/.config/ai-burn/projects.json` (`projects install example|ilt`)
- ADA + anti-vibe hardening pass (see `docs/AUDIT-ADA-VIBE.md`)
- MIT license

### Known limits (alpha)
- No Enterprise → no live Admin API poll; CSV export is the token source of truth
- CSV has no conversation→project join; attribution is manual / session-based
- Admin API ingest gated behind `AI_BURN_ALLOW_ADMIN_INGEST=1`
- VoiceOver smoke optional (axe + keyboard e2e covered)
- Not published to npm / GitHub until founder pushes a remote

### Changed (same day follow-up)
- Playwright + axe dashboard e2e (`bun run test:a11y`)
- `novalidate` + skip-target `tabindex` so custom a11y errors work
- npm `files` allowlist; CLI Admin ingest gate; invalid-field chrome
- Public GitHub: `IvyLeagueTech/ai-burn`
- Package rename to `@ivyleaguetech/ai-burn` (bare `ai-burn` taken on npm)
