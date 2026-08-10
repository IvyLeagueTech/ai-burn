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

## Gauntlet pass (2026-08-10) — fixed

| Sev | ID | Issue | Commit |
|---|---|---|---|
| high | G-ADA-1 / 1.4.11 | `--color-line` non-text contrast | `3be25c1` |
| medium | G-ADA-2,3 / 3.3.1 · 4.1.2 | API errors unbound / alert far from forms | `8cb59ab` |
| medium | G-ADA-4 / 1.3.2 | KPI value before label | `1e6df68` |
| low | G-ADA-5,6 | chart `aria-describedby` + caption echo | `5ec35ab` |

## Earlier pass (fixed before alpha)

| Sev | ID | Issue | Fix |
|---|---|---|---|
| high | 1.3.1 / 2.4.6 | Brand was `<p>`, no document `h1` | `<h1>` |
| high | 1.1.1 | Chart was `role=img` bars with only `title` | Visual bars `aria-hidden`; data table |
| high | 3.3.1 / 3.3.2 | Errors only in status; weak labels | `#form-error` + fieldsets |
| medium | 1.4.3 | Muted gray may undershoot AA | Darkened tokens |
| medium | 1.4.1 | Warn KPI used color alone | “(high)” text |
| medium | 2.4.7 | Focus / ghost chrome | borders + focus outline |
| low | 2.3.3 | Gradients always on | `prefers-reduced-motion` |

## Manual AT still needed
- VoiceOver pass on Refresh / CSV ingest / Start+End session
- Keyboard-only tab order through manage forms
- Playwright + axe CI (deferred)

# Anti-vibe / security (gauntlet)

| ID | Issue | Commit |
|---|---|---|
| G-NV-1 | `escapeHtml` missing `'` | `5ec35ab` (with G-ADA-5/6) |
| G-NV-2 | Admin ingest scripts look ready on Pro | `f4560d4` |
| G-NV-3 | `private: true` vs OSS | `95346c7` |
| G-NV-5 | Localhost trust model underspecified | `91e3adb` |
| G-NV-6 | `ensureColumn` dynamic SQL | `a23be76` |

## Verdict
**PASS_WITH_RISKS** for local operator tool after gauntlet fixes. Automated axe CI and VoiceOver smoke remain `needs_you`.
