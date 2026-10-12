/**
 * Seed Script — generates 90 days of realistic PPC metric data
 * for a dedicated synthetic demo account; never use this data as measured results
 *
 * Usage: npx tsx src/workers/seed-metrics.ts
 */

import dotenv from 'dotenv';
dotenv.config();

import { prisma } from '../db';

// ─── Realistic distribution helpers ─────────────────────────────────────────

function logNormal(mean: number, sigma: number): number {
    const u1 = Math.random();
    const u2 = Math.random();
    const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    return Math.exp(Math.log(mean) + sigma * z);
}

function weekdayMultiplier(date: Date): number {
    const dow = date.getDay();
    // Weekends convert worse; lower impression share on weekends
    const multipliers = [0.75, 1.0, 1.05, 1.10, 1.05, 0.90, 0.70];
    return multipliers[dow];
}

function addDays(date: Date, days: number): Date {
    const d = new Date(date);
    d.setDate(d.getDate() + days);
    return d;
}

// ─── Campaign presets ─────────────────────────────────────────────────────────

const campaignPresets = [
    {
        name: 'Brand — Search',
        channelType: 'SEARCH',
        biddingStrategy: 'TARGET_CPA',
        dailyBudget: 50,
        baseCtr: 0.12,    // brand terms have high CTR
        baseCvr: 0.08,
        baseCpcDollars: 0.45,
        baseImpressions: 800,
    },
    {
        name: 'Non-Brand — Search',
        channelType: 'SEARCH',
        biddingStrategy: 'TARGET_CPA',
        dailyBudget: 120,
        baseCtr: 0.035,
        baseCvr: 0.025,
        baseCpcDollars: 2.80,
        baseImpressions: 3500,
    },
    {
        name: 'Competitors — Search',
        channelType: 'SEARCH',
        biddingStrategy: 'MANUAL_CPC',
        dailyBudget: 60,
        baseCtr: 0.018,
        baseCvr: 0.012,
        baseCpcDollars: 3.50,
        baseImpressions: 2200,
    },
    {
        name: 'Shopping — All Products',
        channelType: 'SHOPPING',
        biddingStrategy: 'TARGET_ROAS',
        dailyBudget: 200,
        baseCtr: 0.022,
        baseCvr: 0.04,
        baseCpcDollars: 0.95,
        baseImpressions: 12000,
    },
    {
        name: 'PMAX — Conversion',
        channelType: 'PERFORMANCE_MAX',
        biddingStrategy: 'TARGET_CPA',
        dailyBudget: 150,
        baseCtr: 0.052,
        baseCvr: 0.035,
        baseCpcDollars: 1.20,
        baseImpressions: 5000,
    },
];

const searchTermSamples = [
    'running shoes online', 'buy running shoes', 'best running shoes 2024',
    'nike running shoes', 'adidas running shoes', 'cheap running shoes',
    'trail running shoes', 'womens running shoes', 'mens running sneakers',
    'running shoes near me', 'athletic footwear', 'sport shoes shop',
    'marathon shoes', 'jogging shoes', 'road running shoes',
    'cross training shoes', 'walking shoes', 'running gear online',
    'shoe store near me', 'discount running shoes',
];

// ─── Main seed function ───────────────────────────────────────────────────────

async function seedForAccount(accountId: string): Promise<void> {
    console.log(`\n📊 Seeding metrics for account ${accountId}...\n`);

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const startDate = addDays(today, -90);

    for (const preset of campaignPresets) {
        console.log(`  Creating campaign: ${preset.name}`);

        // Create campaign
        const campaign = await prisma.campaign.upsert({
            where: { googleId_accountId: { googleId: `seed_${preset.name.replace(/\s/g, '_')}`, accountId } },
            create: {
                googleId: `seed_${preset.name.replace(/\s/g, '_')}`,
                name: preset.name,
                status: 'ENABLED',
                channelType: preset.channelType,
                biddingStrategy: preset.biddingStrategy,
                dailyBudgetMicros: BigInt(Math.round(preset.dailyBudget * 1_000_000)),
                accountId,
            },
            update: { name: preset.name, dailyBudgetMicros: BigInt(Math.round(preset.dailyBudget * 1_000_000)) },
        });

        // Create ad group
        const adGroup = await prisma.adGroup.upsert({
            where: { googleId_campaignId: { googleId: `seed_ag_${campaign.id}`, campaignId: campaign.id } },
            create: {
                googleId: `seed_ag_${campaign.id}`,
                name: `${preset.name} — Main`,
                status: 'ENABLED',
                cpcBidMicros: BigInt(Math.round(preset.baseCpcDollars * 1_000_000)),
                campaignId: campaign.id,
            },
            update: {},
        });

        // Create keywords
        const keywords = ['[primary keyword]', '"long tail phrase"', 'broad match term'].map((kw, i) => ({
            googleId: `seed_kw_${campaign.id}_${i}`,
            text: kw,
            matchType: i === 0 ? 'EXACT' : i === 1 ? 'PHRASE' : 'BROAD',
            status: 'ENABLED',
            cpcBidMicros: BigInt(Math.round(preset.baseCpcDollars * (0.8 + i * 0.2) * 1_000_000)),
            qualityScore: Math.floor(Math.random() * 4) + 6, // 6-9 QS
            adGroupId: adGroup.id,
        }));

        for (const kw of keywords) {
            await prisma.keyword.upsert({
                where: { googleId_adGroupId: { googleId: kw.googleId, adGroupId: adGroup.id } },
                create: kw,
                update: {},
            });
        }

        // ─── Generate 90 days of daily campaign metrics ───────────────────────────
        const metricsToCreate: {
            date: Date; campaignId: string; clicks: number; impressions: number;
            costMicros: bigint; conversions: number; conversionValue: number;
            ctr: number; avgCpcMicros: bigint;
        }[] = [];

        for (let d = 0; d < 90; d++) {
            const date = addDays(startDate, d);
            const mult = weekdayMultiplier(date);

            // Add a trend: slight growth over 90 days
            const trendMult = 1 + (d / 90) * 0.15;

            // Inject anomaly around day 45 for demo purposes
            const anomalyMult = (d >= 43 && d <= 46) ? 0.4 : 1.0;

            const impressions = Math.round(
                logNormal(preset.baseImpressions * mult * trendMult * anomalyMult, 0.25)
            );
            const ctr = Math.min(logNormal(preset.baseCtr * mult, 0.2), 0.5);
            const clicks = Math.round(impressions * ctr);
            const cvr = logNormal(preset.baseCvr * mult, 0.3);
            const conversions = clicks * cvr;
            const cpc = logNormal(preset.baseCpcDollars, 0.15);
            const costMicros = BigInt(Math.round(Math.min(clicks * cpc, preset.dailyBudget) * 1_000_000));
            const conversionValue = conversions * logNormal(45, 0.2); // avg order value ~$45

            metricsToCreate.push({
                date,
                campaignId: campaign.id,
                clicks: Math.max(clicks, 0),
                impressions: Math.max(impressions, 0),
                costMicros,
                conversions: Math.max(conversions, 0),
                conversionValue: Math.max(conversionValue, 0),
                ctr: Math.max(ctr, 0),
                avgCpcMicros: clicks > 0 ? costMicros / BigInt(Math.max(clicks, 1)) : 0n,
            });
        }

        // Batch upsert campaign metrics
        for (const metric of metricsToCreate) {
            await prisma.campaignMetric.upsert({
                where: { campaignId_date: { campaignId: metric.campaignId, date: metric.date } },
                create: metric,
                update: {
                    clicks: metric.clicks,
                    impressions: metric.impressions,
                    costMicros: metric.costMicros,
                    conversions: metric.conversions,
                    conversionValue: metric.conversionValue,
                    ctr: metric.ctr,
                    avgCpcMicros: metric.avgCpcMicros,
                },
            });
        }

        // ─── Generate search term snapshots for last 30 days ─────────────────────
        const last30Start = addDays(today, -30);
        for (let d = 0; d < 30; d++) {
            const snapshotDate = addDays(last30Start, d);
            const termsForDay = searchTermSamples.slice(0, Math.floor(Math.random() * 8) + 5);

            for (const term of termsForDay) {
                const termImpressions = Math.round(logNormal(150, 0.5));
                const termCtr = logNormal(0.03, 0.4);
                const termClicks = Math.round(termImpressions * termCtr);
                const termConversions = termClicks * logNormal(0.02, 0.5);
                const termCostMicros = BigInt(Math.round(termClicks * logNormal(2.5, 0.3) * 1_000_000));

                await prisma.searchTermSnapshot.create({
                    data: {
                        snapshotDate,
                        searchTerm: term,
                        campaignId: campaign.id,
                        adGroupId: adGroup.id,
                        clicks: Math.max(termClicks, 0),
                        impressions: Math.max(termImpressions, 0),
                        costMicros: termCostMicros,
                        conversions: Math.max(termConversions, 0),
                        ctr: Math.max(termCtr, 0),
                    },
                }).catch(() => { }); // ignore duplicates
            }
        }

        // ─── Create budget pacing record ──────────────────────────────────────────
        const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
        const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
        const monthlyTarget = preset.dailyBudget * daysInMonth;
        const dayOfMonth = today.getDate();
        const spentSoFar = preset.dailyBudget * dayOfMonth * logNormal(0.95, 0.1);
        const projectedSpend = spentSoFar + (spentSoFar / dayOfMonth) * (daysInMonth - dayOfMonth);
        const pacingPct = projectedSpend / monthlyTarget;

        await prisma.budgetPacing.upsert({
            where: { campaignId_month: { campaignId: campaign.id, month: monthStart } },
            create: {
                campaignId: campaign.id,
                month: monthStart,
                targetBudget: monthlyTarget,
                spentSoFar,
                projectedSpend,
                pacingStatus: pacingPct > 1.1 ? 'CRITICAL_OVER' : pacingPct > 1.05 ? 'AHEAD' : pacingPct < 0.85 ? 'BEHIND' : 'ON_TRACK',
                pacingPct,
            },
            update: { spentSoFar, projectedSpend, pacingPct },
        });

        console.log(`     ✓ ${preset.name}: 90d metrics + 30d search terms + pacing`);
    }

    // Create a few sample insights for demo
    const existingInsights = await prisma.insight.count({ where: { accountId } });
    if (existingInsights === 0) {
        await prisma.insight.createMany({
            data: [
                {
                    type: 'ANOMALY',
                    severity: 'HIGH',
                    title: 'CTR crashed 43% in Non-Brand campaign',
                    body: '**Possible causes:**\n1. Competitor increased bids pushing you down in rankings\n2. Ad copy fatigue — same ads running for 45+ days\n3. Seasonal search intent shift\n\n**Recommended action:** Refresh ad copy immediately and check auction insights for new competitors.\n\n**Monitor:** Impression share and average position over next 48 hours.',
                    entityType: 'CAMPAIGN',
                    entityId: 'seed',
                    metadata: { field: 'ctr', zScore: 2.8, delta: -43 },
                    accountId,
                },
                {
                    type: 'OPPORTUNITY',
                    severity: 'MEDIUM',
                    title: 'High-performer keyword "running shoes" ready for bid increase',
                    body: 'This keyword has maintained a 14% CTR over the last 14 days — 4× account average — with a CPA of $12.40 vs account average of $23.50. Increasing bid by 20% is projected to capture 35% more impression share.',
                    entityType: 'KEYWORD',
                    entityId: 'seed',
                    metadata: { ctr: 0.14, cpa: 12.4, clicks: 340 },
                    accountId,
                },
                {
                    type: 'WASTE_ALERT',
                    severity: 'HIGH',
                    title: '"free" search terms spent $87 with 0 conversions',
                    body: 'Search terms containing "free" have spent $87.40 over the last 30 days without generating a single conversion. Add "free" as a broad match negative keyword at the account level.',
                    entityType: 'CAMPAIGN',
                    entityId: 'seed',
                    metadata: { search_term: 'free', spend: 87.4, conversions: 0 },
                    accountId,
                },
            ],
        });
    }

    console.log(`\n✨ Seeding complete for account ${accountId}`);
}

async function main() {
    try {
        if (process.env.ENABLE_SCHEDULER === 'true') {
            throw new Error('Disable the scheduler before generating synthetic demo data');
        }
        const demoUser = await prisma.user.upsert({
            where: { email: 'demo@optimyzr.example' },
            create: { id: 'optimyzr-demo-user', email: 'demo@optimyzr.example', name: 'Demo User' },
            update: {},
        });
        const demoAccount = await prisma.googleAdsAccount.upsert({
            where: { googleCustomerId: '0000000000' },
            create: {
                googleCustomerId: '0000000000',
                name: 'Synthetic Demo Account', currency: 'USD', timezone: 'UTC',
                refreshToken: 'synthetic-demo-no-token', userId: demoUser.id,
            },
            update: {},
        });
        if (demoAccount.userId !== demoUser.id || demoAccount.refreshToken !== 'synthetic-demo-no-token') {
            throw new Error('Refusing to seed an account that is not the synthetic demo');
        }
        await seedForAccount(demoAccount.id);
        console.log(`Synthetic demo ready. userId=${demoUser.id} accountId=${demoAccount.id}`);
    } catch (err) {
        console.error('Seed error:', err);
        process.exitCode = 1;
    } finally {
        await prisma.$disconnect();
    }
}

main();
