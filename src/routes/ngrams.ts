import { Router, Request, Response } from 'express';
import { prisma } from '../db';

const router = Router();

// POST /api/ngrams/analyze
router.post('/analyze', async (req: Request, res: Response) => {
    try {
        const { accountId, campaignIds, dateRange, n = [1, 2, 3], minImpressions = 10 } = req.body;

        const startDateStr = dateRange?.start || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
        const endDateStr = dateRange?.end || new Date().toISOString().split('T')[0];

        const startDate = new Date(startDateStr);
        const endDate = new Date(endDateStr);

        const whereClause: any = {
            campaign: { accountId: accountId as string },
            snapshotDate: { gte: startDate, lte: endDate },
        };

        if (campaignIds && campaignIds.length > 0) {
            whereClause.campaignId = { in: campaignIds };
        }

        const snapshots = await prisma.searchTermSnapshot.findMany({
            where: whereClause,
            select: {
                searchTerm: true,
                clicks: true,
                impressions: true,
                costMicros: true,
                conversions: true,
            },
        });

        // Match original schema return properties
        const searchTerms = snapshots.map(s => ({
            search_term: s.searchTerm,
            clicks: s.clicks,
            impressions: s.impressions,
            cost_micros: Number(s.costMicros),
            conversions: s.conversions,
            ctr: s.impressions > 0 ? s.clicks / s.impressions : 0,
        }));

        // Get account average metrics for signal classification
        const agg = await prisma.campaignMetric.aggregate({
            _sum: {
                clicks: true,
                costMicros: true,
                conversions: true,
            },
            where: {
                campaign: { accountId: accountId as string },
                date: { gte: startDate },
            },
        });

        const totalConversions = agg._sum.conversions || 0;
        const totalClicks = agg._sum.clicks || 0;
        const totalCostMicros = Number(agg._sum.costMicros || 0n);

        const accountAvgCpa = totalConversions > 0 ? (totalCostMicros / 1000000) / totalConversions : 20;
        const accountAvgCvr = totalClicks > 0 ? totalConversions / totalClicks : 0.03;

        const { extractNGrams, classifyNGrams } = await import('../analytics/ngram');

        const results: Record<string, unknown>[] = [];

        for (const nVal of (Array.isArray(n) ? n : [n])) {
            const ngrams = extractNGrams(searchTerms, nVal, parseInt(minImpressions as string, 10));
            const classified = classifyNGrams(ngrams, accountAvgCpa, accountAvgCvr);
            results.push(...classified.map(ng => ({ ...ng, n: nVal })));
        }

        // Sort by cost descending
        results.sort((a: any, b: any) => Number(b.cost_micros) - Number(a.cost_micros));

        res.json({ ngrams: results, count: results.length, accountAvgCpa, accountAvgCvr });
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

router.post('/add-negatives', (_req, res) => {
    res.status(501).json({ error: 'Google Ads negative keyword creation is not implemented' });
});
router.post('/create-keyword', (_req, res) => {
    res.status(501).json({ error: 'Google Ads keyword creation is not implemented' });
});

export default router;
