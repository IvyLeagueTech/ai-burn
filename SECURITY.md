# Security

## Scope

ai-burn is a **local** operator tool. The dashboard binds to `127.0.0.1` only. Do not expose it to a network without adding auth.

## Reporting

Email the maintainer (repo owner) privately. Do not open public issues for secrets or auth bypasses.

## Practice

- Store Cursor API keys in Keychain / env — never in git
- Treat usage CSVs as sensitive (may include emails / spend)
- Keep `~/.local/share/ai-burn/` and `~/.config/ai-burn/` out of backups you publish
- CSV uploads are capped and temp files deleted after ingest; still only run against files you trust

## Known alpha limits

- No authentication on the local dashboard (localhost trust model). Binding is `127.0.0.1` only — do not reverse-proxy or expose without adding auth first.
- Team Admin API path is Enterprise-only and unused on personal plans
- Hourly `scripts/ingest-cursor.sh`, launchd helpers, and `ai-burn ingest cursor` refuse to run unless `AI_BURN_ALLOW_ADMIN_INGEST=1`
- Prefer CSV ingest on personal/Pro plans
