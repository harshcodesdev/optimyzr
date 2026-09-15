import { prisma } from '../db';
import { getCustomerForAccount } from '../utils/google-ads-rest';

export async function syncCampaignMetrics(accountId: string): Promise<void> {
    console.log(`[Sync] Campaign metrics for account ${accountId}`);
    try {
        const customer = await getCustomerForAccount(accountId);

        // Get last 3 days of campaign metrics
        const endDate = new Date();
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - 3);

        const fmt = (d: Date) => d.toISOString().split('T')[0];

        const rows = await customer.query<{
            campaign: { id: string; name: string; status: string; advertising_channel_type: string; bidding_strategy_type: string };
            campaign_budget: { amount_micros: bigint };
            metrics: { clicks: number; impressions: number; cost_micros: bigint; conversions: number; conversions_value: number; ctr: number; average_cpc: bigint };
            segments: { date: string };
        }>(`
      SELECT
        campaign.id, campaign.name, campaign.status,
        campaign.advertising_channel_type,
        campaign.bidding_strategy_type,
        campaign_budget.amount_micros,
        metrics.clicks, metrics.impressions, metrics.cost_micros,
        metrics.conversions, metrics.conversions_value,
        metrics.ctr, metrics.average_cpc,
        segments.date
      FROM campaign
      WHERE segments.date BETWEEN '${fmt(startDate)}' AND '${fmt(endDate)}'
        AND campaign.status != 'REMOVED'
      ORDER BY segments.date DESC
    `) as unknown as any[];

        // Get account's DB record
        const account = await prisma.googleAdsAccount.findUnique({
            where: { id: accountId }
        });
        if (!account) return;

        for (const row of rows) {
            // Upsert campaign
            const camp = await prisma.campaign.upsert({
                where: {
                    googleId_accountId: {
                        googleId: row.campaign.id.toString(),
                        accountId,
                    }
                },
                update: {
                    name: row.campaign.name,
                    status: row.campaign.status,
                    channelType: row.campaign.advertising_channel_type || 'SEARCH',
                    biddingStrategy: row.campaign.bidding_strategy_type || 'MANUAL_CPC',
                    dailyBudgetMicros: Number(row.campaign_budget?.amount_micros || 0),
                },
                create: {
                    googleId: row.campaign.id.toString(),
                    accountId,
                    name: row.campaign.name,
                    status: row.campaign.status,
                    channelType: row.campaign.advertising_channel_type || 'SEARCH',
                    biddingStrategy: row.campaign.bidding_strategy_type || 'MANUAL_CPC',
                    dailyBudgetMicros: Number(row.campaign_budget?.amount_micros || 0),
                }
            });

            if (!camp.id) continue;

            const date = new Date(row.segments.date);
            const clicks = Number(row.metrics.clicks || 0);
            const impressions = Number(row.metrics.impressions || 0);
            const costMicros = Number(row.metrics.cost_micros || 0);
            const conversions = Number(row.metrics.conversions || 0);

            await prisma.campaignMetric.upsert({
                where: {
                    campaignId_date: {
                        campaignId: camp.id,
                        date,
                    }
                },
                update: {
                    clicks,
                    impressions,
                    costMicros,
                    conversions,
                    conversionValue: Number(row.metrics.conversions_value || 0),
                    ctr: impressions > 0 ? (clicks / impressions) * 100 : 0,
                    avgCpcMicros: clicks > 0 ? Math.round(costMicros / clicks) : 0,
                },
                create: {
                    campaignId: camp.id,
                    date,
                    clicks,
                    impressions,
                    costMicros,
                    conversions,
                    conversionValue: Number(row.metrics.conversions_value || 0),
                    ctr: impressions > 0 ? (clicks / impressions) * 100 : 0,
                    avgCpcMicros: clicks > 0 ? Math.round(costMicros / clicks) : 0,
                }
            });
        }

        await prisma.googleAdsAccount.update({
            where: { id: accountId },
            data: { lastSyncedAt: new Date() }
        });

        console.log(`[Sync] Campaign metrics done for ${accountId} (${rows.length} rows)`);
    } catch (err: any) {
        console.error(`[Sync] Campaign metrics error for ${accountId}:`, err.message);
    }
}

export async function syncSearchTerms(accountId: string): Promise<void> {
    console.log(`[Sync] Search terms for account ${accountId}`);
    try {
        const customer = await getCustomerForAccount(accountId);

        const rows = await customer.query<{
            search_term_view: { search_term: string; status: string };
            campaign: { id: string };
            ad_group: { id: string };
            metrics: { clicks: number; impressions: number; cost_micros: bigint; conversions: number; ctr: number };
            segments: { date: string };
        }>(`
      SELECT
        search_term_view.search_term,
        search_term_view.status,
        campaign.id, ad_group.id,
        metrics.clicks, metrics.impressions,
        metrics.cost_micros, metrics.conversions, metrics.ctr,
        segments.date
      FROM search_term_view
      WHERE segments.date DURING LAST_30_DAYS
        AND metrics.impressions > 0
    `) as unknown as any[];

        const campaigns = await prisma.campaign.findMany({
            where: { accountId },
            select: { id: true, googleId: true }
        });
        const campMap = Object.fromEntries(campaigns.map(c => [c.googleId, c.id]));

        const termsData = rows.map(row => {
            const campId = campMap[row.campaign.id.toString()];
            if (!campId) return null;

            return {
                snapshotDate: new Date(row.segments.date),
                searchTerm: row.search_term_view.search_term,
                campaignId: campId,
                adGroupId: row.ad_group?.id?.toString() || null,
                clicks: Number(row.metrics.clicks || 0),
                impressions: Number(row.metrics.impressions || 0),
                costMicros: Number(row.metrics.cost_micros || 0),
                conversions: Number(row.metrics.conversions || 0),
                ctr: Number(row.metrics.ctr || 0)
            };
        }).filter(Boolean) as any[];

        if (termsData.length > 0) {
            await prisma.searchTermSnapshot.createMany({
                data: termsData,
                skipDuplicates: true
            });
        }

        console.log(`[Sync] Search terms done for ${accountId} (${rows.length} rows)`);
    } catch (err: any) {
        console.error(`[Sync] Search terms error for ${accountId}:`, err.message);
    }
}

export async function syncAllForAccount(accountId: string): Promise<void> {
    await syncCampaignMetrics(accountId);
    await syncSearchTerms(accountId);
}

export async function syncAllAccounts(): Promise<void> {
    const accounts = await prisma.googleAdsAccount.findMany({ select: { id: true } });
    for (const account of accounts) {
        await syncAllForAccount(account.id);
    }
}

