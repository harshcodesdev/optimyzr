import { Router, Request, Response } from 'express';
import { prisma } from '../db';

const router = Router();

// GET /api/alerts
router.get('/', async (req: Request, res: Response) => {
    try {
        const { accountId, resolved, limit = '50' } = req.query;
        if (!accountId) return res.status(400).json({ error: 'accountId required' });

        const isResolved = resolved === 'true';
        const limitNum = parseInt(limit as string, 10);

        const [alerts, unresolvedCount, highSeverityUnresolvedCount] = await Promise.all([
            prisma.alert.findMany({
                where: { accountId: accountId as string, isResolved },
                orderBy: { createdAt: 'desc' },
                take: limitNum,
            }),
            prisma.alert.count({
                where: { accountId: accountId as string, isResolved: false },
            }),
            prisma.alert.count({
                where: { accountId: accountId as string, isResolved: false, severity: 'HIGH' },
            }),
        ]);

        // Map camelCase to snake_case for frontend compatibility
        const mappedAlerts = alerts.map(a => ({
            ...a,
            entity_type: a.entityType,
            entity_id: a.entityId,
            entity_name: a.entityName,
            is_resolved: a.isResolved,
            resolved_at: a.resolvedAt,
            account_id: a.accountId,
            created_at: a.createdAt,
        }));

        res.json({
            alerts: mappedAlerts,
            counts: {
                unresolved: unresolvedCount,
                high_severity: highSeverityUnresolvedCount,
            },
        });
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

// PUT /api/alerts/:id/resolve
router.put('/:id/resolve', async (req: Request, res: Response) => {
    try {
        await prisma.alert.update({
            where: { id: req.params.id },
            data: { isResolved: true, resolvedAt: new Date() },
        });
        res.json({ success: true });
    } catch (err: any) {
        if (err.code === 'P2025') return res.status(404).json({ error: 'Alert not found' });
        res.status(500).json({ error: err.message });
    }
});

export default router;
