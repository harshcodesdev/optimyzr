// Run against the disposable, seeded CI database and a running local service.
const assert = require('node:assert/strict');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
    const account = await prisma.googleAdsAccount.findUnique({ where: { googleCustomerId: '0000000000' } });
    assert.ok(account, 'seeded demo account exists');
    const response = await fetch(`http://localhost:4000/api/metrics/dashboard?accountId=${account.id}&days=30`, {
        headers: { 'x-engine-secret': process.env.ENGINE_SECRET },
    });
    assert.equal(response.status, 200, await response.clone().text());
    const report = await response.json();
    assert.ok(report.current && report.previous && Array.isArray(report.timeSeries));
    assert.ok(Number(report.current.total_cost_micros) > 0, 'synthetic report contains spend');
    assert.ok(await prisma.campaignMetric.count({ where: { campaign: { accountId: account.id } } }) > 0);
    console.log('Synthetic dashboard smoke test passed');
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
