import { prisma } from '../db';
import { getCustomerForAccount } from '../utils/google-ads-rest';

// ──────── Types ────────

export interface Condition {
    field: string;
    operator: 'gt' | 'lt' | 'gte' | 'lte' | 'eq' | 'neq';
    value: number | string;
    period?: '7d' | '14d' | '30d';
}

export interface ConditionGroup {
    operator: 'AND' | 'OR';
    conditions: Condition[];
}

export interface Action {
    type: string;
    params: Record<string, unknown>;
}

interface MetricsSnapshot {
    cpa: number;
    ctr: number;
    avg_cpc: number;
    roas: number;
    impressions: number;
    conversions: number;
    cost: number;
    clicks: number;
    quality_score?: number;
    pacing_pct?: number;
}

interface AffectedEntity {
    type: 'KEYWORD' | 'CAMPAIGN';
    id: string;
    googleId: string;
    name: string;
    adGroupGoogleId?: string;
    adGroupId?: string;
    metrics: MetricsSnapshot;
    actions: Array<{ action: string; before: unknown; after: unknown; executed: boolean }>;
}

// ──────── Metric Fetcher ────────

async function fetchEntityMetrics(
    entityType: 'KEYWORD' | 'CAMPAIGN',
    entityId: string,
    period: string = '30d'
): Promise<MetricsSnapshot> {
    const days = period === '7d' ? 7 : period === '14d' ? 14 : 30;
    const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    if (entityType === 'KEYWORD') {
        const agg = await prisma.keywordMetric.aggregate({
            _sum: { clicks: true, impressions: true, costMicros: true, conversions: true },
            where: { keywordId: entityId, date: { gte: startDate } }
        });
        const kw = await prisma.keyword.findUnique({
            where: { id: entityId },
            select: { qualityScore: true }
        });

        const clicks = agg._sum.clicks || 0;
        const impressions = agg._sum.impressions || 0;
        const costMicros = Number(agg._sum.costMicros || 0n);
        const conversions = agg._sum.conversions || 0;

        return {
            clicks,
            impressions,
            cost: costMicros / 1_000_000,
            conversions,
            ctr: impressions > 0 ? (clicks / impressions) * 100 : 0,
            cpa: conversions > 0 ? (costMicros / 1_000_000) / conversions : 0,
            avg_cpc: clicks > 0 ? (costMicros / 1_000_000) / clicks : 0,
            roas: 0,
            quality_score: kw?.qualityScore || undefined,
        };
    } else {
        const agg = await prisma.campaignMetric.aggregate({
            _sum: { clicks: true, impressions: true, costMicros: true, conversions: true, conversionValue: true },
            where: { campaignId: entityId, date: { gte: startDate } }
        });

        const now = new Date();
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

        const pacing = await prisma.budgetPacing.findUnique({
            where: {
                campaignId_month: { campaignId: entityId, month: startOfMonth }
            },
            select: { pacingPct: true }
        });

        const clicks = agg._sum.clicks || 0;
        const impressions = agg._sum.impressions || 0;
        const costMicros = Number(agg._sum.costMicros || 0n);
        const conversions = agg._sum.conversions || 0;
        const conversionValue = agg._sum.conversionValue || 0;

        return {
            clicks,
            impressions,
            cost: costMicros / 1_000_000,
            conversions,
            ctr: impressions > 0 ? (clicks / impressions) * 100 : 0,
            cpa: conversions > 0 ? (costMicros / 1_000_000) / conversions : 0,
            avg_cpc: clicks > 0 ? (costMicros / 1_000_000) / clicks : 0,
            roas: costMicros > 0 ? conversionValue / (costMicros / 1_000_000) : 0,
            pacing_pct: pacing?.pacingPct || 1.0,
        };
    }
}

// ──────── Condition Evaluator ────────

function getMetricValue(metrics: MetricsSnapshot, field: string): number {
    const map: Record<string, keyof MetricsSnapshot> = {
        'metrics.cpa': 'cpa',
        'metrics.ctr': 'ctr',
        'metrics.avg_cpc': 'avg_cpc',
        'metrics.roas': 'roas',
        'metrics.impressions': 'impressions',
        'metrics.conversions': 'conversions',
        'metrics.cost': 'cost',
        'metrics.clicks': 'clicks',
        'keyword.quality_score': 'quality_score',
        'pacing.percent_spent': 'pacing_pct',
    };
    const metricKey = map[field];
    return metricKey ? Number(metrics[metricKey] || 0) : 0;
}

function evaluateSingleCondition(condition: Condition, metrics: MetricsSnapshot): boolean {
    const value = getMetricValue(metrics, condition.field);
    const target = Number(condition.value);
    switch (condition.operator) {
        case 'gt': return value > target;
        case 'lt': return value < target;
        case 'gte': return value >= target;
        case 'lte': return value <= target;
        case 'eq': return value === target;
        case 'neq': return value !== target;
        default: return false;
    }
}

function evaluateConditionGroup(group: ConditionGroup, metrics: MetricsSnapshot): boolean {
    const results = group.conditions.map(c => evaluateSingleCondition(c, metrics));
    return group.operator === 'AND' ? results.every(Boolean) : results.some(Boolean);
}

// ──────── Action Executors ────────

async function executeActionForEntity(
    action: Action,
    entity: { type: string; id: string; googleId: string; adGroupGoogleId?: string; accountId: string },
    customer: Awaited<ReturnType<typeof getCustomerForAccount>>,
    dryRun: boolean,
    currentMetrics: MetricsSnapshot
): Promise<{ action: string; before: unknown; after: unknown; executed: boolean }> {
    const { type, params } = action;

    try {
        switch (type) {
            case 'PAUSE_KEYWORD': {
                if (!dryRun && entity.type === 'KEYWORD') {
                    const kw = await prisma.keyword.findUnique({
                        where: { id: entity.id },
                        include: { adGroup: { select: { googleId: true } } }
                    });
                    const agGoogleId = kw?.adGroup?.googleId;

                    if (customer && agGoogleId) {
                        await (customer as any).adGroupCriteria.mutate([{
                            update: {
                                resource_name: `customers/${process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID}/adGroupCriteria/${agGoogleId}~${entity.googleId}`,
                                status: 3, // PAUSED
                            },
                            update_mask: { paths: ['status'] },
                        }]);
                    }
                    await prisma.keyword.update({
                        where: { id: entity.id },
                        data: { status: 'PAUSED' }
                    });
                }
                return { action: 'PAUSE_KEYWORD', before: 'ENABLED', after: 'PAUSED', executed: !dryRun };
            }

            case 'ENABLE_KEYWORD': {
                if (!dryRun && entity.type === 'KEYWORD') {
                    await prisma.keyword.update({
                        where: { id: entity.id },
                        data: { status: 'ENABLED' }
                    });
                }
                return { action: 'ENABLE_KEYWORD', before: 'PAUSED', after: 'ENABLED', executed: !dryRun };
            }

            case 'PAUSE_CAMPAIGN': {
                if (!dryRun && entity.type === 'CAMPAIGN') {
                    if (customer) {
                        await (customer as any).campaigns.mutate([{
                            update: {
                                resource_name: `customers/${process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID}/campaigns/${entity.googleId}`,
                                status: 3,
                            },
                            update_mask: { paths: ['status'] },
                        }]);
                    }
                    await prisma.campaign.update({
                        where: { id: entity.id },
                        data: { status: 'PAUSED' }
                    });
                }
                return { action: 'PAUSE_CAMPAIGN', before: 'ENABLED', after: 'PAUSED', executed: !dryRun };
            }

            case 'CHANGE_KEYWORD_BID': {
                const kw = await prisma.keyword.findUnique({ where: { id: entity.id }, include: { adGroup: true } });
                const currentBid = Number(kw?.cpcBidMicros || 1_000_000);
                let newBid = currentBid;

                if (params.type === 'SET') {
                    newBid = params.unit === 'ABS' ? Number(params.value) * 1_000_000 : currentBid;
                } else if (params.type === 'INCREASE') {
                    newBid = params.unit === 'PCT'
                        ? currentBid * (1 + Number(params.value) / 100)
                        : currentBid + Number(params.value) * 1_000_000;
                } else if (params.type === 'DECREASE') {
                    newBid = params.unit === 'PCT'
                        ? currentBid * (1 - Number(params.value) / 100)
                        : currentBid - Number(params.value) * 1_000_000;
                }

                newBid = Math.max(Math.round(newBid), 10_000); // min 1 cent

                if (!dryRun) {
                    if (customer && kw?.adGroup?.googleId) {
                        await (customer as any).adGroupCriteria.mutate([{
                            update: {
                                resource_name: `customers/${process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID}/adGroupCriteria/${kw.adGroup.googleId}~${entity.googleId}`,
                                cpc_bid_micros: newBid,
                            },
                            update_mask: { paths: ['cpc_bid_micros'] },
                        }]);
                    }
                    await prisma.keyword.update({
                        where: { id: entity.id },
                        data: { cpcBidMicros: newBid }
                    });
                }

                return {
                    action: 'CHANGE_KEYWORD_BID',
                    before: `$${(currentBid / 1_000_000).toFixed(2)}`,
                    after: `$${(newBid / 1_000_000).toFixed(2)}`,
                    executed: !dryRun,
                };
            }

            case 'CHANGE_CAMPAIGN_BUDGET': {
                const camp = await prisma.campaign.findUnique({ where: { id: entity.id } });
                const currentBudget = Number(camp?.dailyBudgetMicros || 10_000_000);
                let newBudget = currentBudget;

                if (params.type === 'SET') {
                    newBudget = Number(params.value) * 1_000_000;
                } else if (params.type === 'INCREASE') {
                    newBudget = params.unit === 'PCT'
                        ? currentBudget * (1 + Number(params.value) / 100)
                        : currentBudget + Number(params.value) * 1_000_000;
                } else if (params.type === 'DECREASE') {
                    newBudget = params.unit === 'PCT'
                        ? currentBudget * (1 - Number(params.value) / 100)
                        : currentBudget - Number(params.value) * 1_000_000;
                }

                if (!dryRun) {
                    await prisma.campaign.update({
                        where: { id: entity.id },
                        data: { dailyBudgetMicros: Math.round(newBudget) }
                    });
                }

                return {
                    action: 'CHANGE_CAMPAIGN_BUDGET',
                    before: `$${(currentBudget / 1_000_000).toFixed(2)}/day`,
                    after: `$${(Math.round(newBudget) / 1_000_000).toFixed(2)}/day`,
                    executed: !dryRun,
                };
            }

            case 'SEND_ALERT': {
                if (!dryRun) {
                    await prisma.alert.create({
                        data: {
                            type: 'RULE_ALERT',
                            severity: 'MEDIUM',
                            title: String(params.message || 'Rule Alert'),
                            description: `Rule triggered for ${entity.type}`,
                            entityType: entity.type as any,
                            entityId: entity.id,
                            accountId: entity.accountId,
                        }
                    });
                }
                return { action: 'SEND_ALERT', before: null, after: params.message, executed: !dryRun };
            }

            default:
                return { action: type, before: null, after: null, executed: false };
        }
    } catch (err: any) {
        console.error(`Action ${type} failed:`, err.message);
        return { action: type, before: null, after: 'ERROR: ' + err.message, executed: false };
    }
}

// ──────── Main Evaluator ────────

export async function evaluateRule(ruleId: string, accountId: string, dryRun: boolean) {
    const rule = await prisma.rule.findUnique({ where: { id: ruleId } });
    if (!rule || rule.accountId !== accountId) throw new Error('Rule not found for account');

    const conditions: ConditionGroup = rule.conditions as any;
    const actions: Action[] = rule.actions as any;
    const scope = rule.scope as any;

    if (!conditions || !actions) throw new Error('Invalid rule structure');
    if (!dryRun && actions.some(action => action.type !== 'SEND_ALERT')) {
        throw new Error('Only SEND_ALERT is supported for live rules; use dry-run for Google Ads actions');
    }

    // Determine scope entities
    let entities: Array<{ type: 'KEYWORD' | 'CAMPAIGN'; id: string; googleId: string; name: string; adGroupId?: string; adGroupGoogleId?: string }> = [];

    // Check if any action is keyword-level or campaign-level
    const hasKeywordActions = actions.some(a =>
        ['PAUSE_KEYWORD', 'ENABLE_KEYWORD', 'CHANGE_KEYWORD_BID', 'ADD_NEGATIVE_KEYWORD'].includes(a.type)
    );

    if (hasKeywordActions) {
        const kwWhere: any = {
            status: { not: 'REMOVED' },
            adGroup: { campaign: { accountId } }
        };

        if (scope.campaignIds?.length > 0) {
            kwWhere.adGroup.campaign.id = { in: scope.campaignIds };
        }

        const kws = await prisma.keyword.findMany({
            where: kwWhere,
            include: { adGroup: true }
        });

        entities = kws.map(k => ({
            type: 'KEYWORD' as const,
            id: k.id,
            googleId: k.googleId,
            name: k.text,
            adGroupId: k.adGroupId,
            adGroupGoogleId: k.adGroup?.googleId as string,
        }));
    } else {
        const campWhere: any = {
            status: { not: 'REMOVED' },
            accountId
        };

        if (scope.campaignIds?.length > 0) {
            campWhere.id = { in: scope.campaignIds };
        }

        const camps = await prisma.campaign.findMany({
            where: campWhere
        });

        entities = camps.map(c => ({
            type: 'CAMPAIGN' as const,
            id: c.id,
            googleId: c.googleId,
            name: c.name,
        }));
    }

    // Get Google Ads customer (skip if dry-run to avoid auth errors)
    let customer;
    if (!dryRun) {
        try {
            customer = await getCustomerForAccount(accountId);
        } catch (e) {
            console.warn('Could not get Google Ads customer, continuing in mock mode');
        }
    }

    const affected: AffectedEntity[] = [];
    const periodForFetch = conditions.conditions[0]?.period || '30d';

    for (const entity of entities) {
        const metrics = await fetchEntityMetrics(entity.type, entity.id, periodForFetch);
        const match = evaluateConditionGroup(conditions, metrics);

        if (match) {
            const actionResults = [];
            for (const action of actions) {
                const result = await executeActionForEntity(
                    action,
                    { ...entity, accountId },
                    customer as any,
                    dryRun,
                    metrics
                );
                actionResults.push(result);
            }
            affected.push({ ...entity, metrics, actions: actionResults });
        }
    }

    // Log execution
    await prisma.ruleExecution.create({
        data: {
            ruleId,
            status: 'COMPLETED',
            entitiesAffected: affected.length,
            log: affected as any,
            isDryRun: dryRun,
        }
    });

    if (!dryRun) {
        await prisma.rule.update({
            where: { id: ruleId },
            data: { lastRunAt: new Date() }
        });
    }

    return {
        dryRun,
        entitiesEvaluated: entities.length,
        entitiesAffected: affected.length,
        affected,
    };
}
