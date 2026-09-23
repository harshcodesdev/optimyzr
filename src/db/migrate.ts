// Keep the historical entry point aligned with the Prisma schema and migration history.
import { spawnSync } from 'node:child_process';
const result = spawnSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy'], {
    stdio: 'inherit',
});
process.exit(result.status ?? 1);
