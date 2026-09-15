interface MetricSnapshot {
    impressions: number;
    clicks: number;
    conversions: number;
    cost_micros: number;
    conversion_value?: number;
    ctr: number;
    cvr: number;
    avg_cpc_micros: number;
}

export interface Driver {
    component: string;
    contribution: number;
    direction: 'positive' | 'negative' | 'neutral';
    valueA: number;
    valueB: number;
    label: string;
}

export interface DecompositionResult {
    metric: string;
    deltaAbsolute: number;
    deltaPercent: number;
    valueA: number;
    valueB: number;
    drivers: Driver[];
}

export function decomposeMetric(
    a: MetricSnapshot,
    b: MetricSnapshot,
    metric: string
): DecompositionResult {
    const getValue = (m: MetricSnapshot, field: string): number => {
        switch (field) {
            case 'conversions': return Number(m.conversions || 0);
            case 'cost': return Number(m.cost_micros || 0) / 1_000_000;
            case 'clicks': return Number(m.clicks || 0);
            case 'impressions': return Number(m.impressions || 0);
            case 'ctr': return Number(m.ctr || 0);
            case 'roas': return m.cost_micros > 0
                ? (Number(m.conversion_value || 0) / (Number(m.cost_micros) / 1_000_000))
                : 0;
            default: return 0;
        }
    };

    const valueA = getValue(a, metric);
    const valueB = getValue(b, metric);
    const delta = valueB - valueA;
    const deltaPercent = valueA !== 0 ? (delta / valueA) * 100 : 0;

    let drivers: Driver[] = [];

    if (metric === 'conversions') {
        // Conversions = Impressions × CTR × CVR
        const cvrA = a.clicks > 0 ? Number(a.conversions) / Number(a.clicks) : 0;
        const cvrB = b.clicks > 0 ? Number(b.conversions) / Number(b.clicks) : 0;

        const impliedA = Number(a.impressions) * Number(a.ctr) * cvrA;
        const impliedB = Number(b.impressions) * Number(b.ctr) * cvrB;
        const totalDelta = impliedB - impliedA;

        const impressionEffect = (Number(b.impressions) - Number(a.impressions)) * Number(a.ctr) * cvrA;
        const ctrEffect = Number(b.impressions) * (Number(b.ctr) - Number(a.ctr)) * cvrA;
        const cvrEffect = Number(b.impressions) * Number(b.ctr) * (cvrB - cvrA);

        drivers = [
            {
                component: 'impressions',
                contribution: totalDelta !== 0 ? (impressionEffect / totalDelta) * 100 : 0,
                direction: impressionEffect >= 0 ? 'positive' : 'negative',
                valueA: Number(a.impressions),
                valueB: Number(b.impressions),
                label: 'Impressions',
            },
            {
                component: 'ctr',
                contribution: totalDelta !== 0 ? (ctrEffect / totalDelta) * 100 : 0,
                direction: ctrEffect >= 0 ? 'positive' : 'negative',
                valueA: Number(a.ctr),
                valueB: Number(b.ctr),
                label: 'Click-Through Rate',
            },
            {
                component: 'cvr',
                contribution: totalDelta !== 0 ? (cvrEffect / totalDelta) * 100 : 0,
                direction: cvrEffect >= 0 ? 'positive' : 'negative',
                valueA: cvrA,
                valueB: cvrB,
                label: 'Conversion Rate',
            },
        ];
    } else if (metric === 'cost') {
        // Cost = Impressions × CTR × CPC
        const cpcA = Number(a.avg_cpc_micros) / 1_000_000;
        const cpcB = Number(b.avg_cpc_micros) / 1_000_000;

        const impliedA = Number(a.impressions) * Number(a.ctr) * cpcA;
        const impliedB = Number(b.impressions) * Number(b.ctr) * cpcB;
        const totalDelta = impliedB - impliedA;

        const impressionEffect = (Number(b.impressions) - Number(a.impressions)) * Number(a.ctr) * cpcA;
        const ctrEffect = Number(b.impressions) * (Number(b.ctr) - Number(a.ctr)) * cpcA;
        const cpcEffect = Number(b.impressions) * Number(b.ctr) * (cpcB - cpcA);

        drivers = [
            {
                component: 'impressions',
                contribution: totalDelta !== 0 ? (impressionEffect / totalDelta) * 100 : 0,
                direction: impressionEffect >= 0 ? 'positive' : 'negative',
                valueA: Number(a.impressions),
                valueB: Number(b.impressions),
                label: 'Impressions',
            },
            {
                component: 'ctr',
                contribution: totalDelta !== 0 ? (ctrEffect / totalDelta) * 100 : 0,
                direction: ctrEffect >= 0 ? 'positive' : 'negative',
                valueA: Number(a.ctr),
                valueB: Number(b.ctr),
                label: 'Click-Through Rate',
            },
            {
                component: 'cpc',
                contribution: totalDelta !== 0 ? (cpcEffect / totalDelta) * 100 : 0,
                direction: cpcEffect >= 0 ? 'positive' : 'negative',
                valueA: cpcA,
                valueB: cpcB,
                label: 'Avg CPC',
            },
        ];
    } else {
        // Simple delta for other metrics
        drivers = [
            {
                component: metric,
                contribution: 100,
                direction: delta >= 0 ? 'positive' : 'negative',
                valueA,
                valueB,
                label: metric,
            },
        ];
    }

    drivers.sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));

    return { metric, deltaAbsolute: delta, deltaPercent, valueA, valueB, drivers };
}
