import { Router, Request, Response } from 'express';
import { prisma } from '../db';

const router = Router();

// GET /api/pacing - portfolio view
// GET /api/pacing - portfolio view
router.get('/', async (req: Request, res: Response) => {
    try {
        const { accountId } = req.query;
        if (!accountId) return res.status(400).json({ error: 'accountId required' });

        const now = new Date();
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(now.getDate() - 30);

        const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
        const daysElapsed = now.getDate();

        const campaigns = await prisma.campaign.findMany({
            where: { accountId: accountId as string, status: { not: 'REMOVED' } },
            include: {
                budgetPacings: {
                    where: { month: startOfMonth },
                },
                dailyMetrics: {
                    where: { date: { gte: thirtyDaysAgo } },
                    orderBy: { date: 'asc' },
                    select: {
                        date: true,
                        costMicros: true,
                    },
                },
            },
        });

        const mapped = campaigns.map(c => {
            const bp = c.budgetPacings[0] || null;

            const sparkData = c.dailyMetrics.map(m => ({
                date: m.date.toISOString().split('T')[0],
                cost: m.costMicros.toString(),
            }));

            const spent = bp ? Number(bp.spentSoFar) : 0;
            const runRate = daysElapsed > 0 ? spent / daysElapsed : 0;

            return {
                id: c.id,
                status: bp?.pacingStatus || 'UNKNOWN',
                monthly_budget_micros: bp ? bp.targetBudget.toString() : '0',
                spent_micros: spent.toString(),
                projected_spend_micros: bp ? bp.projectedSpend.toString() : '0',
                run_rate_micros: Math.round(runRate).toString(),
                days_elapsed: daysElapsed,
                days_in_month: daysInMonth,
                campaign: {
                    id: c.id,
                    name: c.name,
                    daily_budget_micros: c.dailyBudgetMicros.toString(),
                },
                spark_data: sparkData,
            };
        });

        const statusOrder: Record<string, number> = {
            'CRITICAL_OVER': 1,
            'AHEAD': 2,
            'ON_TRACK': 3,
            'BEHIND': 4,
            'SLOW': 5,
            'UNKNOWN': 6,
        };

        mapped.sort((a, b) => {
            const sortA = statusOrder[a.status] || 6;
            const sortB = statusOrder[b.status] || 6;
            return sortA - sortB;
        });

        res.json(mapped);
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/pacing/:campaignId
router.get('/:campaignId', async (req: Request, res: Response) => {
    try {
        const now = new Date();
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
        const daysElapsed = now.getDate();

        const campaign = await prisma.campaign.findUnique({
            where: { id: req.params.campaignId },
            include: {
                budgetPacings: {
                    where: { month: startOfMonth },
                },
                dailyMetrics: {
                    where: { date: { gte: startOfMonth } },
                    orderBy: { date: 'asc' },
                    select: {
                        date: true,
                        costMicros: true,
                    },
                },
            },
        });

        if (!campaign) {
            return res.status(404).json({ error: 'Campaign not found' });
        }

        const bp = campaign.budgetPacings[0];
        const spent = bp ? Number(bp.spentSoFar) : 0;
        const runRate = daysElapsed > 0 ? spent / daysElapsed : 0;

        let pacing = null;
        if (bp) {
            pacing = {
                id: bp.id,
                status: bp.pacingStatus,
                monthly_budget_micros: bp.targetBudget.toString(),
                spent_micros: spent.toString(),
                projected_spend_micros: bp.projectedSpend.toString(),
                run_rate_micros: Math.round(runRate).toString(),
                days_elapsed: daysElapsed,
                days_in_month: daysInMonth,
                campaign: {
                    id: campaign.id,
                    name: campaign.name,
                    daily_budget_micros: campaign.dailyBudgetMicros.toString(),
                },
                updated_at: bp.updatedAt,
            };
        }

        const dailySpend = campaign.dailyMetrics.map(m => ({
            date: m.date.toISOString().split('T')[0],
            cost_micros: m.costMicros.toString(),
        }));

        res.json({
            pacing,
            dailySpend,
        });
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});


// POST /api/pacing/recalculate
router.post('/recalculate', async (req: Request, res: Response) => {
    try {
        const { accountId } = req.body;
        const { recalculatePacingForAccount } = await import('../analytics/budget-pacing');
        await recalculatePacingForAccount(accountId);
        res.json({ success: true });
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

export default router;
