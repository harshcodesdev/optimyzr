import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { validateEnvironment } from '../src/config';
import { encrypt, decrypt } from '../src/utils/crypto';
import { runGAQL } from '../src/utils/google-ads-rest';
import { extractNGrams, classifyNGrams } from '../src/analytics/ngram';

test('zero-conversion spending is classified as waste', () => {
    const phrases = extractNGrams([{ search_term: 'free widgets', clicks: 30, impressions: 200, cost_micros: 30_000_000, conversions: 0, ctr: 0.15 }], 1);
    const classified = classifyNGrams(phrases, 20, 0.03);
    assert.equal(classified.length, 2);
    assert.ok(classified.every(phrase => phrase.signal === 'WASTE'));
});

test('live non-alert rules fail before changing entities or execution records', async () => {
    const { prisma } = await import('../src/db');
    const { evaluateRule } = await import('../src/rule-engine/evaluator');
    const original = prisma.rule.findUnique;
    try {
        prisma.rule.findUnique = (async () => ({
            accountId: 'account-a', conditions: { operator: 'AND', conditions: [] },
            actions: [{ type: 'CHANGE_CAMPAIGN_BUDGET', params: {} }], scope: {},
        })) as any;
        await assert.rejects(evaluateRule('rule', 'account-a', false), /Only SEND_ALERT/);
        await assert.rejects(evaluateRule('rule', 'account-b', true), /not found for account/);
    } finally { prisma.rule.findUnique = original; }
});

test('startup rejects missing secrets and disabled certificate verification', () => {
    const env = { DATABASE_URL: 'postgresql://localhost/test', ENGINE_SECRET: 's'.repeat(32), ENCRYPTION_KEY: 'ab'.repeat(32) };
    assert.doesNotThrow(() => validateEnvironment(env));
    assert.throws(() => validateEnvironment({ ...env, ENGINE_SECRET: '' }), /ENGINE_SECRET/);
    assert.throws(() => validateEnvironment({ ...env, ENCRYPTION_KEY: 'g'.repeat(64) }), /ENCRYPTION_KEY/);
    assert.throws(() => validateEnvironment({ ...env, NODE_TLS_REJECT_UNAUTHORIZED: '0' }), /TLS/);
});

test('token encryption requires a valid key and uses distinct IVs', () => {
    const previous = process.env.ENCRYPTION_KEY;
    try {
        delete process.env.ENCRYPTION_KEY;
        assert.throws(() => encrypt('refresh-token'), /ENCRYPTION_KEY/);
        process.env.ENCRYPTION_KEY = 'ab'.repeat(32);
        const first = encrypt('refresh-token');
        assert.equal(decrypt(first), 'refresh-token');
        assert.notEqual(first, encrypt('refresh-token'));
    } finally {
        if (previous === undefined) delete process.env.ENCRYPTION_KEY;
        else process.env.ENCRYPTION_KEY = previous;
    }
});

test('GAQL follows pagination and propagates upstream errors', async () => {
    const original = global.fetch;
    const bodies: any[] = [];
    try {
        global.fetch = async (_url, init) => {
            bodies.push(JSON.parse(init?.body as string));
            return new Response(JSON.stringify(bodies.length === 1
                ? { results: [{ id: 1 }], nextPageToken: 'page-2' }
                : { results: [{ id: 2 }] }));
        };
        assert.deepEqual(await runGAQL('123', 'SELECT campaign.id FROM campaign', 'token'), [{ id: 1 }, { id: 2 }]);
        assert.equal(bodies[1].pageToken, 'page-2');
        global.fetch = async () => new Response('{"error":{"message":"denied"}}', { status: 403 });
        await assert.rejects(runGAQL('123', 'query', 'token'), /403: denied/);
    } finally { global.fetch = original; }
});

test('HTTP boundary protects APIs and refuses unfinished writes before DB access', async () => {
    process.env.ENGINE_SECRET = 's'.repeat(32);
    const { default: app } = await import('../src/index');
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address() as { port: number };
    const base = `http://127.0.0.1:${address.port}`;
    try {
        assert.equal((await fetch(`${base}/health`)).status, 200);
        assert.equal((await fetch(`${base}/api/campaigns`)).status, 401);
        for (const [method, path] of [
            ['PATCH', '/api/campaigns/example/status'], ['PATCH', '/api/campaigns/example/budget'],
            ['POST', '/api/ngrams/add-negatives'], ['POST', '/api/ngrams/create-keyword'],
        ]) {
            const response = await fetch(`${base}${path}`, { method, headers: { 'x-engine-secret': process.env.ENGINE_SECRET } });
            assert.equal(response.status, 501, path);
        }
        const response = await fetch(`${base}/health`, { headers: { Origin: 'https://localhost.attacker.example' } });
        assert.notEqual(response.headers.get('access-control-allow-origin'), 'https://localhost.attacker.example');
    } finally { await new Promise<void>(resolve => server.close(() => resolve())); }
});
