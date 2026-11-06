# Contributing

Start with the [quick start](README.md#quick-start), then use a dedicated demo database. Install with the checked-in Bun lockfile. Never commit `.env`, provider tokens, customer exports, generated builds, or `node_modules`.

Before opening a pull request, run:

```bash
bun run generate
bun run lint
bun run test
bun run build
```

Keep changes focused. Explain the concrete behavior changed and how you verified it. Add regression tests for meaningful behavior fixes, including failure cases. If you change an API response or environment variable, update its guide. Use synthetic fixtures and mock external requests in tests; never require another contributor's paid account.

Prisma is the source of truth for the database. Include a migration when changing schema, and test it against a disposable PostgreSQL instance. Do not use the historical SQL migration as an alternative schema.

Useful areas to contribute: verified Google Ads mutations, complete account ownership enforcement, consistent request validation, durable job coordination, and provider integration tests. Discuss substantial interface changes in an issue before implementation.

Contributions are provided under the project's [MIT license](LICENSE).
