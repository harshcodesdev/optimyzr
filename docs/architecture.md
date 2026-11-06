# Architecture

![Optimyzr data flow](assets/how-it-works.svg)

Optimyzr is an Express service, a Prisma data model, and an in-process scheduler. PostgreSQL stores users, connected accounts, encrypted refresh tokens, daily campaign/keyword metrics, search-term snapshots, rules, execution records, alerts, insights, and budget pacing.

| Location | Responsibility |
| --- | --- |
| `src/index.ts` | HTTP middleware, routing, process startup, and shutdown. |
| `src/config.ts` | Required secrets and startup configuration checks. |
| `src/routes/` | JSON API endpoints. |
| `src/utils/google-ads-rest.ts` | OAuth token exchange and paginated GAQL reads. |
| `src/workers/sync.ts` | Import Google Ads entities and daily metrics. |
| `src/analytics/` | N-grams, metric investigation, and budget pacing. |
| `src/intelligence/` | Anomaly findings and optional Gemini explanations. |
| `src/rule-engine/` | Condition matching, dry-run proposals, and local alerts. |
| `prisma/` | Authoritative schema and deployable migrations. |
| `tests/` | Offline regression tests with mocked provider responses. |

## Recurring work

Jobs are registered only when `ENABLE_SCHEDULER=true`. Times use the process timezone.

| Schedule | Work |
| --- | --- |
| Every 30 minutes | Sync all connected accounts. |
| Every 5 minutes | Recalculate pacing. |
| Daily, 06:00 | Intelligence generation. |
| Monday, 08:00 | Intelligence run including weekly summary logic. |
| Hourly / daily 09:00 / Monday 09:00 | Evaluate rules of the matching frequency. |

There is no queue, distributed lock, or durable retry system. Use one scheduler instance and monitor failures. HTTP workers can run with scheduling disabled.

## Trust and data flow

The engine secret authenticates a trusted caller, not an end user. Account ownership checks must happen in the caller. Never expose the secret in a browser bundle. Refresh tokens are encrypted in PostgreSQL using the configured AES-256-CBC key; database backups and key storage remain operator responsibilities.

Live reads transmit OAuth tokens and queries to Google. Optional Gemini explanations transmit campaign names and performance context to the configured AI provider. Leave AI configuration empty if you do not want those external calls. Synthetic demo data stays local while scheduling is disabled.

The REST client implements reads. Historical SDK-style mutation code in the evaluator is unreachable for live non-alert rules; implementing and testing real mutations is separate work. A rule preview describes a proposal, not a confirmed provider operation.
