import { Router, Request, Response } from 'express';
import { prisma } from '../db';

const router = Router();

// GET /api/insights
router.get('/', async (req: Request, res: Response) => {
    try {
        const { accountId, type, severity, unread, limit = '20', offset = '0' } = req.query;
        if (!accountId) return res.status(400).json({ error: 'accountId required' });

        const whereClause: any = {
            accountId: accountId as string,
            isDismissed: false
        };

        if (type) whereClause.type = type as string;
        if (severity) whereClause.severity = severity as string;
        if (unread === 'true') whereClause.isRead = false;

        const [insights, unreadCount] = await Promise.all([
            prisma.insight.findMany({
                where: whereClause,
                // Prisma doesn't support custom ENUM sorting out of the box easily without queryRaw,
                // but we can sort in memory since limit is usually small.
                // We'll sort by createdAt desc first, then map and sort.
                orderBy: { createdAt: 'desc' },
                take: parseInt(limit as string, 10),
                skip: parseInt(offset as string, 10),
            }),
            prisma.insight.count({
                where: { accountId: accountId as string, isDismissed: false, isRead: false },
            }),
        ]);

        const severityOrder: Record<string, number> = { 'HIGH': 1, 'MEDIUM': 2, 'LOW': 3 };
        insights.sort((a, b) => {
            const aSev = severityOrder[a.severity] || 3;
            const bSev = severityOrder[b.severity] || 3;
            if (aSev !== bSev) return aSev - bSev;
            return b.createdAt.getTime() - a.createdAt.getTime();
        });

        // Map camelCase to snake_case for frontend
        const mappedInsights = insights.map(i => ({
            ...i,
            entity_type: i.entityType,
            entity_id: i.entityId,
            is_read: i.isRead,
            is_dismissed: i.isDismissed,
            applied_at: i.appliedAt,
            account_id: i.accountId,
            created_at: i.createdAt,
        }));

        res.json({
            insights: mappedInsights,
            unreadCount,
        });
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

// PUT /api/insights/:id/read
router.put('/:id/read', async (req: Request, res: Response) => {
    try {
        await prisma.insight.update({
            where: { id: req.params.id },
            data: { isRead: true },
        });
        res.json({ success: true });
    } catch (err: any) {
        if (err.code === 'P2025') return res.status(404).json({ error: 'Insight not found' });
        res.status(500).json({ error: err.message });
    }
});

// PUT /api/insights/read-all
router.put('/read-all', async (req: Request, res: Response) => {
    try {
        const { accountId } = req.body;
        if (!accountId) return res.status(400).json({ error: 'accountId required' });

        await prisma.insight.updateMany({
            where: { accountId: accountId as string },
            data: { isRead: true },
        });
        res.json({ success: true });
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

// PUT /api/insights/:id/dismiss
router.put('/:id/dismiss', async (req: Request, res: Response) => {
    try {
        await prisma.insight.update({
            where: { id: req.params.id },
            data: { isDismissed: true },
        });
        res.json({ success: true });
    } catch (err: any) {
        if (err.code === 'P2025') return res.status(404).json({ error: 'Insight not found' });
        res.status(500).json({ error: err.message });
    }
});

// POST /api/insights/:id/apply - apply a recommendation
router.post('/:id/apply', async (req: Request, res: Response) => {
    try {
        const { accountId } = req.body;

        const insight = await prisma.insight.update({
            where: { id: req.params.id },
            data: {
                appliedAt: new Date(),
                isRead: true
            },
        });

        // Map camelCase to snake_case for frontend
        const mappedInsight = {
            ...insight,
            entity_type: insight.entityType,
            entity_id: insight.entityId,
            is_read: insight.isRead,
            is_dismissed: insight.isDismissed,
            applied_at: insight.appliedAt,
            account_id: insight.accountId,
            created_at: insight.createdAt,
        };

        res.json({ success: true, insight: mappedInsight, accountId });
    } catch (err: any) {
        if (err.code === 'P2025') return res.status(404).json({ error: 'Insight not found' });
        res.status(500).json({ error: err.message });
    }
});

// POST /api/insights/generate - trigger AI insight generation for account
router.post('/generate', async (req: Request, res: Response) => {
    try {
        const { accountId } = req.body;
        const { runIntelligence } = await import('../intelligence/runner');
        runIntelligence(accountId).catch(console.error); // fire and forget
        res.json({ message: 'Intelligence generation started' });
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

export default router;
