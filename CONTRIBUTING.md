# Contributing

Thanks for looking at **ai-burn**. Alpha is intentionally small.

## Dev setup

```bash
bun install
bun test
bun run typecheck
bun run dash
```

## Guidelines

- Keep the **CLI and SQLite schema** as the system of record; the dashboard is a thin UI.
- Do **not** add Tailwind Plus / Catalyst or other non-redistributable UI kits.
- Prefer Fontsource IBM Plex for UI text.
- Never commit secrets, `.env`, or real usage CSVs with personal billing data.
- Before UI changes: check `docs/AUDIT-ADA-VIBE.md` patterns (labels, tables for charts, CSP).

## PRs

1. `bun test` and `bun run typecheck` green
2. Short note of what / why
3. No force-push to main

## Security

See [SECURITY.md](./SECURITY.md).
