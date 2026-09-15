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

// POST /api/ngrams/add-negatives
router.post('/add-negatives', async (req: Request, res: Response) => {
    try {
        const { accountId, terms, campaignIds, matchType = 'PHRASE', campaignLevel = true } = req.body;

        // Get customer
        const { getCustomerForAccount } = await import('../utils/google-ads-rest');
        const customer = await getCustomerForAccount(accountId);

        // Get campaign google IDs
        const campaigns = await prisma.campaign.findMany({
            where: { id: { in: campaignIds } },
            select: { id: true, googleId: true },
        });

        const mutations = [];
        for (const campaign of campaigns) {
            for (const term of terms) {
                mutations.push({
                    create: {
                        resource_name: `customers/${process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID}/campaignCriteria/temp`,
                        campaign: `customers/${process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID}/campaigns/${campaign.googleId}`,
                        negative: true,
                        keyword: {
                            text: term,
                            match_type: matchType === 'PHRASE' ? 3 : 2, // PHRASE=3, EXACT=2
                        },
                    },
                });
            }
        }

        try {
            await (customer as any).campaignCriteria.mutate(mutations);
        } catch (e: any) {
            console.warn('Google Ads negative keyword mutation:', e.message);
        }

        res.json({ success: true, termsAdded: terms.length, campaignsAffected: campaigns.length });
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/ngrams/create-keyword
router.post('/create-keyword', async (req: Request, res: Response) => {
    try {
        const { accountId, adGroupId, text, matchType, bidMicros } = req.body;

        const adGroup = await prisma.adGroup.findUnique({
            where: { id: adGroupId },
            include: { campaign: true },
        });

        if (!adGroup) return res.status(404).json({ error: 'Ad group not found' });

        const { getCustomerForAccount } = await import('../utils/google-ads-rest');
        const customer = await getCustomerForAccount(accountId);

        try {
            await (customer as any).adGroupCriteria.mutate([{
                create: {
                    ad_group: `customers/${process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID}/adGroups/${adGroup.googleId}`,
                    keyword: {
                        text,
                        match_type: matchType === 'EXACT' ? 2 : matchType === 'PHRASE' ? 3 : 4, // EXACT/PHRASE/BROAD
                    },
                    cpc_bid_micros: bidMicros,
                    status: 2, // ENABLED
                },
            }]);
        } catch (e: any) {
            console.warn('Google Ads keyword creation:', e.message);
        }

        // Also insert into local DB
        const googleId = 'temp_' + Date.now();
        try {
            await prisma.keyword.create({
                data: {
                    googleId,
                    text,
                    matchType,
                    status: 'ENABLED',
                    cpcBidMicros: bidMicros ? BigInt(bidMicros) : null,
                    adGroupId,
                },
            });
        } catch (e: any) {
            // Ignore unique constraint violations (ON CONFLICT DO NOTHING equivalent)
            if (e.code !== 'P2002') throw e;
        }

        res.json({ success: true, text, matchType });
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

export default router;
