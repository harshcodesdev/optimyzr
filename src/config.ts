export function validateEnvironment(env: NodeJS.ProcessEnv): void {
    if (!env.DATABASE_URL?.startsWith('postgres')) throw new Error('DATABASE_URL must be a PostgreSQL URL');
    if (!env.ENGINE_SECRET || env.ENGINE_SECRET.length < 32) throw new Error('ENGINE_SECRET must contain at least 32 characters');
    if (!/^[a-fA-F0-9]{64}$/.test(env.ENCRYPTION_KEY || '')) throw new Error('ENCRYPTION_KEY must contain 64 hexadecimal characters');
    if (env.NODE_TLS_REJECT_UNAUTHORIZED === '0') throw new Error('TLS certificate verification must remain enabled');
    if (env.ENABLE_SCHEDULER && !['true', 'false'].includes(env.ENABLE_SCHEDULER)) throw new Error('ENABLE_SCHEDULER must be true or false');
}
