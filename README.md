# ai-burn

**Status:** `0.1.0-alpha.0` (2026-08-10) · [GitHub](https://github.com/IvyLeagueTech/ai-burn)

Local meter for **human time**, **agent sessions**, and **LLM token/$ burn**.

Built for **solo / personal Cursor plans** first. Team Admin API ingest is optional (Enterprise only) — you do **not** need Teams.

Package name on npm (when published): `@ivyleaguetech/ai-burn` (bare `ai-burn` is taken). CLI binary stays `ai-burn`.

## Quick start

```bash
bun install
bun run src/cli.ts init
bun run src/cli.ts projects install example   # or: ilt
bun run dash                                  # http://127.0.0.1:8787
```

Clone: `git clone https://github.com/IvyLeagueTech/ai-burn.git`
## Dashboard (local)

```bash
bun run dash
# → http://127.0.0.1:8787
```

KPIs, tokens-by-day, models/projects, CSV upload, session start/end. Localhost only.

**UI stack:** open [Tailwind CSS v4](https://tailwindcss.com) + IBM Plex via Fontsource. This OSS tree does **not** redistribute Tailwind Plus / Catalyst (licensed templates stay out of the published package).

ADA + anti-vibe notes: [`docs/AUDIT-ADA-VIBE.md`](docs/AUDIT-ADA-VIBE.md). Persona gauntlet: [`docs/GAUNTLET-2026-08-10.md`](docs/GAUNTLET-2026-08-10.md).

## Personal plan (CLI)

1. Open [cursor.com/dashboard/usage](https://cursor.com/dashboard/usage)
2. Pick a date range → **Export CSV**
3. Import:

```bash
bun run src/cli.ts ingest csv ~/Downloads/usage-export.csv
bun run src/cli.ts digest --days 30 --markdown
```

- **Included** rows → tokens tracked, `$0` cash
- **On-demand** rows → real `$` in `charged_cents`
- Optional: `--project <id>` on ingest, or `session` / `map` for attribution

## Sessions (your time)

```bash
bun run src/cli.ts session start --project example-app --work-item "TICKET-1"
bun run src/cli.ts session end --human-minutes 45 --outcome done
```

## Config

| Knob | Default |
|---|---|
| Projects JSON | `~/.config/ai-burn/projects.json` |
| DB | `~/.local/share/ai-burn/ai-burn.sqlite` |
| Operator $/hr | `AI_BURN_OPERATOR_RATE_USD` (default 175) |
| Dash port | `AI_BURN_DASH_PORT` (default 8787) |

## Alpha limits

See [CHANGELOG.md](./CHANGELOG.md). Short version: CSV is the Pro-plan source of truth; no hosted SaaS; axe CI / VoiceOver still follow-up.

## Docs

- [CHANGELOG](./CHANGELOG.md)
- [CONTRIBUTING](./CONTRIBUTING.md)
- [SECURITY](./SECURITY.md)
- [Ship plan](./docs/SHIP.md)
- [MIT License](./LICENSE)

## Safety

- No secrets in git
- Local DB + projects.json stay on your machine
- Optional dogfood profile: `bun run src/cli.ts projects install ilt`
