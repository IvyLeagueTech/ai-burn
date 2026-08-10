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
- Do **not** add Tailwind Plus / Catalyst or other non-redistributable UI kits (`/tailwindify mode=standard`).
- Prefer Fontsource IBM Plex for UI text.
- Never commit secrets, `.env`, or real usage CSVs with personal billing data.
- Before UI changes: `bun test` + with dash up `bun run test:a11y`; check `docs/AUDIT-ADA-VIBE.md`.

## PRs

1. `bun test` and `bun run typecheck` green
2. If UI changed: `bun run test:a11y` green (starts dash via Playwright `webServer` if needed)
3. Short note of what / why
4. No force-push to main
## Security

See [SECURITY.md](./SECURITY.md).
