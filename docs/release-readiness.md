# Release readiness

This repack prepares an open-source release candidate. It does not establish a fully production-validated service.

## Implemented and locally checked

- Source, tests, Prisma schema, manifest, and lockfile are at the repository root.
- Required startup secrets have no built-in fallback. TLS verification remains enabled.
- Scheduling requires explicit opt-in. Browser CORS uses an exact configured origin.
- Unimplemented Google Ads writes return `501` before changing local state; live rules only permit local alerts.
- Rule evaluation rejects a rule belonging to another account.
- GAQL reads follow pagination instead of silently truncating to the first page.
- Search-term waste classification includes spending with zero conversions.
- Account discovery accepts refresh tokens in a POST body instead of a URL.
- Prisma migrations are the documented schema path. Demo seeding targets a dedicated synthetic account.
- Root README, configuration/API/architecture guides, MIT license, contribution guidance, security policy, launch artwork, and an editable infographic are included.
- Locked dependency installation, Prisma generation, TypeScript checks, production compilation, and offline regression tests are exercised locally.

CI also defines a disposable PostgreSQL migration, seed, and report smoke test. A workflow definition is not a passing hosted CI run.

## Before public publication

- Rotate every credential that appeared in the original tracked `.env`, credential notes, or planning documents. Redaction and reconstruction cannot revoke prior copies.
- Keep the original-history bundle private: it contains sensitive historical files.
- Review the reconstructed history and assigned-date disclosure in [history.md](history.md).
- Confirm any existing remote history before deciding whether and how to replace it. No push is performed by this repack.

## Before production traffic

- Run the PostgreSQL-backed migration/seed/report smoke test and restoration test in your environment. No local PostgreSQL or Docker runtime was available during this repack.
- Verify Google Ads OAuth, developer-token access, account hierarchy, API-version support, pagination, and sync results against a real authorized account.
- Verify your selected Gemini model if enabling AI, including the data sent to the provider.
- Enforce user and account ownership in your trusted application or implement complete tenant authorization in the engine. The shared engine secret is service-wide.
- Add consistent input validation and sanitize route-level provider/database errors before exposing an API outside that trusted boundary.
- Implement and integration-test remote mutations before advertising automated bid, keyword, status, or budget changes. Insight “apply” currently records local acknowledgement only.
- Use a single scheduler instance or add distributed coordination, retries, and overlap protection.
- Review the legacy unauthenticated AES-CBC token format and plan a versioned authenticated-encryption migration before making stronger token-integrity claims.

The original frontend was an unresolved Git reference. This release distributes the usable backend source; no browser dashboard is included or claimed.
