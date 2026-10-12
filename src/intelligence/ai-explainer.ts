import { GoogleGenerativeAI } from '@google/generative-ai';

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);
const flash = genAI.getGenerativeModel({ model: process.env.GEMINI_MODEL || 'gemini-pro' });

interface AnomalyContext {
    campaignName: string;
    accountName?: string;
    field: string;
    today: number;
    mean: number;
    zScore: number;
    direction: 'UP' | 'DOWN';
    percentChange: number;
    ctr?: number;
    avgCpc?: number;
    conversions?: number;
}

export async function explainAnomaly(anomaly: AnomalyContext): Promise<{
    causes: string[];
    action: string;
    monitor: string;
} | null> {
    if (!process.env.GEMINI_API_KEY || !process.env.GEMINI_MODEL) return null;
    try {
        const prompt = `You are a senior PPC analyst. Analyze this Google Ads anomaly:

Campaign: ${anomaly.campaignName}
Metric: ${anomaly.field}
Change: ${anomaly.direction} ${Math.abs(anomaly.percentChange).toFixed(1)}% vs 14-day avg
Today: ${anomaly.today.toFixed(3)} | 14-day avg: ${anomaly.mean.toFixed(3)} | Z-score: ${anomaly.zScore.toFixed(2)}
Related metrics: CTR=${anomaly.ctr?.toFixed(3) || 'N/A'}, Avg CPC=$${anomaly.avgCpc?.toFixed(2) || 'N/A'}, Conversions=${anomaly.conversions || 'N/A'}

Respond ONLY with valid JSON (no markdown, no explanation outside JSON):
{"causes":["reason1","reason2","reason3"],"action":"immediate action to take","monitor":"what to watch in next 48h"}`;

        const result = await flash.generateContent(prompt);
        const text = result.response.text().trim();
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (!jsonMatch) return null;
        return JSON.parse(jsonMatch[0]);
    } catch (err) {
        console.error('Gemini explainAnomaly failed:', err);
        return null;
    }
}

export async function explainOpportunity(context: {
    keywordText: string;
    campaignName: string;
    ctr: number;
    cpa: number;
    accountAvgCpa: number;
    bidMicros: number;
}): Promise<string | null> {
    if (!process.env.GEMINI_API_KEY || !process.env.GEMINI_MODEL) return null;
    try {
        const prompt = `You are a senior PPC analyst. Write a 2-sentence recommendation:
Keyword: "${context.keywordText}" in campaign "${context.campaignName}"
CTR: ${(context.ctr * 100).toFixed(2)}% (high performer), CPA: $${context.cpa.toFixed(2)} (account avg: $${context.accountAvgCpa.toFixed(2)})
Current bid: $${(context.bidMicros / 1e6).toFixed(2)}

Write why this keyword deserves a bid increase and by how much. Be specific and concise.`;

        const result = await flash.generateContent(prompt);
        return result.response.text().trim();
    } catch (err) {
        console.error('Gemini explainOpportunity failed:', err);
        return null;
    }
}

export async function explainWasteAlert(context: {
    ngram: string;
    spend: number;
    conversions: number;
    cpa: number;
    accountAvgCpa: number;
}): Promise<string | null> {
    if (!process.env.GEMINI_API_KEY || !process.env.GEMINI_MODEL) return null;
    try {
        const prompt = `You are a PPC analyst. Write a 2-sentence explanation for why this search term n-gram should be added as a negative keyword:
N-gram: "${context.ngram}"
Spend: $${context.spend.toFixed(2)}, Conversions: ${context.conversions}, CPA: $${context.cpa.toFixed(2)} (account avg: $${context.accountAvgCpa.toFixed(2)})

Be direct, specific, and mention the financial impact.`;

        const result = await flash.generateContent(prompt);
        return result.response.text().trim();
    } catch (err) {
        console.error('Gemini explainWasteAlert failed:', err);
        return null;
    }
}

export async function explainDecomposition(
    decomposition: unknown,
    metric: string,
    periodA: { start: string; end: string },
    periodB: { start: string; end: string }
): Promise<string | null> {
    if (!process.env.GEMINI_API_KEY || !process.env.GEMINI_MODEL) return null;
    try {
        const prompt = `You are a PPC analyst. Explain this metric decomposition in 2-3 sentences:
Metric: ${metric}
Period A (${periodA.start} to ${periodA.end}) vs Period B (${periodB.start} to ${periodB.end})
Decomposition: ${JSON.stringify(decomposition, null, 2)}

Explain what drove the change and what action to take. Be specific about which factors had the most impact.`;

        const result = await flash.generateContent(prompt);
        return result.response.text().trim();
    } catch (err) {
        console.error('Gemini explainDecomposition failed:', err);
        return null;
    }
}

export async function generateWeeklySummary(context: {
    accountName: string;
    totalSpend: number;
    totalConversions: number;
    cpa: number;
    roas: number;
    spendDelta: number;
    conversionsDelta: number;
    topCampaigns: Array<{ name: string; spend: number; conversions: number }>;
}): Promise<string | null> {
    if (!process.env.GEMINI_API_KEY || !process.env.GEMINI_MODEL) return null;
    try {
        const prompt = `You are a senior PPC analyst. Write a 3-paragraph weekly performance summary for this Google Ads account:

Account: ${context.accountName}
This week: Spend $${context.totalSpend.toFixed(2)} (${context.spendDelta > 0 ? '+' : ''}${context.spendDelta.toFixed(1)}% vs last week)
Conversions: ${context.totalConversions.toFixed(1)} (${context.conversionsDelta > 0 ? '+' : ''}${context.conversionsDelta.toFixed(1)}% vs last week)
CPA: $${context.cpa.toFixed(2)} | ROAS: ${context.roas.toFixed(2)}x
Top campaigns: ${context.topCampaigns.map(c => `${c.name} ($${c.spend.toFixed(0)}, ${c.conversions.toFixed(1)} conv)`).join('; ')}

Paragraph 1: What happened this week (key metrics)
Paragraph 2: What drove the performance (top factors)
Paragraph 3: What to do next week (actionable recommendations)`;

        const result = await flash.generateContent(prompt);
        return result.response.text().trim();
    } catch (err) {
        console.error('Gemini generateWeeklySummary failed:', err);
        return null;
    }
}
