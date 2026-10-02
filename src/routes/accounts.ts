import { Router, Request, Response } from 'express';
import { prisma } from '../db';
import { encrypt } from '../utils/crypto';
import { listAccessibleCustomers, getCustomerInfo } from '../utils/google-ads-rest';

const router = Router();

// ─── Shared user upsert — conflicts on email, returns the canonical DB id ─────
async function upsertUser(userId: string, email: string | null, name: string | null, image: string | null): Promise<string> {
    if (!email) {
        // No email — just insert/skip on id conflict
        const existing = await prisma.user.findUnique({ where: { id: userId } });
        if (!existing) {
            await prisma.user.create({
                data: { id: userId, email: userId, name, image } // Provide a dummy email if null since it's required and unique ideally, but Prisma schema has email String @unique. Better: provide a placeholder.
            });
        }
        return userId;
    }

    // Conflict on EMAIL — preserves the existing row's id so FKs don't break.
    const user = await prisma.user.upsert({
        where: { email },
        update: {
            name: name ?? undefined,
            image: image ?? undefined,
        },
        create: {
            id: userId,
            email,
            name,
            image,
        },
    });

    return user.id;
}

// ─── POST /api/accounts/upsert-user ──────────────────────────────────────────
router.post('/upsert-user', async (req: Request, res: Response) => {
    try {
        const { userId, email, name, image } = req.body;
        if (!userId) return res.status(400).json({ error: 'userId required' });

        let safeEmail = email;
        if (!safeEmail) {
            safeEmail = `anon_${userId}@adspilot.local`; // provide a safe dummy email to satisfy unique constraint if actual email is missing
        }

        const canonicalId = await upsertUser(userId, safeEmail, name, image);
        res.json({ ok: true, id: canonicalId });
    } catch (err: any) {
        console.error('[Upsert User]', err.message);
        res.status(500).json({ error: err.message });
    }
});

// ─── POST /api/accounts/auto-connect ─────────────────────────────────────────
// Called by auth.ts signIn event. Discovers + persists all accessible accounts.
router.post('/auto-connect', async (req: Request, res: Response) => {
    const { userId, email, name, image, refreshToken } = req.body;
    if (!userId || !refreshToken) return res.status(400).json({ error: 'userId and refreshToken required' });

    console.log(`[Auto-Connect] Starting for user ${userId}`);

    // Ensure user row exists — use canonical DB id for all subsequent FKs
    let safeEmail = email;
    if (!safeEmail) safeEmail = `anon_${userId}@adspilot.local`;

    let canonicalUserId = userId;
    try {
        canonicalUserId = await upsertUser(userId, safeEmail, name ?? null, image ?? null);
    } catch (err: any) {
        console.warn('[Auto-Connect] User upsert failed:', err.message);
        return res.json({ accounts: [], warning: 'User upsert failed: ' + err.message });
    }

    // Discover accessible customer IDs via REST
    let resourceNames: string[];
    try {
        resourceNames = await listAccessibleCustomers(refreshToken);
    } catch (err: any) {
        console.warn('[Auto-Connect] listAccessibleCustomers failed:', err.message);
        return res.json({ accounts: [], warning: err.message });
    }

    if (resourceNames.length === 0) {
        console.log('[Auto-Connect] No accessible accounts found.');
        return res.json({ accounts: [] });
    }

    const loginCid = (process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID ?? '').replace(/-/g, '');
    console.log(`[Auto-Connect] Found ${resourceNames.length} accounts, upserting…`);

    const encrypted = encrypt(refreshToken);

    const results = await Promise.allSettled(
        resourceNames.map(async (rn) => {
            const cid = rn.split('/')[1];

            // Try to get real name/currency/timezone — fall back to defaults if 403/GAQL unavailable
            let info = { id: cid, name: `Account ${cid}`, currency: 'INR', timezone: 'Asia/Kolkata' };
            try {
                info = await getCustomerInfo(cid, refreshToken, loginCid);
            } catch (e: any) {
                console.warn(`[Auto-Connect] Detail fetch failed for ${cid} (using defaults): ${e.message}`);
            }

            const account = await prisma.googleAdsAccount.upsert({
                where: { googleCustomerId: info.id },
                update: {
                    name: info.name,
                    refreshToken: encrypted,
                    userId: canonicalUserId,
                },
                create: {
                    googleCustomerId: info.id,
                    name: info.name,
                    currency: info.currency,
                    timezone: info.timezone,
                    refreshToken: encrypted,
                    userId: canonicalUserId,
                },
            });

            return {
                id: account.id,
                google_customer_id: account.googleCustomerId,
                name: account.name,
                currency: account.currency,
                timezone: account.timezone
            };
        })
    );

    const accounts = results
        .filter((r): r is PromiseFulfilledResult<any> => r.status === 'fulfilled' && !!r.value)
        .map(r => r.value);

    const failed = results.filter(r => r.status === 'rejected') as PromiseRejectedResult[];
    if (failed.length > 0) {
        failed.forEach(f => console.error('[Auto-Connect] Insert failed:', f.reason?.message));
    }

    console.log(`[Auto-Connect] Upserted ${accounts.length} of ${resourceNames.length} accounts.`);
    res.json({ accounts });
});

// ─── POST /api/accounts/force-register ───────────────────────────────────────
// Bypass for accounts in "Setup in progress" — directly insert a known CID.
router.post('/force-register', async (req: Request, res: Response) => {
    try {
        const { userId, email, name, googleCustomerId, accountName, currency, timezone, refreshToken } = req.body;
        if (!userId || !refreshToken || !googleCustomerId) {
            return res.status(400).json({ error: 'userId, googleCustomerId, and refreshToken required' });
        }

        const cid = googleCustomerId.replace(/-/g, '');
        let safeEmail = email;
        if (!safeEmail) safeEmail = `anon_${userId}@adspilot.local`;

        const canonicalUserId = await upsertUser(userId, safeEmail, name ?? null, null);
        const encrypted = encrypt(refreshToken);

        const account = await prisma.googleAdsAccount.upsert({
            where: { googleCustomerId: cid },
            update: {
                name: accountName ?? `Account ${cid}`,
                refreshToken: encrypted,
                userId: canonicalUserId,
            },
            create: {
                googleCustomerId: cid,
                name: accountName ?? `Account ${cid}`,
                currency: currency ?? 'INR',
                timezone: timezone ?? 'Asia/Kolkata',
                refreshToken: encrypted,
                userId: canonicalUserId,
            },
        });

        console.log(`[Force-Register] CID ${cid} registered for user ${canonicalUserId}`);
        res.json({
            id: account.id,
            google_customer_id: account.googleCustomerId,
            name: account.name,
            currency: account.currency,
            timezone: account.timezone
        });
    } catch (err: any) {
        console.error('[Force-Register]', err.message);
        res.status(500).json({ error: err.message });
    }
});

// ─── GET /api/accounts/discover ──────────────────────────────────────────────
// Always returns 200 — on failure returns {accounts:[], reason} so modal shows manual form.
router.post('/discover', async (req: Request, res: Response) => {
    const refreshToken = req.body.refreshToken as string;
    if (!refreshToken) return res.status(400).json({ error: 'refreshToken required' });

    const loginCid = (process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID ?? '').replace(/-/g, '');

    let resourceNames: string[];
    try {
        resourceNames = await listAccessibleCustomers(refreshToken);
    } catch (err: any) {
        console.warn('[Discover]', err.message);
        return res.json({ accounts: [], reason: err.message });
    }

    if (resourceNames.length === 0) {
        return res.json({ accounts: [], reason: 'No accounts returned by Google Ads API' });
    }

    // Best-effort detail fetch — return CID with defaults if GAQL fails
    const accounts = await Promise.all(
        resourceNames.map(async (rn) => {
            const cid = rn.split('/')[1];
            try {
                const info = await getCustomerInfo(cid, refreshToken, loginCid);
                return { id: info.id, descriptive_name: info.name, currency_code: info.currency, time_zone: info.timezone };
            } catch {
                return { id: cid, descriptive_name: `Account ${cid}`, currency_code: 'INR', time_zone: 'Asia/Kolkata' };
            }
        })
    );

    res.json({ accounts });
});

// ─── GET /api/accounts ───────────────────────────────────────────────────────
router.get('/', async (req: Request, res: Response) => {
    try {
        const userId = req.headers['x-user-id'] as string;
        if (!userId) return res.status(400).json({ error: 'x-user-id header required' });

        // Look up by userId OR by email to handle session id rotation
        const user = await prisma.user.findFirst({
            where: {
                OR: [
                    { id: userId },
                    { email: { equals: await prisma.user.findUnique({ where: { id: userId } }).then(u => u?.email || "NOT_FOUND") } }
                ]
            },
            include: {
                accounts: {
                    orderBy: { createdAt: 'desc' }
                }
            }
        });

        if (!user) return res.json([]);

        const accounts = user.accounts.map(a => ({
            id: a.id,
            google_customer_id: a.googleCustomerId,
            name: a.name,
            currency: a.currency,
            timezone: a.timezone,
            last_synced_at: a.lastSyncedAt,
            created_at: a.createdAt
        }));

        res.json(accounts);
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

// ─── DELETE /api/accounts/:id ─────────────────────────────────────────────────
router.delete('/:id', async (req: Request, res: Response) => {
    try {
        await prisma.googleAdsAccount.delete({ where: { id: req.params.id } });
        res.json({ ok: true });
    } catch (err: any) {
        if (err.code === 'P2025') return res.status(404).json({ error: 'Account not found' });
        res.status(500).json({ error: err.message });
    }
});

// ─── POST /api/accounts/:id/sync ─────────────────────────────────────────────
router.post('/:id/sync', async (req: Request, res: Response) => {
    try {
        const { syncAllForAccount } = await import('../workers/sync');
        syncAllForAccount(req.params.id).catch(console.error);
        res.json({ message: 'Sync started' });
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

export default router;
