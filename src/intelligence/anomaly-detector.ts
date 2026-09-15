import { prisma } from '../db';

interface Anomaly {
    field: string;
    today: number;
    mean: number;
    std: number;
    zScore: number;
    direction: 'UP' | 'DOWN';
    percentChange: number;
}

export async function detectAnomalies(campaignId: string): Promise<Anomaly[]> {
    const rawMetrics = await prisma.campaignMetric.findMany({
        where: { campaignId },
        orderBy: { date: 'desc' },
        take: 30,
    });

    if (rawMetrics.length < 8) return []; // need enough baseline

    const metrics = rawMetrics.map(m => {
        const costMicros = Number(m.costMicros || 0n);
        const conversions = m.conversions || 0;
        const clicks = m.clicks || 0;
        const impressions = m.impressions || 0;

        return {
            date: m.date.toISOString(),
            clicks,
            impressions,
            cost_micros: costMicros,
            conversions,
            ctr: impressions > 0 ? clicks / impressions : 0,
            cpa: conversions > 0 ? (costMicros / 1000000) / conversions : 0,
        };
    });

    const anomalies: Anomaly[] = [];

    for (const field of ['clicks', 'ctr', 'conversions', 'cpa'] as const) {
        const values = metrics.map(m => Number(m[field] || 0));
        const today = values[0];
        const baseline = values.slice(1, 15); // days 2-15 as baseline

        const mean = baseline.reduce((a, b) => a + b, 0) / baseline.length;
        const varianceSum = baseline.reduce((a, b) => a + Math.pow(b - mean, 2), 0);
        const std = Math.sqrt(varianceSum / baseline.length);

        if (std === 0) continue; // no variance, skip

        const zScore = Math.abs((today - mean) / std);

        if (zScore > 2) {
            anomalies.push({
                field,
                today,
                mean,
                std,
                zScore,
                direction: today > mean ? 'UP' : 'DOWN',
                percentChange: mean !== 0 ? ((today - mean) / mean) * 100 : 0,
            });
        }
    }

    return anomalies.sort((a, b) => b.zScore - a.zScore);
}

export async function detectAnomaliesForAccount(accountId: string): Promise<
    Array<{ campaignId: string; campaignName: string; anomalies: Anomaly[] }>
> {
    const campaigns = await prisma.campaign.findMany({
        where: { accountId, status: 'ENABLED' },
        select: { id: true, name: true },
    });

    const results = [];
    for (const campaign of campaigns) {
        const anomalies = await detectAnomalies(campaign.id);
        if (anomalies.length > 0) {
            results.push({
                campaignId: campaign.id,
                campaignName: campaign.name,
                anomalies,
            });
        }
    }

    return results;
}
