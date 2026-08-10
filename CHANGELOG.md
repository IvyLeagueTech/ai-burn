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
- Playwright + axe CI and VoiceOver smoke still follow-up
- Not published to npm / GitHub until founder pushes a remote
