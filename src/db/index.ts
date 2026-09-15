import { PrismaClient, Prisma } from '@prisma/client';
import dns from 'dns';

// --- SYSTEM-LEVEL NETWORK FIXES ---
// (Placed here so they apply to both the main server and standalone scripts like seed-metrics)
dns.setDefaultResultOrder('ipv4first');
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

declare global {
    // eslint-disable-next-line no-var
    var __prisma: PrismaClient | undefined;
}

// ─── Prisma Client ────────────────────────────────────────────────────────────

export const prisma: PrismaClient =
    global.__prisma ??
    new PrismaClient({
        log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
    });

if (process.env.NODE_ENV !== 'production') {
    global.__prisma = prisma;
}

export { Prisma };
export default prisma;
