import { prisma } from '../db';
import { detectAnomaliesForAccount } from './anomaly-detector';
import { explainAnomaly, explainOpportunity, explainWasteAlert, generateWeeklySummary } from './ai-explainer';

export async function runIntelligence(accountId: string): Promise<void> {
    console.log(`[Intelligence] Running for account ${accountId}`);

    try {
        // 1. Anomaly detection
        await runAnomalyDetection(accountId);

        // 2. Opportunity detection
        await runOpportunityDetection(accountId);

        // 3. Waste alerts
        await runWasteAlerts(accountId);

        // 4. Budget warnings (from pacing)
        await runBudgetWarnings(accountId);

        // 5. Weekly summary (Mondays only)
        const dayOfWeek = new Date().getDay();
        if (dayOfWeek === 1) {
            await runWeeklySummary(accountId);
        }

        console.log(`[Intelligence] Completed for account ${accountId}`);
    } catch (err) {
        console.error(`[Intelligence] Error for account ${accountId}:`, err);
    }
}

async function runAnomalyDetection(accountId: string): Promise<void> {
    const anomaliesByCampaign = await detectAnomaliesForAccount(accountId);

    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);

    for (const { campaignId, campaignName, anomalies } of anomaliesByCampaign) {
        const recentAnomalies = await prisma.insight.findMany({
            where: {
                accountId,
                entityId: campaignId,
                type: 'ANOMALY',
                createdAt: { gte: yesterday }
            }
        });

        for (const anomaly of anomalies) {
            // Check metadata in memory since Prisma JSON filtering varies
            const exists = recentAnomalies.some(i => {
                const meta = i.metadata as any;
                return meta && meta.field === anomaly.field;
            });
            if (exists) continue;

            const explanation = await explainAnomaly({
                campaignName,
                field: anomaly.field,
                today: anomaly.today,
                mean: anomaly.mean,
                zScore: anomaly.zScore,
                direction: anomaly.direction,
                percentChange: anomaly.percentChange,
            });

            const body = explanation
                ? `**Possible causes:**\n${explanation.causes.map((c, i) => `${i + 1}. ${c}`).join('\n')}\n\n**Recommended action:** ${explanation.action}\n\n**Monitor:** ${explanation.monitor}`
                : `${anomaly.field} ${anomaly.direction === 'UP' ? 'increased' : 'decreased'} by ${Math.abs(anomaly.percentChange).toFixed(1)}% (Z-score: ${anomaly.zScore.toFixed(2)})`;

            await prisma.insight.create({
                data: {
                    type: 'ANOMALY',
                    severity: anomaly.zScore > 3 ? 'HIGH' : 'MEDIUM',
                    title: `${anomaly.field.toUpperCase()} ${anomaly.direction} anomaly in ${campaignName}`,
                    body,
                    entityType: 'CAMPAIGN',
                    entityId: campaignId,
                    metadata: { field: anomaly.field, zScore: anomaly.zScore, delta: anomaly.percentChange },
                    accountId,
                }
            });
        }
    }
}

async function runOpportunityDetection(accountId: string): Promise<void> {
    const twoWeeksAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);

    const keywords = await prisma.keyword.findMany({
        where: { adGroup: { campaign: { accountId } }, status: 'ENABLED' },
        include: {
            adGroup: { include: { campaign: { select: { name: true } } } },
            dailyMetrics: {
                where: { date: { gte: twoWeeksAgo } },
                select: { clicks: true, impressions: true, costMicros: true, conversions: true }
            }
        }
    });

    const opportunities = [];

    for (const kw of keywords) {
        let totalClicks = 0;
        let totalImpressions = 0;
        let totalCostMicros = 0n;
        let totalConversions = 0;

        for (const m of kw.dailyMetrics) {
            totalClicks += m.clicks;
            totalImpressions += m.impressions;
            totalCostMicros += BigInt(m.costMicros || 0n);
            totalConversions += m.conversions;
        }

        const ctr = totalImpressions > 0 ? totalClicks / totalImpressions : 0;
        const cpa = totalConversions > 0 ? (Number(totalCostMicros) / 1000000) / totalConversions : 0;

        if (ctr > 0.08 && totalClicks > 20) {
            opportunities.push({
                id: kw.id,
                text: kw.text,
                cpcBidMicros: kw.cpcBidMicros,
                campaignName: kw.adGroup.campaign.name,
                totalClicks,
                ctr,
                cpa
            });
        }
    }

    const accountAgg = await prisma.campaignMetric.aggregate({
        _sum: {
            costMicros: true,
            conversions: true
        },
        where: {
            campaign: { accountId },
            date: { gte: twoWeeksAgo }
        }
    });

    const accCost = Number(accountAgg._sum.costMicros || 0n);
    const accConversions = accountAgg._sum.conversions || 0;
    const accountAvgCpa = accConversions > 0 ? (accCost / 1000000) / accConversions : 20;

    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const recentOps = await prisma.insight.findMany({
        where: { accountId, type: 'OPPORTUNITY', createdAt: { gte: sevenDaysAgo } },
        select: { entityId: true }
    });
    const recentOpIds = new Set(recentOps.map(o => o.entityId));

    for (const kw of opportunities) {
        if (recentOpIds.has(kw.id)) continue;

        const body = await explainOpportunity({
            keywordText: kw.text,
            campaignName: kw.campaignName,
            ctr: kw.ctr,
            cpa: kw.cpa,
            accountAvgCpa,
            bidMicros: Number(kw.cpcBidMicros || 1_000_000),
        }) || `Keyword "${kw.text}" has CTR of ${(kw.ctr * 100).toFixed(1)}% — significantly above average. Consider increasing bid.`;

        await prisma.insight.create({
            data: {
                type: 'OPPORTUNITY',
                severity: 'MEDIUM',
                title: `High-performer keyword: "${kw.text}"`,
                body,
                entityType: 'KEYWORD',
                entityId: kw.id,
                metadata: { ctr: kw.ctr, cpa: kw.cpa, clicks: kw.totalClicks },
                accountId,
            }
        });
    }
}

async function runWasteAlerts(accountId: string): Promise<void> {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const waste = await prisma.searchTermSnapshot.groupBy({
        by: ['searchTerm', 'campaignId'],
        _sum: {
            costMicros: true,
            conversions: true,
        },
        where: {
            campaign: { accountId },
            snapshotDate: { gte: thirtyDaysAgo },
        },
        having: {
            conversions: { _sum: { lt: 1 } },
            costMicros: { _sum: { gt: 50_000_000 } }
        }
    });

    if (waste.length === 0) return;

    // Get campaign names
    const campaignIds = [...new Set(waste.map(w => w.campaignId))];
    const campaigns = await prisma.campaign.findMany({
        where: { id: { in: campaignIds } },
        select: { id: true, name: true }
    });
    const campMap = Object.fromEntries(campaigns.map(c => [c.id, c.name]));

    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const recentWaste = await prisma.insight.findMany({
        where: { accountId, type: 'WASTE_ALERT', createdAt: { gte: sevenDaysAgo } },
        select: { metadata: true }
    });
    const recentWasteTerms = new Set(recentWaste.map(w => (w.metadata as any)?.search_term));

    for (const term of waste.slice(0, 10)) {
        if (recentWasteTerms.has(term.searchTerm)) continue;

        const spend = Number(term._sum.costMicros || 0n) / 1_000_000;
        const campName = campMap[term.campaignId] || 'Unknown';

        await prisma.insight.create({
            data: {
                type: 'WASTE_ALERT',
                severity: spend > 200 ? 'HIGH' : 'MEDIUM',
                title: `Waste: "${term.searchTerm}" spent $${spend.toFixed(2)} with 0 conversions`,
                body: `Search term "${term.searchTerm}" has spent $${spend.toFixed(2)} in the last 30 days without generating a single conversion. Consider adding it as a negative keyword in campaign "${campName}".`,
                entityType: 'CAMPAIGN',
                entityId: term.campaignId,
                metadata: { search_term: term.searchTerm, spend, conversions: 0 },
                accountId,
            }
        });
    }
}

async function runBudgetWarnings(accountId: string): Promise<void> {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const pacings = await prisma.budgetPacing.findMany({
        where: {
            campaign: { accountId },
            month: startOfMonth,
            pacingPct: { gt: 1.10 }
        },
        include: { campaign: { select: { name: true } } }
    });

    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const recentWarnings = await prisma.insight.findMany({
        where: { accountId, type: 'BUDGET_WARNING', createdAt: { gte: yesterday } },
        select: { entityId: true }
    });
    const recentIds = new Set(recentWarnings.map(w => w.entityId));

    for (const bp of pacings) {
        if (recentIds.has(bp.campaignId)) continue;

        await prisma.insight.create({
            data: {
                type: 'BUDGET_WARNING',
                severity: 'HIGH',
                title: `Budget Warning: ${bp.campaign.name} projected to overspend`,
                body: `Campaign "${bp.campaign.name}" is currently pacing at ${(bp.pacingPct * 100).toFixed(0)}% of monthly budget. Projected spend: $${bp.projectedSpend.toFixed(2)} vs target: $${bp.targetBudget.toFixed(2)}. Consider reducing daily budget or pausing this campaign.`,
                entityType: 'CAMPAIGN',
                entityId: bp.campaignId,
                metadata: { pacingPct: bp.pacingPct, projectedSpend: bp.projectedSpend, targetBudget: bp.targetBudget },
                accountId,
            }
        });
    }
}

async function runWeeklySummary(accountId: string): Promise<void> {
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const fourteenDaysAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);

    const existing = await prisma.insight.findFirst({
        where: { accountId, type: 'WEEKLY_SUMMARY', createdAt: { gte: sevenDaysAgo } }
    });
    if (existing) return;

    const account = await prisma.googleAdsAccount.findUnique({
        where: { id: accountId },
        select: { name: true }
    });

    const [thisWeek, lastWeek, topCamps] = await Promise.all([
        prisma.campaignMetric.aggregate({
            _sum: { costMicros: true, conversions: true, conversionValue: true },
            where: { campaign: { accountId }, date: { gte: sevenDaysAgo } }
        }),
        prisma.campaignMetric.aggregate({
            _sum: { costMicros: true, conversions: true },
            where: { campaign: { accountId }, date: { gte: fourteenDaysAgo, lt: sevenDaysAgo } }
        }),
        prisma.campaignMetric.groupBy({
            by: ['campaignId'],
            _sum: { costMicros: true, conversions: true },
            where: { campaign: { accountId }, date: { gte: sevenDaysAgo } },
            orderBy: { _sum: { costMicros: 'desc' } },
            take: 3
        })
    ]);

    const topCampaignIds = topCamps.map(c => c.campaignId);
    const campaigns = await prisma.campaign.findMany({
        where: { id: { in: topCampaignIds } },
        select: { id: true, name: true }
    });
    const campMap = Object.fromEntries(campaigns.map(c => [c.id, c.name]));

    const totalSpend = Number(thisWeek._sum.costMicros || 0n) / 1_000_000;
    const totalConversions = thisWeek._sum.conversions || 0;
    const value = thisWeek._sum.conversionValue || 0;

    const lwCost = Number(lastWeek._sum.costMicros || 0n) / 1_000_000;
    const lwConversions = lastWeek._sum.conversions || 0;

    const spendDelta = lwCost > 0 ? ((totalSpend - lwCost) / lwCost) * 100 : 0;
    const convDelta = lwConversions > 0 ? ((totalConversions - lwConversions) / lwConversions) * 100 : 0;

    const summary = await generateWeeklySummary({
        accountName: account?.name || 'Your Account',
        totalSpend,
        totalConversions,
        cpa: totalConversions > 0 ? totalSpend / totalConversions : 0,
        roas: totalSpend > 0 ? value / totalSpend : 0,
        spendDelta,
        conversionsDelta: convDelta,
        topCampaigns: topCamps.map(c => ({
            name: campMap[c.campaignId] || 'Unknown',
            spend: Number(c._sum.costMicros || 0n) / 1_000_000,
            conversions: c._sum.conversions || 0,
        })),
    });

    if (summary) {
        await prisma.insight.create({
            data: {
                type: 'WEEKLY_SUMMARY',
                severity: 'LOW',
                title: `Weekly Performance Summary — ${new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}`,
                body: summary,
                entityType: 'ACCOUNT',
                entityId: accountId,
                metadata: { totalSpend, totalConversions, spendDelta, convDelta },
                accountId,
            }
        });
    }
}
