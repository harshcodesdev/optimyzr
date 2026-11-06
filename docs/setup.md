# Setup and operations

Start with the [README quick start](../README.md#quick-start). Commands run from the repository root. Bun installs the locked dependencies; Node runs the compiled production service. Prisma Client is generated on installation. Use `bun run generate` after editing the schema.

## Configuration

Copy `.env.example` to `.env`; never commit the resulting file.

| Variable | Use |
| --- | --- |
| `DATABASE_URL` | Required PostgreSQL connection URL. Use a dedicated database for local demos. |
| `ENGINE_SECRET` | Required server-to-server credential, at least 32 characters. Generate with `openssl rand -hex 32`. |
| `ENCRYPTION_KEY` | Required 64-character hexadecimal key for stored OAuth refresh tokens. Generate separately. Losing or changing it makes existing tokens unreadable; reconnect accounts after rotation. |
| `PORT` / `HOST` | Default `4000` / `127.0.0.1`. Set `HOST=0.0.0.0` explicitly inside a container. |
| `WEB_URL` | Exact allowed browser origin; defaults to `http://localhost:3000`. CORS does not provide user authorization. |
| `ENABLE_SCHEDULER` | Only the exact value `true` starts recurring jobs. Default is off. |
| `TZ` | Process timezone for cron schedules; use `UTC` for predictable operation. |
| `GOOGLE_ADS_CLIENT_ID` / `GOOGLE_ADS_CLIENT_SECRET` | Your Google OAuth application credentials for token exchange. |
| `GOOGLE_ADS_DEVELOPER_TOKEN` | Your Google Ads developer token with the required access. |
| `GOOGLE_ADS_LOGIN_CUSTOMER_ID` | Manager customer ID where required; digits without hyphens. |
| `GOOGLE_ADS_API_VERSION` | REST version, default `v23`. Confirm availability before a live deployment. |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | Set both to enable AI explanations. Choose a model available to your account. Leaving either empty disables explanation calls. |

Do not disable TLS certificate verification. For a hosted PostgreSQL service, use its documented CA and certificate-verifying connection settings. Keep all provider credentials in a server-side secret store. The original AES-CBC token format is retained for compatibility; it is not authenticated encryption.

## Live Google Ads setup

1. Configure a Google Cloud OAuth application and obtain consent for the Google Ads scope through your own trusted application. This repository does not implement the authorization-code flow or a login frontend.
2. Set your client credentials, developer token, and manager ID if applicable. Ensure the selected API version is supported.
3. Send `POST /api/accounts/auto-connect` from your trusted backend with `x-engine-secret` and a JSON body containing `userId`, `email`, and `refreshToken`. The response contains local account IDs.
4. Send `POST /api/accounts/LOCAL_ACCOUNT_ID/sync` with the engine secret. Read campaign or dashboard endpoints after sync completes.
5. Enable recurring jobs only after a manual sync and report request succeed. Keep synthetic accounts in a separate database.

Refresh tokens go in JSON bodies, never URL query strings. Account discovery uses `POST /api/accounts/discover` with `{ "refreshToken": "..." }`. This intentionally replaces the former GET endpoint to avoid token leakage through URL logging.

## Production deployment

Run `bun install --frozen-lockfile`, `bun run build`, and `bun run migrate` before `bun run start`. Apply migrations with a deployment role that can change schema; use a restricted application role during normal operation. Preserve `prisma/` and installed dependencies alongside `dist/` if migrations run from the same artifact.

Place the engine on a private network behind a trusted application or gateway. That application must authenticate users and enforce ownership for every account and entity ID; possession of the engine secret grants broad service access. Do not send the secret to client-side JavaScript. Use HTTPS at the ingress, configure request limits there, and redact sensitive headers and bodies from logs. Some route errors still expose provider details to trusted callers.

Only one process per database should set `ENABLE_SCHEDULER=true`; there is no distributed job lock. Cron jobs use the process timezone and can overlap if a run takes longer than its interval. Back up PostgreSQL and the encryption key separately. Test restoration, secret rotation, and a graceful stop in the target environment.

`/health` is a liveness probe. It does not check the database, OAuth token, or external services. Add deployment-level readiness checks before routing traffic. `SIGTERM` and `SIGINT` stop the HTTP listener and disconnect Prisma, with a ten-second shutdown deadline.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Startup rejects a secret | Generate separate values; the encryption key must be exactly 64 hexadecimal characters. |
| Prisma cannot connect | Database availability, URL, database role, and provider CA settings. Do not bypass TLS validation. |
| Missing tables | Run `bun run migrate` against the intended database. Do not mix the archived SQL schema with Prisma migrations. |
| Empty reports | Confirm account ID, date window, and successful sync or demo seeding. |
| Google API rejects access | OAuth grant, token access level, manager ID, API version, and customer permissions. |
| Actions return `501` | Remote mutation endpoints are intentionally unfinished; inspect the data or use rule previews. |
| No AI explanation | Both Gemini variables must be set; model access, quotas, and external availability also apply. |

Historical design notes are in `docs/archive/`. They describe ideas and earlier implementation assumptions, not supported release behavior.
