import { Router, Request, Response } from 'express';
import { prisma } from '../db';

const router = Router();

// GET /api/metrics/dashboard - command center KPIs
router.get('/dashboard', async (req: Request, res: Response) => {
  try {
    const { accountId, days = '30' } = req.query;
    if (!accountId) return res.status(400).json({ error: 'accountId required' });

    const daysInt = parseInt(days as string, 10);
    const prevDaysInt = daysInt * 2;

    const now = new Date();
    const startCurrent = new Date();
    startCurrent.setDate(now.getDate() - daysInt);

    const startPrev = new Date();
    startPrev.setDate(now.getDate() - prevDaysInt);

    const [currAgg, prevAgg, timeSeriesData, alertCount] = await Promise.all([
      prisma.campaignMetric.aggregate({
        _sum: {
          costMicros: true,
          clicks: true,
          impressions: true,
          conversions: true,
          conversionValue: true,
        },
        where: {
          campaign: { accountId: accountId as string },
          date: { gte: startCurrent },
        },
      }),
      prisma.campaignMetric.aggregate({
        _sum: {
          costMicros: true,
          conversions: true,
          conversionValue: true,
        },
        where: {
          campaign: { accountId: accountId as string },
          date: { gte: startPrev, lt: startCurrent },
        },
      }),
      prisma.campaignMetric.groupBy({
        by: ['date'],
        _sum: {
          clicks: true,
          impressions: true,
          costMicros: true,
          conversions: true,
        },
        where: {
          campaign: { accountId: accountId as string },
          date: { gte: startCurrent },
        },
        orderBy: { date: 'asc' },
      }),
      prisma.alert.count({
        where: { accountId: accountId as string, isResolved: false },
      }),
    ]);

    const formatAgg = (agg: any) => {
      const costMicros = Number(agg._sum.costMicros || 0n);
      const conversions = agg._sum.conversions || 0;
      const conversionValue = agg._sum.conversionValue || 0;
      const clicks = agg._sum.clicks || 0;
      const impressions = agg._sum.impressions || 0;

      const cpa = conversions > 0 ? (costMicros / 1000000) / conversions : 0;
      const roas = costMicros > 0 ? conversionValue / (costMicros / 1000000) : 0;
      let ctr = 0;
      if (impressions !== undefined) {
        ctr = impressions > 0 ? (clicks / impressions) * 100 : 0;
      }

      return {
        total_cost_micros: costMicros,
        total_clicks: clicks,
        total_impressions: impressions,
        total_conversions: conversions,
        total_conversion_value: conversionValue,
        cpa,
        roas,
        ctr,
      };
    };

    const curr = formatAgg(currAgg);
    const prev = formatAgg(prevAgg);

    const calcDelta = (currentVal: number, prevVal: number) =>
      prevVal > 0 ? ((currentVal - prevVal) / prevVal * 100) : 0;

    const mappedTimeSeries = timeSeriesData.map(t => {
      const dateStr = t.date.toISOString().split('T')[0];
      const clicks = t._sum.clicks || 0;
      const impressions = t._sum.impressions || 0;
      const costMicros = Number(t._sum.costMicros || 0n);
      const conversions = t._sum.conversions || 0;

      const ctr = impressions > 0 ? (clicks / impressions) * 100 : 0;
      const cpa = conversions > 0 ? (costMicros / 1000000) / conversions : 0;

      return {
        date: dateStr,
        clicks,
        impressions,
        cost_micros: costMicros.toString(), // ensure big numbers pass nicely as strings
        conversions,
        ctr,
        cpa,
      };
    });

    res.json({
      current: curr,
      previous: prev,
      deltas: {
        cost: calcDelta(curr.total_cost_micros, prev.total_cost_micros),
        conversions: calcDelta(curr.total_conversions, prev.total_conversions),
        cpa: calcDelta(curr.cpa, prev.cpa),
        roas: calcDelta(curr.roas, prev.roas),
      },
      timeSeries: mappedTimeSeries,
      activeAlerts: alertCount,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/metrics/campaigns/:id - daily metrics for a campaign
router.get('/campaigns/:id', async (req: Request, res: Response) => {
  try {
    const { days = '30' } = req.query;
    const daysInt = parseInt(days as string, 10);

    const startRange = new Date();
    startRange.setDate(startRange.getDate() - daysInt);

    const metrics = await prisma.campaignMetric.findMany({
      where: {
        campaignId: req.params.id,
        date: { gte: startRange },
      },
      orderBy: { date: 'asc' },
    });

    const mapped = metrics.map(m => ({
      date: m.date.toISOString().split('T')[0],
      clicks: m.clicks,
      impressions: m.impressions,
      cost_micros: m.costMicros.toString(),
      conversions: m.conversions,
      conversion_value: m.conversionValue,
      ctr: m.impressions > 0 ? (m.clicks / m.impressions) * 100 : 0,
      avg_cpc_micros: m.clicks > 0 ? Number(m.costMicros) / m.clicks : 0,
    }));

    res.json(mapped);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
