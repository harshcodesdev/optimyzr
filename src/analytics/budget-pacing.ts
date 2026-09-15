import { prisma } from '../db';

interface CampaignRow {
    id: string;
    accountId: string;
    name: string;
    dailyBudgetMicros: bigint;
}

interface SpendRow {
    date: Date;
    costMicros: bigint;
}

function getDaysInMonth(date: Date): number {
    return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
}

export function calculatePacing(
    campaign: CampaignRow,
    spendHistory: SpendRow[]
): {
    campaignId: string;
    month: Date;
    targetBudget: number;
    spentSoFar: number;
    projectedSpend: number;
    pacingStatus: string;
    pacingPct: number;
} {
    const now = new Date();
    const daysInMonth = getDaysInMonth(now);
    const dayOfMonth = now.getDate();
    const daysRemaining = daysInMonth - dayOfMonth;

    const dailyBudget = Number(campaign.dailyBudgetMicros) / 1_000_000;
    const monthlyTarget = dailyBudget * daysInMonth;

    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const spentSoFar = spendHistory
        .filter(m => m.date >= startOfMonth)
        .reduce((sum, m) => sum + Number(m.costMicros) / 1_000_000, 0);

    const dailyRunRate = dayOfMonth > 0 ? spentSoFar / dayOfMonth : 0;
    const projectedSpend = spentSoFar + dailyRunRate * daysRemaining;

    const pacingPct = monthlyTarget > 0 ? projectedSpend / monthlyTarget : 1;

    let pacingStatus: string;
    if (pacingPct > 1.10) pacingStatus = 'CRITICAL_OVER';
    else if (pacingPct > 1.05) pacingStatus = 'AHEAD';
    else if (pacingPct < 0.85) pacingStatus = 'BEHIND';
    else if (pacingPct < 0.95) pacingStatus = 'SLOW';
    else pacingStatus = 'ON_TRACK';

    return {
        campaignId: campaign.id,
        month: startOfMonth,
        targetBudget: monthlyTarget,
        spentSoFar,
        projectedSpend,
        pacingStatus,
        pacingPct,
    };
}

export async function recalculatePacingForAccount(accountId: string): Promise<void> {
    const campaigns = await prisma.campaign.findMany({
        where: { accountId, status: { not: 'REMOVED' } },
        select: { id: true, name: true, accountId: true, dailyBudgetMicros: true },
    });

    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    for (const campaign of campaigns) {
        const spendHistory = await prisma.campaignMetric.findMany({
            where: {
                campaignId: campaign.id,
                date: { gte: startOfMonth }
            },
            select: { date: true, costMicros: true },
            orderBy: { date: 'asc' },
        });

        const pacing = calculatePacing(campaign, spendHistory);

        const dataObj = {
            targetBudget: pacing.targetBudget,
            spentSoFar: pacing.spentSoFar,
            projectedSpend: pacing.projectedSpend,
            pacingStatus: pacing.pacingStatus,
            pacingPct: pacing.pacingPct,
        };

        await prisma.budgetPacing.upsert({
            where: {
                campaignId_month: {
                    campaignId: pacing.campaignId,
                    month: pacing.month,
                }
            },
            create: {
                campaignId: pacing.campaignId,
                month: pacing.month,
                ...dataObj,
            },
            update: dataObj,
        });

        // Fire alert if critical
        if (pacing.pacingStatus === 'CRITICAL_OVER') {
            const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
            const existing = await prisma.alert.findFirst({
                where: {
                    entityId: pacing.campaignId,
                    type: 'BUDGET_OVERPACE',
                    isResolved: false,
                    createdAt: { gte: yesterday }
                }
            });

            if (!existing) {
                await prisma.alert.create({
                    data: {
                        type: 'BUDGET_OVERPACE',
                        severity: 'HIGH',
                        title: `Budget Overpace: ${campaign.name}`,
                        description: `Campaign is projected to spend ${(pacing.pacingPct * 100).toFixed(1)}% of monthly budget (${(pacing.spentSoFar).toFixed(2)} spent, ${pacing.projectedSpend.toFixed(2)} projected vs ${pacing.targetBudget.toFixed(2)} target)`,
                        entityType: 'CAMPAIGN',
                        entityId: pacing.campaignId,
                        entityName: campaign.name,
                        metadata: { pacingPct: pacing.pacingPct, projectedSpend: pacing.projectedSpend, targetBudget: pacing.targetBudget },
                        accountId: campaign.accountId,
                    }
                });
            }
        }
    }
}
