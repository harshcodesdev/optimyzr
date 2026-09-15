import { Router, Request, Response } from 'express';
import { prisma } from '../db';

const router = Router();

// GET /api/campaigns - list campaigns for account
router.get('/', async (req: Request, res: Response) => {
    try {
        const { accountId, status } = req.query;
        if (!accountId) return res.status(400).json({ error: 'accountId required' });

        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

        const currentMonth = new Date();
        currentMonth.setDate(1);
        currentMonth.setHours(0, 0, 0, 0);

        const whereClause: any = { accountId: accountId as string };
        if (status) {
            whereClause.status = status as string;
        }

        const campaigns = await prisma.campaign.findMany({
            where: whereClause,
            include: {
                dailyMetrics: {
                    where: { date: { gte: thirtyDaysAgo } },
                },
                budgetPacings: {
                    where: { month: currentMonth },
                    take: 1,
                },
            },
        });

        const mapped = campaigns.map(c => {
            let totalClicks = 0;
            let totalImpressions = 0;
            let totalCostMicros = 0n;
            let totalConversions = 0;
            let totalConversionValue = 0;

            for (const m of c.dailyMetrics) {
                totalClicks += m.clicks;
                totalImpressions += m.impressions;
                totalCostMicros += BigInt(m.costMicros);
                totalConversions += m.conversions;
                totalConversionValue += m.conversionValue;
            }

            const cost = Number(totalCostMicros) / 1_000_000;

            const avgCtr = totalImpressions > 0 ? (totalClicks / totalImpressions) * 100 : 0;
            const avgCpcMicros = totalClicks > 0 ? Number(totalCostMicros) / totalClicks : 0;
            const avgCpa = totalConversions > 0 ? cost / totalConversions : 0;
            const roas = cost > 0 ? totalConversionValue / cost : 0;

            const pacing = c.budgetPacings[0];

            return {
                id: c.id,
                google_id: c.googleId,
                name: c.name,
                status: c.status,
                channel_type: c.channelType,
                bidding_strategy: c.biddingStrategy,
                daily_budget_micros: c.dailyBudgetMicros.toString(),
                created_at: c.createdAt,
                total_clicks: totalClicks,
                total_impressions: totalImpressions,
                total_cost_micros: totalCostMicros.toString(),
                total_conversions: totalConversions,
                total_conversion_value: totalConversionValue,
                avg_ctr: Number(avgCtr.toFixed(2)),
                avg_cpc_micros: avgCpcMicros,
                avg_cpa: avgCpa,
                roas: roas,
                pacing_status: pacing?.pacingStatus || null,
                pacing_pct: pacing?.pacingPct || null,
                projected_spend: pacing?.projectedSpend || null,
                target_budget: pacing?.targetBudget || null,
            };
        });

        // Sort by cost descending (like original SQL)
        mapped.sort((a, b) => Number(b.total_cost_micros) - Number(a.total_cost_micros));

        res.json(mapped);
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/campaigns/:id - single campaign with ad groups
router.get('/:id', async (req: Request, res: Response) => {
    try {
        const campaign = await prisma.campaign.findUnique({
            where: { id: req.params.id },
        });

        if (!campaign) return res.status(404).json({ error: 'Campaign not found' });

        const adGroups = await prisma.adGroup.findMany({
            where: { campaignId: req.params.id },
            include: {
                _count: {
                    select: { keywords: true },
                },
            },
            orderBy: { name: 'asc' },
        });

        const mappedAdGroups = adGroups.map(ag => ({
            id: ag.id,
            google_id: ag.googleId,
            name: ag.name,
            status: ag.status,
            cpc_bid_micros: ag.cpcBidMicros?.toString(),
            campaign_id: ag.campaignId,
            created_at: ag.createdAt,
            keyword_count: ag._count.keywords,
        }));

        res.json({
            id: campaign.id,
            google_id: campaign.googleId,
            name: campaign.name,
            status: campaign.status,
            channel_type: campaign.channelType,
            bidding_strategy: campaign.biddingStrategy,
            daily_budget_micros: campaign.dailyBudgetMicros.toString(),
            account_id: campaign.accountId,
            created_at: campaign.createdAt,
            updated_at: campaign.updatedAt,
            adGroups: mappedAdGroups,
        });
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

// PATCH /api/campaigns/:id/status
router.patch('/:id/status', async (req: Request, res: Response) => {
    try {
        const { status, accountId } = req.body;
        if (!['ENABLED', 'PAUSED'].includes(status)) {
            return res.status(400).json({ error: 'Invalid status' });
        }

        const campaign = await prisma.campaign.update({
            where: { id: req.params.id },
            data: { status },
        });

        // Mutate in Google Ads via REST (once developer token is approved)
        try {
            const { getCustomerForAccount } = await import('../utils/google-ads-rest');
            const customer = await getCustomerForAccount(accountId);
            console.log(`[Ads] Would mutate campaign ${campaign.googleId} status → ${status}`);
            // REST mutation: POST /customers/{cid}/campaigns:mutate
        } catch (e: any) {
            console.warn('[Ads] Campaign status mutation skipped:', e.message);
        }

        res.json({ success: true, status });
    } catch (err: any) {
        if (err.code === 'P2025') return res.status(404).json({ error: 'Campaign not found' });
        res.status(500).json({ error: err.message });
    }
});

// PATCH /api/campaigns/:id/budget
router.patch('/:id/budget', async (req: Request, res: Response) => {
    try {
        const { dailyBudgetMicros, accountId } = req.body;

        const campaign = await prisma.campaign.update({
            where: { id: req.params.id },
            data: { dailyBudgetMicros: BigInt(dailyBudgetMicros) },
        });

        try {
            const { getCustomerForAccount } = await import('../utils/google-ads-rest');
            const customer = await getCustomerForAccount(accountId);
            console.log('[Ads] Would mutate budget for campaign:', campaign.googleId);
        } catch (e: any) {
            console.warn('[Ads] Budget mutation skipped:', e.message);
        }

        res.json({ success: true, dailyBudgetMicros });
    } catch (err: any) {
        if (err.code === 'P2025') return res.status(404).json({ error: 'Campaign not found' });
        res.status(500).json({ error: err.message });
    }
});

// GET /api/campaigns/:id/keywords
router.get('/:id/keywords', async (req: Request, res: Response) => {
    try {
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

        const keywords = await prisma.keyword.findMany({
            where: { adGroup: { campaignId: req.params.id } },
            include: {
                adGroup: { select: { name: true } },
                dailyMetrics: {
                    where: { date: { gte: thirtyDaysAgo } },
                },
            },
        });

        const mapped = keywords.map(k => {
            let totalClicks = 0;
            let totalImpressions = 0;
            let totalCostMicros = 0n;
            let totalConversions = 0;

            for (const m of k.dailyMetrics) {
                totalClicks += m.clicks;
                totalImpressions += m.impressions;
                totalCostMicros += BigInt(m.costMicros);
                totalConversions += m.conversions;
            }

            return {
                id: k.id,
                google_id: k.googleId,
                text: k.text,
                match_type: k.matchType,
                status: k.status,
                cpc_bid_micros: k.cpcBidMicros?.toString(),
                quality_score: k.qualityScore,
                ad_group_id: k.adGroupId,
                created_at: k.createdAt,
                updated_at: k.updatedAt,
                ad_group_name: k.adGroup.name,
                total_clicks: totalClicks,
                total_impressions: totalImpressions,
                total_cost_micros: totalCostMicros.toString(),
                total_conversions: totalConversions,
            };
        });

        // Sort by cost descending
        mapped.sort((a, b) => Number(b.total_cost_micros) - Number(a.total_cost_micros));

        res.json(mapped);
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

export default router;
