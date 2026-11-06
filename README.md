<div align="center">

# optimyzr

**Your ad data. A clearer signal.**

A self-hosted Google Ads analytics engine for developers and PPC teams who want to inspect campaign performance, investigate wasted spend, and build their own reporting workflows.

[![License: MIT](https://img.shields.io/badge/license-MIT-c8f36b?style=flat-square)](LICENSE)
[![TypeScript](https://img.shields.io/badge/built_with-TypeScript-3178c6?style=flat-square)](src)
[![Status: early access](https://img.shields.io/badge/status-early_access-f0c674?style=flat-square)](docs/release-readiness.md)

[Quick start](#quick-start) · [API guide](docs/api.md) · [Architecture](docs/architecture.md) · [Contributing](CONTRIBUTING.md)

</div>

![Optimyzr launch artwork: data streams resolve into clear signals against a midnight background.](docs/assets/launch.png)

<sub>Conceptual launch artwork. Optimyzr currently ships a backend API; this is not an application screenshot.</sub>

## Make the account explainable

Campaign totals tell you what happened. Understanding *where* the money went takes another layer: daily snapshots, phrase-level analysis, budget projections, and a record of the conditions that triggered an alert.

Optimyzr brings those pieces into a TypeScript service backed by PostgreSQL. Connect it to a trusted server-side application, inspect the JSON API, or use synthetic demo data to explore the workflow before connecting Google Ads.

![Data-flow infographic: Google Ads feeds a PostgreSQL snapshot store, which supports performance analysis, pacing, search-term signals, and rule previews. A trusted application accesses the engine through a server-only secret.](docs/assets/how-it-works.svg)

## What you can use today

| Capability | What it does |
| --- | --- |
| Account discovery and sync | Discover accessible customers and import campaign, keyword, and search-term data through the Google Ads REST client. Requires your own API access. |
| Performance reporting | Read spend, clicks, impressions, conversions, CPA, and ROAS from stored daily metrics. |
| Search-term analysis | Group one-, two-, and three-word phrases into waste, hero, opportunity, and informational signals. These are heuristics, not guarantees. |
| Budget pacing | Compare spend with monthly targets and inspect projected spend and pacing alerts. |
| Investigation and insights | Investigate metric changes and store anomaly findings; optionally request Gemini explanations. |
| Rules and execution records | Preview rule matches and proposed actions. Live execution supports stored alerts only. |
| Synthetic demo | Generate 90 days of sample metrics in a dedicated demo account without Google credentials. |

**Release status:** early access. This checkout contains the backend; the original frontend Git reference has no usable source here. Google Ads campaign/budget writes and keyword creation return `501` until implemented. The engine secret grants service-wide access, so the API belongs behind a trusted server, not in a browser or on a public multi-tenant boundary. See the [release checklist](docs/release-readiness.md).

## Quick start

You need **Node.js 22+**, **Bun** for the checked-in lockfile, and a fresh **PostgreSQL** database. Docker is optional for the database command below. The first result uses synthetic data; no Google Ads or AI key is needed.

```bash
git clone https://github.com/harshcodesdev/optimyzr.git
cd optimyzr

# Optional local PostgreSQL. The password below is only for local development.
docker run --name optimyzr-db \
  -e POSTGRES_USER=optimyzr -e POSTGRES_PASSWORD=optimyzr \
  -e POSTGRES_DB=optimyzr -p 127.0.0.1:5432:5432 \
  -d postgres:16

bun install --frozen-lockfile
cp .env.example .env
```

Generate two different secrets with `openssl rand -hex 32`. Put one in `ENGINE_SECRET` and the other in `ENCRYPTION_KEY` in `.env`. Keep `ENABLE_SCHEDULER=false` for the demo. If you use an existing database server, update `DATABASE_URL` first. Wait for PostgreSQL to accept connections, then:

```bash
bun run migrate
bun run seed
bun run dev
```

The seed command prints a demo account ID. In a second terminal, check the service and request a report, substituting your engine secret and printed account ID:

```bash
curl http://localhost:4000/health

curl 'http://localhost:4000/api/metrics/dashboard?accountId=YOUR_DEMO_ACCOUNT_ID&days=30' \
  -H 'x-engine-secret: YOUR_ENGINE_SECRET'
```

The first request returns `status: "ok"`; the second returns a JSON dashboard assembled from synthetic daily metrics. `/health` confirms the process is running, not database or Google Ads readiness. Stop the app with `Ctrl+C`; stop the optional database with `docker stop optimyzr-db`. Keep the database container to preserve the demo.

> Use a dedicated demo database. The seed command only targets its synthetic account, but generated records are deliberately illustrative and must not be treated as real campaign results. Never enable Google sync for demo credentials.

## Connect real data

Bring your own Google Cloud OAuth client, a Google Ads developer token with suitable access, an authorized refresh token, and any required manager customer ID. Optimyzr does not provide an OAuth consent UI. Keep tokens and the engine secret on your server.

Follow [configuration and live setup](docs/setup.md) to register an account, trigger sync, and enable jobs when ready. Google Ads access level, API-version availability, account hierarchy, and the OAuth grant determine which accounts can be read. Live integration needs a smoke test with your own approved account.

## Develop and verify

From the repository root:

| Command | Purpose |
| --- | --- |
| `bun run dev` | Watch TypeScript source and restart the service. |
| `bun run generate` | Generate Prisma Client from the schema. |
| `bun run migrate` | Apply the checked-in Prisma migrations. |
| `bun run seed` | Populate the dedicated synthetic demo account. |
| `bun run lint` | Run strict TypeScript checks. |
| `bun run test` | Run regression tests without live service credentials. |
| `bun run build` | Compile the backend to `dist/`. |
| `bun run start` | Start the compiled service using Node.js. |

Source lives in `src/`, the database schema in `prisma/`, and regression tests in `tests/`. Some internal “AdsPilot” identifiers retain the original engine name. This repository distributes source for self-hosting, not a published npm package or hosted service.

## Read further

- [Setup and configuration](docs/setup.md) — environment variables, live data, and deployment notes.
- [API guide](docs/api.md) — authentication, useful requests, and action limitations.
- [Architecture](docs/architecture.md) — components, jobs, and trust boundaries.
- [Release readiness](docs/release-readiness.md) — checks and outstanding launch blockers.
- [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [MIT license](LICENSE).

Built for inspecting and extending your own ad workflows. Independent project; not affiliated with or endorsed by Google.
