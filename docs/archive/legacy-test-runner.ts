import { prisma } from './src/db';
import { runIntelligence } from './src/intelligence/runner';
import { evaluateRule } from './src/rule-engine/evaluator';

async function main() {
    const demoAccount = await prisma.googleAdsAccount.findFirst();
    if (!demoAccount) {
        console.log('No demo account');
        return;
    }
    console.log(`Testing intelligence runner for ${demoAccount.id}...`);
    await runIntelligence(demoAccount.id);

    console.log(`Testing rules evaluator for ${demoAccount.id}...`);
    // Create a dummy rule if none exists
    let demoRule = await prisma.rule.findFirst({ where: { accountId: demoAccount.id } });
    if (!demoRule) {
        demoRule = await prisma.rule.create({
            data: {
                accountId: demoAccount.id,
                name: 'Test Waste Alert Rule',
                status: 'ACTIVE',
                conditions: {
                    operator: 'AND',
                    conditions: [
                        { field: 'metrics.cost', operator: 'gt', value: 50, period: '30d' },
                        { field: 'metrics.conversions', operator: 'lt', value: 1, period: '30d' }
                    ]
                },
                actions: [
                    { type: 'SEND_ALERT', params: { message: 'Waste detected via rule' } }
                ],
                scope: {
                    campaignIds: []
                }
            }
        });
    }

    const result = await evaluateRule(demoRule.id, demoAccount.id, true);
    console.log('Rule evaluation successful. Affected entities:', result.entitiesAffected);
}

main().catch(console.error).finally(() => prisma.$disconnect());
