---
title: ADA + anti-vibe audit — ai-burn dashboard
date: 2026-08-10
updated: 2026-08-10
target: WCAG 2.2 AA (engineering evidence, not legal certification)
gauntlet: docs/GAUNTLET-2026-08-10.md
---

# ADA audit

## Scope
Local dashboard UI: `src/dash/public/*`, `src/dash/input.css`, `src/dash/server.ts`.

## Verdict (mint gate)

**PASS** — axe serious/critical = 0 (`bun run test:a11y`); keyboard smoke green; prior gauntlet highs/mediums fixed.

VoiceOver remains **optional** human smoke (not a code blocker for local alpha).

## Runtime evidence

| Check | Command | Result |
|---|---|---|
| Static HTML contract | `bun test tests/dash-a11y.test.ts` | pass |
| axe WCAG 2a/2aa/22aa | `bun run test:a11y` | no serious/critical |
| Keyboard / skip / error focus | same e2e | pass |

## Gauntlet + follow-up fixes

| ID | Issue | Notes |
|---|---|---|
| G-ADA-1…6 | contrast, errors, KPI order, chart | landed earlier |
| skip target | `#main` focusable | `tabindex="-1"` |
| custom errors | native constraint blocked JS path | `novalidate` on Manage forms |
| invalid chrome | sighted cue | `.control[aria-invalid="true"]` border |

## Manual AT (optional)

- VoiceOver: Refresh / CSV ingest / Start+End session

# Anti-vibe / security

| Item | State |
|---|---|
| Localhost bind + SECURITY.md | OK |
| Admin ingest gate (shell + CLI) | `AI_BURN_ALLOW_ADMIN_INGEST=1` |
| npm `files` allowlist | no ILT dogfood profile in tarball |
| Tailwind standard (no Plus) | clean |
| Ops: rotate terminal-exposed API key | **needs_you** |

## Not a certification
Engineering evidence only — not ADA/WCAG certification or lawsuit-proof claim.
