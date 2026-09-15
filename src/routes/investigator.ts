import { Router, Request, Response } from 'express';
import { prisma } from '../db';

const router = Router();

// POST /api/investigator/decompose
router.post('/decompose', async (req: Request, res: Response) => {
  try {
    const { accountId, campaignId, periodA, periodB, metric = 'conversions' } = req.body;

    const fetchMetrics = async (start: string, end: string) => {
      const startDate = new Date(start);
      const endDate = new Date(end);

      const whereClause: any = {
        date: { gte: startDate, lte: endDate },
      };

      if (campaignId) {
        whereClause.campaignId = campaignId;
      } else {
        whereClause.campaign = { accountId };
      }

      const agg = await prisma.campaignMetric.aggregate({
        _sum: {
          clicks: true,
          impressions: true,
          costMicros: true,
          conversions: true,
          conversionValue: true,
        },
        where: whereClause,
      });

      const clicks = agg._sum.clicks || 0;
      const impressions = agg._sum.impressions || 0;
      const costMicros = Number(agg._sum.costMicros || 0n);
      const conversions = agg._sum.conversions || 0;
      const conversionValue = agg._sum.conversionValue || 0;

      const ctr = impressions > 0 ? clicks / impressions : 0;
      const cvr = clicks > 0 ? conversions / clicks : 0;
      const avgCpcMicros = clicks > 0 ? costMicros / clicks : 0;

      return {
        clicks,
        impressions,
        cost_micros: costMicros,
        conversions,
        conversion_value: conversionValue,
        ctr,
        cvr,
        avg_cpc_micros: avgCpcMicros,
      };
    };

    const [a, b] = await Promise.all([
      fetchMetrics(periodA.start, periodA.end),
      fetchMetrics(periodB.start, periodB.end),
    ]);

    // Decompose based on selected metric
    const { decomposeMetric } = await import('../analytics/investigator');
    const decomposition = decomposeMetric(a, b, metric as string);

    // Gemini explanation
    let geminiSummary = null;
    try {
      const { explainDecomposition } = await import('../intelligence/ai-explainer');
      geminiSummary = await explainDecomposition(decomposition, metric as string, periodA, periodB);
    } catch (_e) {
      geminiSummary = null;
    }

    res.json({
      periodA: { ...a, dateRange: periodA },
      periodB: { ...b, dateRange: periodB },
      decomposition,
      metric,
      geminiSummary,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/investigator/top-movers
router.get('/top-movers', async (req: Request, res: Response) => {
  try {
    const { accountId, metric = 'conversions', level = 'campaign', days = '7' } = req.query;
    if (!accountId) return res.status(400).json({ error: 'accountId required' });

    const daysInt = parseInt(days as string, 10);
    const metricCol = metric as keyof Omit<import('@prisma/client').CampaignMetric, 'id' | 'campaignId' | 'date'>;

    const now = new Date();
    const startNow = new Date();
    startNow.setDate(now.getDate() - daysInt);

    const startPrev = new Date();
    startPrev.setDate(now.getDate() - daysInt * 2);

    if (level === 'campaign') {
      const campaigns = await prisma.campaign.findMany({
        where: { accountId: accountId as string },
        include: {
          dailyMetrics: {
            where: { date: { gte: startPrev } },
          },
        },
      });

      const movers = campaigns.map(c => {
        let valueNow = 0;
        let valuePrev = 0;

        for (const m of c.dailyMetrics) {
          const dt = m.date.getTime();
          const valStr = m[metricCol];
          let val = 0;
          if (typeof valStr === 'bigint') val = Number(valStr);
          else if (typeof valStr === 'number') val = valStr;

          if (dt >= startNow.getTime()) {
            valueNow += val;
          } else if (dt >= startPrev.getTime() && dt < startNow.getTime()) {
            valuePrev += val;
          }
        }

        const delta = valueNow - valuePrev;
        const deltaPct = valuePrev > 0 ? (delta / valuePrev) * 100 : 0;

        return {
          id: c.id,
          name: c.name,
          status: c.status,
          value_now: valueNow,
          value_prev: valuePrev,
          delta,
          delta_pct: deltaPct,
        };
      });

      // Sort by absolute delta
      movers.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
      res.json(movers.slice(0, 10));

    } else {
      // ad group level stub
      const adGroups = await prisma.adGroup.findMany({
        where: { campaign: { accountId: accountId as string } },
        include: { campaign: { select: { name: true } } },
        take: 10,
      });

      const movers = adGroups.map(ag => ({
        id: ag.id,
        name: ag.name,
        campaign_name: ag.campaign.name,
        value_now: 0,
        value_prev: 0,
        delta: 0,
        delta_pct: 0,
      }));

      res.json(movers);
    }

  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
