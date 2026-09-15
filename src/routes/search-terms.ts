import { Router, Request, Response } from 'express';
import { prisma } from '../db';

const router = Router();

// GET /api/search-terms
router.get('/', async (req: Request, res: Response) => {
  try {
    const { accountId, campaignId, dateRange, limit = '100' } = req.query;
    if (!accountId) return res.status(400).json({ error: 'accountId required' });

    const startDateStr = (dateRange as any)?.start || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const endDateStr = (dateRange as any)?.end || new Date().toISOString().split('T')[0];

    const startDate = new Date(startDateStr);
    const endDate = new Date(endDateStr);

    const whereClause: any = {
      campaign: { accountId: accountId as string },
      snapshotDate: { gte: startDate, lte: endDate },
    };

    if (campaignId) {
      whereClause.campaignId = campaignId as string;
    }

    const grouped = await prisma.searchTermSnapshot.groupBy({
      by: ['searchTerm', 'campaignId'],
      _sum: {
        clicks: true,
        impressions: true,
        costMicros: true,
        conversions: true,
      },
      having: {
        impressions: {
          _sum: { gte: 5 },
        },
      },
      where: whereClause,
    });

    // Sort descending by cost_micros in memory
    grouped.sort((a, b) => {
      const costA = Number(a._sum.costMicros || 0n);
      const costB = Number(b._sum.costMicros || 0n);
      return costB - costA;
    });

    const limited = grouped.slice(0, parseInt(limit as string, 10));

    // Get campaign names
    const campaignIds = [...new Set(limited.map(g => g.campaignId))];
    const campaigns = await prisma.campaign.findMany({
      where: { id: { in: campaignIds } },
      select: { id: true, name: true },
    });
    const campaignDict = Object.fromEntries(campaigns.map(c => [c.id, c.name]));

    const results = limited.map(g => {
      const clicks = g._sum.clicks || 0;
      const impressions = g._sum.impressions || 0;
      const costMicros = Number(g._sum.costMicros || 0n);
      const conversions = g._sum.conversions || 0;

      const ctr = impressions > 0 ? (clicks / impressions) * 100 : 0;
      const cpa = conversions > 0 ? (costMicros / 1000000) / conversions : 0;

      return {
        search_term: g.searchTerm,
        clicks,
        impressions,
        cost_micros: costMicros.toString(),
        conversions,
        ctr,
        cpa,
        campaign_id: g.campaignId,
        campaign_name: campaignDict[g.campaignId] || 'Unknown Campaign',
      };
    });

    res.json(results);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
