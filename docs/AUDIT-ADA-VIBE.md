---
title: ADA + anti-vibe audit — ai-burn dashboard
date: 2026-08-10
target: WCAG 2.2 AA (engineering evidence, not legal certification)
---

# ADA audit

## Scope
Local dashboard UI: `src/dash/public/*`, `src/dash/server.ts`.

## Findings (fixed this pass)

| Sev | ID | Issue | Fix |
|---|---|---|---|
| high | 1.3.1 / 2.4.6 | Brand was `<p>`, no document `h1` | `<h1 class="brand-name">` |
| high | 1.1.1 | Chart was `role=img` bars with only `title` tooltips | Visual bars `aria-hidden`; real **data table** with caption |
| high | 3.3.1 / 3.3.2 | Errors only in status line; weak field association | `#form-error` `role=alert`; focus return to fields |
| medium | 1.4.3 | Muted gray may undershoot AA on small caps | Darkened `--muted` / `--burn`; table headers use ink |
| medium | 1.4.1 | Warn KPI used color alone | Append “(high)” text when unattributed > 50% |
| medium | 2.4.7 | Focus ring OK but ghost buttons weak chrome | Explicit 2px borders + 3px focus outline |
| medium | 3.3.2 | Session/CSV forms lacked fieldset/legend | Fieldsets + explicit `for`/`id` labels (no placeholder-only) |
| low | 2.3.3 | Decorative gradients always on | Gated behind `prefers-reduced-motion: no-preference` |
| note | — | No axe CI yet | Static HTML contract test added; Playwright+axe deferred |

## Manual AT still needed
- VoiceOver pass on Refresh / CSV ingest / Start+End session
- Keyboard-only tab order through manage forms

# Anti-vibe / security audit

| Sev | Issue | Fix |
|---|---|---|
| high | Font path join could escape root | `resolve` + prefix check before serve |
| high | CSV upload unbounded | 50 MB cap + type check |
| medium | Temp CSV left on disk | `unlinkSync` in `finally` |
| medium | Loose project id / minutes | Regex allowlist; minutes range clamp |
| medium | Missing security headers | nosniff, frame deny, strict CSP, referrer |
| low | Days query unbounded | Clamp 1…3650 |
| note | Sample fixture rows in personal DB | Operator hygiene — optional purge later |
| note | Localhost-only bind | Kept (`127.0.0.1`) — do not expose |

## Verdict
**PASS_WITH_RISKS** for local operator tool: AA blockers addressed in code; automated axe CI and VoiceOver smoke remain `needs_you` / follow-up.
