import cron from 'node-cron';
import { prisma } from '../db';
import { syncAllAccounts } from './sync';
import { runIntelligence } from '../intelligence/runner';
import { recalculatePacingForAccount } from '../analytics/budget-pacing';

export function startScheduler(): void {
    console.log('[Scheduler] Starting cron jobs...');

    // Every 30 minutes — sync campaign metrics (last 3 days)
    cron.schedule('*/30 * * * *', async () => {
        console.log('[Cron] 30min: syncing campaign metrics');
        try {
            await syncAllAccounts();
        } catch (err) {
            console.error('[Cron] Campaign sync error:', err);
        }
    });

    // Every 5 minutes — budget pacing recalculation + alert check
    cron.schedule('*/5 * * * *', async () => {
        try {
            const accounts = await prisma.googleAdsAccount.findMany({ select: { id: true } });
            for (const account of accounts) {
                await recalculatePacingForAccount(account.id);
            }
        } catch (err) {
            console.error('[Cron] Pacing recalc error:', err);
        }
    });

    // Daily at 6am — intelligence engine (anomaly detection + Gemini insights)
    cron.schedule('0 6 * * *', async () => {
        console.log('[Cron] Daily: running intelligence engine');
        try {
            const accounts = await prisma.googleAdsAccount.findMany({ select: { id: true } });
            for (const account of accounts) {
                await runIntelligence(account.id);
            }
        } catch (err) {
            console.error('[Cron] Intelligence error:', err);
        }
    });

    // Every Monday 8am — weekly summaries (handled inside runner.ts dayOfWeek check)
    cron.schedule('0 8 * * 1', async () => {
        console.log('[Cron] Monday: weekly summary generation');
        try {
            const accounts = await prisma.googleAdsAccount.findMany({ select: { id: true } });
            for (const account of accounts) {
                await runIntelligence(account.id);
            }
        } catch (err) {
            console.error('[Cron] Weekly summary error:', err);
        }
    });

    // Rule engine — evaluate active rules per their frequency
    cron.schedule('0 * * * *', async () => {
        // Hourly rules
        await evaluateDueRules('HOURLY');
    });

    cron.schedule('0 9 * * *', async () => {
        // Daily rules at 9am
        await evaluateDueRules('DAILY');
    });

    cron.schedule('0 9 * * 1', async () => {
        // Weekly rules on Monday 9am
        await evaluateDueRules('WEEKLY');
    });

    console.log('[Scheduler] All cron jobs registered ✓');
}

async function evaluateDueRules(frequency: string): Promise<void> {
    try {
        const rules = await prisma.rule.findMany({
            where: { isActive: true, frequency },
            select: { id: true, accountId: true },
        });

        const { evaluateRule } = await import('../rule-engine/evaluator');
        for (const rule of rules) {
            try {
                await evaluateRule(rule.id, rule.accountId, false);
                console.log(`[RuleEngine] Rule ${rule.id} executed`);
            } catch (err) {
                console.error(`[RuleEngine] Rule ${rule.id} failed:`, err);
            }
        }
    } catch (err) {
        console.error(`[Cron] Rule evaluation (${frequency}) error:`, err);
    }
}
