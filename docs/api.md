# API guide

Base URL for local development: `http://localhost:4000`. Except for `GET /health`, all `/api` routes require an `x-engine-secret` header. JSON requests also need `Content-Type: application/json`.

This is a **trusted service API**. There is no end-user session validation or complete tenant boundary here. Your application must authorize every requested account and entity ID before forwarding a request. `x-user-id` is a selector, not proof of identity.

## Useful reads

| Request | Purpose |
| --- | --- |
| `GET /health` | Process liveness and version. |
| `GET /api/accounts` with `x-user-id` | List the user's stored accounts. |
| `GET /api/campaigns?accountId=ID` | Campaigns with aggregated metrics. |
| `GET /api/campaigns/ID` | One campaign and its ad groups. |
| `GET /api/campaigns/ID/keywords` | Keyword performance. |
| `GET /api/metrics/dashboard?accountId=ID&days=30` | Dashboard aggregates and trend data. |
| `GET /api/search-terms?accountId=ID&limit=100` | Search-term performance. |
| `GET /api/insights?accountId=ID` | Stored findings. |
| `GET /api/alerts?accountId=ID` | Stored alerts. |
| `GET /api/rules?accountId=ID` | Rules and recent execution information. |

Money fields ending in `micros` represent one millionth of the account currency unit. Large integer fields may be serialized as strings; preserve precision in your client. Percentage conventions vary by endpoint: n-gram CTR/CVR are ratios, while campaign summary CTR is a percentage.

## Analyze phrases

```bash
curl http://localhost:4000/api/ngrams/analyze \
  -H 'x-engine-secret: YOUR_ENGINE_SECRET' \
  -H 'Content-Type: application/json' \
  -d '{"accountId":"YOUR_ACCOUNT_ID","n":[1,2,3],"minImpressions":10}'
```

The response includes phrases, aggregate metrics, and heuristic signals. The current tokenizer targets ASCII words, removes single-character terms, and is not language-aware. Do not use its classification alone to authorize spend changes.

## Accounts and sync

`POST /api/accounts/auto-connect` accepts `{ "userId": "...", "email": "...", "refreshToken": "..." }` to discover and store accessible accounts. `POST /api/accounts/discover` accepts a refresh token in the request body for discovery only. Neither endpoint supplies an OAuth consent flow.

`POST /api/accounts/ID/sync` manually starts data synchronization. Provider credentials and API access are required. Use a local database account ID returned by discovery, not a Google customer ID.

## Action semantics

| Action | Current behavior |
| --- | --- |
| Campaign status / budget PATCH endpoints | `501`; no local or remote update. |
| `POST /api/ngrams/add-negatives` | `501`; negative keyword mutation is not implemented. |
| `POST /api/ngrams/create-keyword` | `501`; keyword mutation is not implemented. |
| Rule dry run | Evaluates stored metrics and records proposed actions without Google Ads writes. |
| Live rule | Only `SEND_ALERT` is supported; other actions fail before local changes. |
| `POST /api/insights/ID/apply` | Marks a finding as applied in the local database. It does **not** execute the recommendation in Google Ads. |
| `POST /api/insights/generate` | Starts background intelligence work; an accepted request does not establish completion. |

`401` means the engine credential is missing or invalid. Some endpoints return `400` for invalid input and `404` for missing records. Validation and error formats are not yet uniform; see source route handlers for the complete early-access contract.
