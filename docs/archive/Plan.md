AdPilot­
End-to-End Implementation Plan
A Professional Google Ads Intelligence Platform
Built to Compete with Optmyzr — and Beat It

Stack: Next.js 14 · Node.js/Express · PostgreSQL/Prisma · Gemini AI · Chart.js · D3.js · Framer Motion

Timeline: 3–4 Weeks

0. What This Is and What It Is Not
The goal is not to clone Optmyzr feature-for-feature. The goal is to build the 5 things that matter most to PPC professionals, and build them 10x better than Optmyzr does — with a UI that feels like a modern product, not a 2015 SaaS dashboard.

Optmyzr's strength is breadth — 50+ tools stitched together. Its weakness is depth and UX coherence. AdPilot inverts this: fewer features, far more depth, a UI that earns trust on first glance.

The five pillars of AdPilot are:
    • The Sync Engine — real-time Google Ads data in your database, always fresh
    • The Rule Engine — no-code automation that actually understands PPC logic
    • The Intelligence Engine — Gemini-powered insights that tell you WHAT changed and WHY
    • The Search Term Lab — N-gram analysis as a first-class product, not a CSV export
    • The Command Center — a dashboard that makes every number actionable

1. Architecture Overview
1.1 Repository & Service Split
Two services. One repository (monorepo with npm workspaces).

Service	Description
web/ (Next.js 14)	App Router, all UI, Next.js API routes for lightweight endpoints (auth, user prefs, webhook receives). Deployed to Vercel.
engine/ (Node.js + Express)	The brain. Handles all Google Ads API calls, cron sync jobs, rule evaluation, analytics pipeline, AI calls. Deployed to Railway. Communicates with web/ via internal REST API (shared secret) and writes to shared PostgreSQL.

Why separate engine? Next.js on Vercel has a 10-second function timeout and no persistent processes. The Rule Engine needs long-running cron jobs, queue workers, and streaming API calls. Railway runs these natively with no timeout.
1.2 Data Flow Diagram
The canonical flow — every feature follows this loop:

    • Google Ads API → Sync Worker (engine) → PostgreSQL → Next.js API route → React UI
    • UI action (e.g., apply rule) → Next.js API → engine REST endpoint → Google Ads API mutate → confirmation stored in PostgreSQL → UI updates via SWR revalidation
    • Cron job (engine, node-cron) → fetch fresh data → analytics pipeline → Gemini AI → insight records stored in DB → UI surfaces them
1.3 Tech Stack — Every Library, Every Decision

Layer	Library / Tool	Version	Why
Google Ads	google-ads-api (Opteo)	^23.0	Best Node.js client, typed GAQL, supports mutations
AI	@google/generative-ai	^0.21	Gemini 1.5 Flash for low-latency, Pro for deep analysis
ORM	Prisma	^5.x	Type-safe, migrations, great with PostgreSQL
Job Queue	node-cron	^3.x	Simple cron within Railway — no Redis needed at MVP scale
Auth	NextAuth.js v5	^5.x	Google OAuth built-in, session management
Charts	Chart.js + react-chartjs-2	^4.x	Most performant for real-time data-dense charts
Viz	D3.js	^7.x	N-gram bubble chart, Cause Chart waterfall
Motion	Framer Motion	^11.x	Microinteractions, page transitions
UI	shadcn/ui + Tailwind	latest	Consistent, professional, headless
State	Zustand	^4.x	Lightweight global state (selected account, date range)
Data fetching	SWR	^2.x	Real-time UI with stale-while-revalidate
Validation	Zod	^3.x	Schema validation on API routes and rule engine
Background jobs	Railway cron (engine)	—	Runs engine/src/workers/*.ts on schedule

2. Google Ads API Setup (Do This Day 1)
This takes 1–3 days to approve. Start immediately. You can build the full UI with seeded data while waiting for API access.
2.1 Step-by-Step Developer Token Process
Step 1: Create a Production Manager Account (MCC)
    • Go to ads.google.com → click 'Start now' → choose 'Manage multiple accounts'
    • Use a fresh Google account not linked to any existing Google Ads account
    • Complete business info with a live website URL (GitHub Pages works fine)
    • This is your production MCC. You will use its developer token for ALL API calls, including against test accounts

Step 2: Apply for Developer Token
MY token: 
DbAK2QoVCIuK-LtY5lEiKQ
    • Inside your MCC: Tools & Settings → Setup → API Center
    • Fill out the API Access form. Describe the app honestly: 'PPC management platform for Google Ads accounts'
    • You will receive either: Explorer Access (immediate, ~2880 ops/day on production) OR Test Account Access (immediate, test accounts only)
    • Either works for your demo. Test Account Access + seeded DB data is sufficient to impress

Step 3: Create Test MCC and Test Client Accounts
    • Go to ads.google.com/intl/en_us/home/tools/manager-accounts/ and create a TEST Manager account (separate link, creates account with red 'TEST' label)
    • Under your test MCC, create 2–3 test client accounts
    • Create campaigns, ad groups, keywords inside these test accounts via the API or UI
    • IMPORTANT: Test accounts have zero serving metrics (impressions, clicks, cost are 0). This is where your seeding strategy comes in

Step 4: OAuth 2.0 Setup
    • Google Cloud Console → New Project → Enable 'Google Ads API'
    • OAuth consent screen → External → Add scopes: https://www.googleapis.com/auth/adwords
    • Create OAuth credentials → Web application → Add redirect URI: http://localhost:3000/api/auth/callback/google (dev) + your Vercel URL (prod)
    • Save client_id, client_secret. These go in .env
SECRET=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
CLIENT_ID=
1045817696253-shd6rr8cn9fn0c9culnv6ifru8rq2isa.apps.googleusercontent.com

Step 5: Environment Variables
GOOGLE_ADS_DEVELOPER_TOKEN=DbAK2QoVCIuK-LtY5lEiKQ
GOOGLE_ADS_CLIENT_ID=1045817696253-shd6rr8cn9fn0c9culnv6ifru8rq2isa.apps.googleusercontent.com
GOOGLE_ADS_CLIENT_SECRET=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
GOOGLE_ADS_LOGIN_CUSTOMER_ID=304-412-6303
GEMINI_API_KEY=REDACTED_GOOGLE_API_KEY
DATABASE_URL=postgresql://...
ENGINE_SECRET=random_shared_secret_for_web_to_engine_calls
2.2 The Data Strategy: Real Structure + Seeded Metrics
Since test accounts have zero serving data, you need a strategy to show realistic-looking PPC data in your demo without spending money on real ads:

What's REAL (from API)	What's SEEDED (in your DB)
Campaign names, IDs, structure	90 days of daily metric snapshots per campaign
Ad group hierarchy	Search term data with realistic CTR/CPC/CPA spread
Keyword list + match types	Keyword performance history
Budget settings	Anomaly events (days where metrics spike or drop)
Account settings	Conversion actions + conversion history

Build a seed script (engine/src/scripts/seed-metrics.ts) that generates realistic metric data for each campaign in your test account. Use real PPC benchmark distributions — e-commerce campaigns avg 2–5% CTR, B2B avg 0.5–2%. This makes your demo completely indistinguishable from a real account to a founder reviewing it.

3. Database Schema (Prisma)
This is the canonical schema. Every feature draws from this foundation. Build all of this in Week 1.

3.1 Account & Auth Models
model User {
  id            String   @id @default(cuid())
  email         String   @unique
  name          String?
  image         String?
  accounts      GoogleAdsAccount[]
  createdAt     DateTime @default(now())
}

model GoogleAdsAccount {
  id               String   @id @default(cuid())
  googleCustomerId String   @unique  // 10-digit ID, no hyphens
  name             String
  currency         String   @default("USD")
  timezone         String
  refreshToken     String   // encrypted with AES-256
  lastSyncedAt     DateTime?
  userId           String
  user             User     @relation(fields: [userId], references: [id])
  campaigns        Campaign[]
  rules            Rule[]
  alerts           Alert[]
}
3.2 Campaign Hierarchy Models
model Campaign {
  id               String          @id @default(cuid())
  googleId         String
  name             String
  status           CampaignStatus  // ENABLED | PAUSED | REMOVED
  channelType      String          // SEARCH | SHOPPING | PMAX
  biddingStrategy  String          // TARGET_CPA | TARGET_ROAS | MANUAL_CPC
  dailyBudgetMicros BigInt
  accountId        String
  account          GoogleAdsAccount @relation(...)
  adGroups         AdGroup[]
  dailyMetrics     CampaignMetric[]
  budgetPacing     BudgetPacing[]
}

model AdGroup {
  id         String @id @default(cuid())
  googleId   String
  name       String
  status     String
  cpcBidMicros BigInt?
  campaignId String
  campaign   Campaign  @relation(...)
  keywords   Keyword[]
}

model Keyword {
  id           String @id @default(cuid())
  googleId     String
  text         String
  matchType    String   // BROAD | PHRASE | EXACT
  status       String
  cpcBidMicros BigInt?
  qualityScore Int?
  adGroupId    String
  adGroup      AdGroup @relation(...)
  dailyMetrics KeywordMetric[]
}
3.3 Metrics Tables (Time-Series Snapshots)
model CampaignMetric {
  id              String   @id @default(cuid())
  date            DateTime
  campaignId      String
  campaign        Campaign @relation(...)
  clicks          Int
  impressions     Int
  costMicros      BigInt
  conversions     Float
  conversionValue Float
  ctr             Float    // computed: clicks/impressions
  avgCpcMicros    BigInt   // computed: cost/clicks
  @@unique([campaignId, date])
  @@index([campaignId, date])
}

model SearchTermSnapshot {
  id            String   @id @default(cuid())
  snapshotDate  DateTime
  searchTerm    String
  campaignId    String
  adGroupId     String
  clicks        Int
  impressions   Int
  costMicros    BigInt
  conversions   Float
  ctr           Float
  @@index([snapshotDate, campaignId])
}
3.4 Rule Engine Models
model Rule {
  id          String     @id @default(cuid())
  name        String
  description String?
  isActive    Boolean    @default(true)
  conditions  Json       // ConditionGroup[]
  actions     Json       // Action[]
  scope       Json       // {campaignIds?: string[], all?: boolean}
  frequency   RuleFrequency  // HOURLY | DAILY | WEEKLY
  lastRunAt   DateTime?
  nextRunAt   DateTime?
  accountId   String
  executions  RuleExecution[]
}

model RuleExecution {
  id               String   @id @default(cuid())
  ruleId           String
  rule             Rule     @relation(...)
  executedAt       DateTime @default(now())
  status           String   // COMPLETED | FAILED | SKIPPED
  entitiesAffected Int      @default(0)
  log              Json     // [{entity, action, before, after}]
  error            String?
}
3.5 Intelligence & Alert Models
model Insight {
  id          String   @id @default(cuid())
  type        String   // ANOMALY | OPPORTUNITY | WARNING | TREND
  severity    String   // HIGH | MEDIUM | LOW
  title       String
  body        String   // AI-generated explanation
  entityType  String   // CAMPAIGN | KEYWORD | ACCOUNT
  entityId    String
  metadata    Json     // {delta, metric, period, ...}
  isRead      Boolean  @default(false)
  accountId   String
  createdAt   DateTime @default(now())
}

model BudgetPacing {
  id              String   @id @default(cuid())
  campaignId      String
  campaign        Campaign @relation(...)
  month           DateTime // first day of month
  targetBudget    Float    // monthly budget
  spentSoFar      Float
  projectedSpend  Float    // linear projection to month end
  pacingStatus    String   // AHEAD | BEHIND | ON_TRACK | CRITICAL
  updatedAt       DateTime @updatedAt
}

4. The Sync Engine (engine/src/workers/sync.ts)
The sync engine is what makes AdPilot feel alive. Every insight, every rule evaluation, every dashboard number depends on fresh data. This is the foundation everything else builds on.
4.1 How the Sync Worker Works
The sync worker runs on Railway as a persistent Node.js process. It uses node-cron to schedule jobs:

Cron Expression	Job Description
*/30 * * * *  (every 30 min)	Sync campaign-level metrics for last 3 days
0 */2 * * *   (every 2 hours)	Sync keyword metrics + search terms
0 6 * * *     (daily at 6am)	Full sync: structure + 30-day history refresh
*/5 * * * *   (every 5 min)	Budget pacing recalculation + alert check
4.2 GAQL Queries You Will Use
These are the actual Google Ads Query Language queries your sync worker runs:

Campaign Performance (daily)
SELECT
  campaign.id, campaign.name, campaign.status,
  campaign.advertising_channel_type,
  campaign.bidding_strategy_type,
  campaign_budget.amount_micros,
  metrics.clicks, metrics.impressions, metrics.cost_micros,
  metrics.conversions, metrics.conversions_value,
  metrics.ctr, metrics.average_cpc,
  segments.date
FROM campaign
WHERE segments.date BETWEEN '2024-01-01' AND '2024-03-13'
  AND campaign.status != 'REMOVED'
ORDER BY segments.date DESC

Search Term Performance (30 days)
SELECT
  search_term_view.search_term,
  search_term_view.status,
  campaign.id, campaign.name,
  ad_group.id, ad_group.name,
  metrics.clicks, metrics.impressions,
  metrics.cost_micros, metrics.conversions, metrics.ctr,
  segments.date
FROM search_term_view
WHERE segments.date DURING LAST_30_DAYS
  AND metrics.impressions > 0

Keyword Performance + Quality Score
SELECT
  ad_group_criterion.keyword.text,
  ad_group_criterion.keyword.match_type,
  ad_group_criterion.status,
  ad_group_criterion.quality_info.quality_score,
  ad_group_criterion.cpc_bid_micros,
  ad_group.id, campaign.id,
  metrics.clicks, metrics.impressions,
  metrics.cost_micros, metrics.conversions, metrics.ctr
FROM keyword_view
WHERE segments.date DURING LAST_30_DAYS
4.3 Sync Worker Code Structure
// engine/src/workers/sync.ts
import { GoogleAdsApi } from 'google-ads-api';
import { prisma } from '../db';
import cron from 'node-cron';

export async function syncCampaignMetrics(accountId: string) {
  const account = await prisma.googleAdsAccount.findUnique(...)
  const client = new GoogleAdsApi({ client_id, client_secret, developer_token });
  const customer = client.Customer({
    customer_id: account.googleCustomerId,
    refresh_token: decrypt(account.refreshToken),
    login_customer_id: process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID
  });

  const rows = await customer.query(`...GAQL query...`);

  // Upsert into CampaignMetric table — never INSERT duplicates
  await prisma.$transaction(
    rows.map(row => prisma.campaignMetric.upsert({
      where: { campaignId_date: { campaignId: row.campaign.id, date } },
      create: { ...metricsFromRow(row) },
      update: { ...metricsFromRow(row) }
    }))
  );
}

5. The Rule Engine — The Core Product
This is the hardest and most impressive part of the build. A working Rule Engine with a visual builder, real mutation execution, and dry-run mode will get you hired on the spot.
5.1 Data Model: Conditions and Actions (JSON Schema)
Rules are stored as JSON in PostgreSQL. The schema must be flexible enough to express any PPC logic while being structured enough for a no-code UI to build and serialize.

Condition Group Schema
interface ConditionGroup {
  operator: 'AND' | 'OR';
  conditions: Condition[];
}

interface Condition {
  field: MetricField;       // e.g. 'metrics.cpa', 'campaign.status'
  operator: CompareOp;      // 'gt' | 'lt' | 'gte' | 'lte' | 'eq' | 'neq'
  value: number | string;
  period?: '7d' | '14d' | '30d'; // time window for metric evaluation
}

type MetricField =
  | 'metrics.cpa'
  | 'metrics.ctr'
  | 'metrics.avg_cpc'
  | 'metrics.roas'
  | 'metrics.impressions'
  | 'metrics.conversions'
  | 'metrics.cost'
  | 'campaign.daily_budget'
  | 'keyword.quality_score'
  | 'pacing.percent_spent'; // budget pacing %

Action Schema
interface Action {
  type: ActionType;
  params: Record<string, any>;
}

type ActionType =
  | 'PAUSE_KEYWORD'         // params: {}
  | 'ENABLE_KEYWORD'        // params: {}
  | 'PAUSE_CAMPAIGN'        // params: {}
  | 'CHANGE_KEYWORD_BID'    // params: {type: 'SET'|'INCREASE'|'DECREASE', value, unit: 'ABS'|'PCT'}
  | 'CHANGE_CAMPAIGN_BUDGET'// params: {type: 'SET'|'INCREASE'|'DECREASE', value, unit: 'ABS'|'PCT'}
  | 'ADD_NEGATIVE_KEYWORD'  // params: {matchType: 'PHRASE'|'EXACT', campaignLevel: boolean}
  | 'SEND_ALERT'            // params: {message: string}
5.2 Rule Evaluator (The Algorithm)
The evaluator is the most complex piece. Here is the exact logic it implements:

// engine/src/rule-engine/evaluator.ts

async function evaluateRule(rule: Rule, account: GoogleAdsAccount) {
  // 1. Determine scope — which entities does this rule apply to?
  const scope = getEntitiesInScope(rule.scope, account);
  // scope = [{ type: 'KEYWORD', id, campaignId, adGroupId, ... }]

  const affected: AffectedEntity[] = [];

  for (const entity of scope) {
    // 2. Fetch metric snapshot for entity over required periods
    const metrics = await fetchEntityMetrics(entity, rule.conditions);
    // metrics = { cpa: 45.20, ctr: 0.023, cost: 234.50, ... }

    // 3. Evaluate condition group (recursive AND/OR)
    const match = evaluateConditionGroup(rule.conditions, metrics);

    if (match) {
      // 4. Execute actions (or dry-run: log only)
      const result = await executeActions(rule.actions, entity, account);
      affected.push({ entity, result });
    }
  }

  // 5. Store execution record
  await prisma.ruleExecution.create({
    data: { ruleId: rule.id, entitiesAffected: affected.length, log: affected }
  });
}

Condition Evaluator (recursive)
function evaluateConditionGroup(group: ConditionGroup, metrics: Metrics): boolean {
  const results = group.conditions.map(c => evaluateSingleCondition(c, metrics));
  return group.operator === 'AND' ? results.every(Boolean) : results.some(Boolean);
}

function evaluateSingleCondition(c: Condition, metrics: Metrics): boolean {
  const value = getMetricValue(metrics, c.field, c.period);
  switch (c.operator) {
    case 'gt':  return value > c.value;
    case 'lt':  return value < c.value;
    case 'gte': return value >= c.value;
    case 'lte': return value <= c.value;
    case 'eq':  return value === c.value;
    default: return false;
  }
}
5.3 Action Execution (Mutations to Google Ads API)
This is where AdPilot actually changes things in Google Ads. Each action type maps to a specific Google Ads API mutation:

Action	Google Ads API Mutation
PAUSE_KEYWORD	customer.adGroupCriteria.mutate([{ updateMask: 'status', resource: { status: PAUSED } }])
CHANGE_KEYWORD_BID	customer.adGroupCriteria.mutate([{ updateMask: 'cpc_bid_micros', resource: { cpc_bid_micros: newBidMicros } }])
PAUSE_CAMPAIGN	customer.campaigns.mutate([{ updateMask: 'status', resource: { status: PAUSED } }])
CHANGE_CAMPAIGN_BUDGET	customer.campaignBudgets.mutate([{ updateMask: 'amount_micros', resource: { amount_micros } }])
ADD_NEGATIVE_KEYWORD	customer.campaignCriteria.mutate([{ create: { keyword: { text, match_type }, negative: true } }])

Dry-Run Mode: Every rule has a 'Preview' button. In preview, the evaluator runs the full condition check and shows EXACTLY which keywords/campaigns would be affected and what changes would be made — without executing. This is the feature that makes PPC managers trust your tool.
5.4 Rule Engine UI — The No-Code Builder
The UI for building rules is the most UX-sensitive part of the engine. The builder must feel like assembling lego blocks, not writing configuration.

Visual Structure
    • Top bar: Rule name, frequency selector (Hourly/Daily/Weekly), scope picker (All campaigns / Select campaigns), Enable/Disable toggle, Save + Preview buttons
    • IF section: One or more condition rows. Each row: [METRIC dropdown] [OPERATOR dropdown] [VALUE input] [PERIOD dropdown] [X remove]. Add Condition Group (AND/OR nested)
    • THEN section: One or more action cards. Each card: [ACTION TYPE] [params]. E.g. 'Change keyword bid → Increase by 15%'
    • Preview panel (slides in from right): Table showing 'If rule ran now, these N entities would be affected:' with before/after values per entity

Key UX Details
    • Condition rows show real metric values next to the field label — e.g. 'CPA (Current avg: $42.30)' so the user knows what they're comparing against
    • Action preview auto-fills: 'This would change 7 keyword bids from an average of $1.20 to $1.38'
    • Framer Motion animate-in for each new condition/action row
    • Auto-save draft to localStorage every 2 seconds

6. The Intelligence Engine (Gemini AI)
The intelligence engine is what separates AdPilot from a reporting tool. It doesn't just show you data — it tells you what happened, why, and what to do about it.
6.1 Anomaly Detection (Algorithmic, Before AI)
Anomaly detection runs on the engine service, not in Gemini. Gemini only explains anomalies that the algorithm detects first. This makes the AI calls targeted and fast:

// engine/src/intelligence/anomaly-detector.ts

interface AnomalyDetectorConfig {
  metricField: 'clicks' | 'ctr' | 'costMicros' | 'conversions' | 'cpa';
  windowDays: 14;      // baseline period
  zScoreThreshold: 2;  // standard deviations to flag
}

async function detectAnomalies(campaignId: string): Promise<Anomaly[]> {
  // Fetch last 30 days of daily metrics
  const metrics = await prisma.campaignMetric.findMany({
    where: { campaignId },
    orderBy: { date: 'desc' },
    take: 30
  });

  const anomalies: Anomaly[] = [];

  for (const field of ['clicks', 'ctr', 'conversions'] as const) {
    const values = metrics.map(m => m[field]);
    const baseline = values.slice(1, 15); // days 2-15 as baseline
    const today = values[0];

    const mean = baseline.reduce((a, b) => a + b, 0) / baseline.length;
    const std = Math.sqrt(baseline.reduce((a, b) => a + (b-mean)**2, 0) / baseline.length);
    const zScore = Math.abs((today - mean) / std);

    if (zScore > 2 && std > 0) {
      anomalies.push({ field, today, mean, zScore, direction: today > mean ? 'UP' : 'DOWN' });
    }
  }
  return anomalies;
}
6.2 Gemini Integration — The AI Explainer
Once anomalies are detected, Gemini generates the human explanation. The prompt is structured to give Gemini exactly the data it needs to be precise, not generic:

// engine/src/intelligence/ai-explainer.ts
import { GoogleGenerativeAI } from '@google/generative-ai';

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);
const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });

async function explainAnomaly(anomaly: Anomaly, context: AccountContext) {
  const prompt = `
You are a senior PPC analyst. Analyze this Google Ads anomaly and explain:
1. What likely caused it (3 possible reasons, ranked by likelihood)
2. What immediate action to take
3. What to monitor over next 48 hours

Account: ${context.accountName}
Campaign: ${context.campaignName}  
Anomaly: ${anomaly.field} dropped/spiked ${anomaly.direction}
Today: ${anomaly.today} | 14-day avg: ${anomaly.mean} | Z-score: ${anomaly.zScore}
Related metrics today: CTR=${context.ctr}, CPC=$${context.avgCpc}, Conversions=${context.conversions}
Recent changes (last 7 days): ${context.changeHistory}

Respond in JSON: { causes: string[], action: string, monitor: string }
  `;
  const result = await model.generateContent(prompt);
  return JSON.parse(result.response.text());
}
6.3 Insight Types & How They Surface
Insight Type	Trigger & Gemini Role
ANOMALY	Algorithm detects Z-score > 2 on any metric. Gemini explains causes + action.
OPPORTUNITY	Keyword with CTR > 8% and no bid increase in 14 days. Gemini suggests bid strategy.
WASTE_ALERT	N-gram with CPA > 3x account avg and spend > $50. Gemini writes negative keyword rationale.
BUDGET_WARNING	Pacing algo projects overspend > 110% of monthly target. Gemini advises rebalancing.
QUALITY_SCORE	Keyword QS drops from >= 7 to <= 5. Gemini suggests ad copy + landing page fixes.
WEEKLY_SUMMARY	Every Monday, Gemini generates a 3-paragraph narrative of last 7 days performance.
6.4 The Recommendations Queue
Insights surface in a prioritized queue in the UI — the 'Action Center'. Items are ordered by estimated revenue impact:

    • Impact Score formula: (estimated_daily_savings + estimated_revenue_gain) × confidence_score
    • Each recommendation has: Title, 1-line summary, Impact badge (e.g. 'Save ~$340/mo'), 'Apply Now' button (fires mutation immediately), 'Preview Impact' button (dry-run), 'Dismiss' (with reason picker)
    • Applied recommendations are tracked in DB with before/after metrics to measure real impact. Show this as 'You saved $1,240 last 30 days' on the dashboard.

7. PPC Investigator — Root Cause Analysis
Optmyzr's Cause Chart is one of their strongest features. AdPilot's version goes further: it decomposes performance changes automatically and layers in Gemini to explain the drivers.
7.1 The Metric Decomposition Algorithm
The investigator answers: 'My conversions dropped 40% this week. Why?' It decomposes the change into its mathematical drivers:

The decomposition uses this identity:
Conversions = Impressions × CTR × CVR

And for spend:
Cost = Impressions × CTR × CPC

// engine/src/investigator/decompose.ts

interface DecompositionResult {
  metric: string;           // 'conversions'
  periodA: MetricSnapshot;  // comparison period
  periodB: MetricSnapshot;  // current period
  delta: number;            // absolute change
  deltaPercent: number;     // % change
  drivers: Driver[];        // sorted by contribution
}

interface Driver {
  component: 'impressions' | 'ctr' | 'cvr' | 'cpc';
  contribution: number;     // % of total delta explained by this factor
  direction: 'positive' | 'negative' | 'neutral';
  valueA: number;
  valueB: number;
}

function decomposeConversionDelta(a: MetricSnapshot, b: MetricSnapshot): Driver[] {
  // Marginal attribution: hold all other factors constant
  const impliedConvA = a.impressions * a.ctr * a.cvr;
  const impliedConvB = b.impressions * b.ctr * b.cvr;

  // Isolate impression effect (hold CTR, CVR at period A levels)
  const impressionEffect = (b.impressions - a.impressions) * a.ctr * a.cvr;
  // Isolate CTR effect (hold impressions at B, CVR at A)
  const ctrEffect = b.impressions * (b.ctr - a.ctr) * a.cvr;
  // Isolate CVR effect (hold impressions and CTR at B)
  const cvrEffect = b.impressions * b.ctr * (b.cvr - a.cvr);

  // Each effect as % of total delta
  const totalDelta = impliedConvB - impliedConvA;
  return [
    { component: 'impressions', contribution: (impressionEffect / totalDelta) * 100 },
    { component: 'ctr', contribution: (ctrEffect / totalDelta) * 100 },
    { component: 'cvr', contribution: (cvrEffect / totalDelta) * 100 },
  ].sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));
}
7.2 Top Movers Analysis
Alongside decomposition, the investigator shows which specific campaigns/ad groups/keywords changed most (by absolute value AND by percentage):

// Top movers query
SELECT c.name, c.id,
  SUM(m_now.conversions) as conversions_now,
  SUM(m_prev.conversions) as conversions_prev,
  SUM(m_now.conversions) - SUM(m_prev.conversions) as delta
FROM Campaign c
JOIN CampaignMetric m_now ON c.id = m_now.campaignId
  AND m_now.date >= NOW() - INTERVAL '7 days'
JOIN CampaignMetric m_prev ON c.id = m_prev.campaignId
  AND m_prev.date BETWEEN NOW() - INTERVAL '14 days' AND NOW() - INTERVAL '7 days'
GROUP BY c.id ORDER BY ABS(delta) DESC LIMIT 10
7.3 Investigator UI
    • Date range picker: 'This week vs last week', 'This month vs last month', custom
    • Primary metric selector: Conversions | Cost | Clicks | Impressions | CTR | ROAS
    • Waterfall/bridge chart (D3.js): Shows baseline, then each driver as a bar (green = positive contribution, red = negative). Final bar = actual result. This is the visual that makes founders say wow.
    • Top Movers table: Campaign/Ad Group/Keyword tabs. Sortable by delta, % change. Click a row to drill into that entity's decomposition.
    • Gemini summary panel: 1-paragraph natural language explanation of the decomposition, with specific recommendations

8. Search Term Lab — N-Gram Analysis
N-gram analysis is already a known feature in PPC. AdPilot's version wins by making it interactive, visual, and directly actionable — not a CSV you download and open in Excel.
8.1 The N-Gram Algorithm
// engine/src/analytics/ngram.ts

interface NGram {
  phrase: string;         // '1-gram: shoe', '2-gram: running shoes'
  n: 1 | 2 | 3;
  occurrences: number;    // how many search terms contain this n-gram
  clicks: number;         // sum of clicks from all containing terms
  impressions: number;
  costMicros: bigint;
  conversions: number;
  ctr: number;            // computed: clicks / impressions
  cpa: number;            // computed: cost / conversions (in dollars)
  conversionRate: number; // conversions / clicks
}

function extractNGrams(searchTerms: SearchTermSnapshot[], n: 1 | 2 | 3): NGram[] {
  const ngramMap = new Map<string, NGramAccumulator>();

  for (const term of searchTerms) {
    const words = term.searchTerm.toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')
      .split(/\s+/)
      .filter(w => w.length > 1);  // skip single-char words

    // Generate all n-grams of length n from this term
    for (let i = 0; i <= words.length - n; i++) {
      const phrase = words.slice(i, i + n).join(' ');

      // Accumulate absolute values (NOT calculated metrics)
      // Rule: always sum absolute values first, then compute ratios after
      if (!ngramMap.has(phrase)) {
        ngramMap.set(phrase, { phrase, n, occurrences: 0,
          clicks: 0, impressions: 0, costMicros: 0n, conversions: 0 });
      }
      const acc = ngramMap.get(phrase)!;
      acc.occurrences++;
      acc.clicks += term.clicks;
      acc.impressions += term.impressions;
      acc.costMicros += term.costMicros;
      acc.conversions += term.conversions;
    }
  }

  // Now compute derived metrics from aggregated absolute values
  return Array.from(ngramMap.values()).map(acc => ({
    ...acc,
    ctr: acc.clicks / Math.max(acc.impressions, 1),
    cpa: acc.conversions > 0 ? Number(acc.costMicros) / 1_000_000 / acc.conversions : 0,
    conversionRate: acc.clicks > 0 ? acc.conversions / acc.clicks : 0,
  })).filter(ng => ng.impressions >= 10);  // minimum volume filter
}
8.2 N-Gram Signals for Recommendations
N-grams are most valuable when you classify them into buckets and make them actionable. The engine automatically classifies:

N-Gram Signal	Criteria + Action
🔴 Waste (Negative Candidate)	CPA > 3× account avg AND conversions < 1 AND cost > $20. → 'Add as negative keyword'
🟢 Hero (Expand Candidate)	CVR > 2× account avg AND clicks > 50 AND no exact-match keyword. → 'Create exact match keyword'
🟡 Volume Opportunity	Impressions > 1000, CTR < 1%, QS data suggests low relevance. → 'Create dedicated ad group'
⚪ Informational	Sufficient volume, metrics near account average. Monitor only.
8.3 N-Gram Lab UI
    • Filters: Campaign multi-select, date range, min impressions, N size (1/2/3), Show only: [All | Waste | Hero | Opportunity]
    • Visualization: D3.js bubble chart — X axis = CTR, Y axis = CVR, bubble size = cost, color = signal type. Hovering a bubble shows the n-gram phrase + stats card. This is the wow visual.
    • Table below chart: All n-grams, sortable by any column. Checkbox select rows for bulk actions.
    • Bulk actions: 'Add selected as negative keywords' (modal: choose campaign level or ad group level, match type) → fires API mutation immediately
    • 'Create keyword from n-gram': Opens side panel with keyword text pre-filled, match type picker, bid suggestion (account avg CPC for that CVR tier)

9. Budget Pacing & Alerts
9.1 Pacing Algorithm
// engine/src/analytics/budget-pacing.ts

function calculatePacing(campaign: Campaign, spendHistory: CampaignMetric[]): BudgetPacing {
  const now = new Date();
  const daysInMonth = getDaysInMonth(now);
  const dayOfMonth = now.getDate();
  const daysRemaining = daysInMonth - dayOfMonth;

  // Monthly target = daily budget × days in month
  const monthlyTarget = Number(campaign.dailyBudgetMicros) / 1_000_000 * daysInMonth;

  // Actual spend this month
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const spentSoFar = spendHistory
    .filter(m => m.date >= startOfMonth)
    .reduce((sum, m) => sum + Number(m.costMicros) / 1_000_000, 0);

  // Projected spend: linear projection from current run rate
  const dailyRunRate = spentSoFar / dayOfMonth;
  const projectedSpend = spentSoFar + (dailyRunRate * daysRemaining);

  // Pacing percentage: projected vs target
  const pacingPct = projectedSpend / monthlyTarget;

  // Status classification
  let pacingStatus: PacingStatus;
  if (pacingPct > 1.1) pacingStatus = 'CRITICAL_OVER';   // >110%
  else if (pacingPct > 1.05) pacingStatus = 'AHEAD';     // 105-110%
  else if (pacingPct < 0.85) pacingStatus = 'BEHIND';    // <85%
  else if (pacingPct < 0.95) pacingStatus = 'SLOW';      // 85-95%
  else pacingStatus = 'ON_TRACK';                         // 95-105%

  return { campaignId: campaign.id, monthlyTarget, spentSoFar,
           projectedSpend, pacingStatus, pacingPct, updatedAt: now };
}
9.2 Alert System
Alerts fire from the engine's every-5-minute cron job. They write to the Alert table and can trigger webhooks (Slack, email) in future:

Alert Type	Trigger Condition
BUDGET_OVERPACE	pacingPct > 1.10 (projected 10%+ over budget)
BUDGET_UNDERPACE	pacingPct < 0.80 AND dayOfMonth > 15 (burning too slow)
ZERO_CONVERSIONS	Campaign had > $50 spend today with 0 conversions
CTR_CRASH	Campaign CTR dropped > 50% vs 7-day avg (impression share issue?)
QUALITY_SCORE_DROP	Keyword QS dropped by >= 2 points
ANOMALY_DETECTED	Z-score > 2.5 on any key metric (clicks, conversions, cost)
9.3 Budget Pacing UI
    • Portfolio view: Table of all campaigns with a mini spark-bar showing days 1→31, colored segments for: spent (blue), projected (light blue), target line
    • Campaign detail modal: Full pacing chart (Chart.js area chart), recommended daily budget adjustment to hit target, one-click 'Apply adjustment' button
    • Alert center: Unified inbox of all alert types. Each alert: icon + color, title, description, timestamp, 'Investigate' link that opens relevant tool, 'Mark resolved'

10. Dashboard & Reporting
10.1 Command Center (Main Dashboard)
The command center is the first thing users see after login. Every metric must be immediately interpretable. Design principles:
    • No raw numbers without context — every KPI shows delta vs prior period
    • Every chart is interactive — click a data point to see the breakdown
    • Insights sidebar — 3 most urgent items from the Action Center

KPI Cards (Top Row)
KPI Card	What it Shows
Total Spend	MTD spend with pacing status color (green/amber/red) + sparkline
Conversions	MTD count + % delta vs same period last month + trend arrow
CPA	Account-level CPA + benchmark comparison indicator
ROAS	Return on ad spend + 30-day trend chart inline
Impression Share	Lost IS breakdown: budget vs rank
Active Alerts	Count of unresolved alerts, click opens Alert Center

Main Chart
    • Dual-axis Chart.js line chart: Primary metric (Conversions/Cost/Clicks) on left Y-axis, secondary metric (CPA/CTR/CVR) on right Y-axis
    • Date range selector: Last 7 / 14 / 30 / 90 days, custom. Animates chart on change (Chart.js built-in animation).
    • Segmentation: By Campaign, By Device (Mobile/Desktop/Tablet), By Day-of-week heatmap
10.2 Campaign Performance Table
The data-dense table that PPC managers live in. Must be excellent:
    • Columns: Campaign name, Status badge, Budget, Spend (with pacing mini-bar), Impressions, Clicks, CTR, Avg CPC, Conversions, Conv Rate, CPA, ROAS
    • Column sorting, sticky first column, compact row height (36px)
    • Inline sparklines in CTR and CPA columns (7-day trend)
    • Row actions on hover: Pause/Enable campaign, Edit budget, View in Investigator
    • Column visibility toggle (user preference stored in DB)
10.3 Framer Motion — The Specific Interactions
These are the exact microinteractions to implement. Not generic — specific:

Interaction	Implementation
KPI card load	AnimatePresence staggerChildren: each card slides up 16px and fades in, 50ms delay between cards
Metric delta badge	Number animates from 0 to value on mount (useSpring from Framer Motion)
Alert badge count	Scale pulse animation when new alert arrives (useAnimation + keyframes)
Rule 'Apply' confirmation	Checkmark draws itself (SVG pathLength animation) then fades out
Table row hover	Background color transition 150ms + action buttons slide in from right
Sidebar navigation	Active indicator is a pill that glides between nav items (layoutId='nav-pill')
Chart tooltip	Custom floating tooltip with spring physics on mouse movement
Modal open/close	Scale from 0.95 + fade, backdrop blur animates in
N-gram bubble hover	Bubble scales to 1.2 + tooltip appears with spring, others dim to 0.4 opacity

11. Week-by-Week Build Plan
Week 1 — Foundation & Real Data Pipeline
Days 1–2: Infrastructure
    • Create monorepo: mkdir adpilot && npm init -w web -w engine
    • web/: npx create-next-app@latest --typescript --tailwind --app
    • engine/: npm init -y + Express + TypeScript + Prisma + google-ads-api
    • PostgreSQL on Railway. Connect both services via DATABASE_URL
    • Apply full Prisma schema (Section 3). npx prisma migrate dev --name init
    • Deploy engine skeleton to Railway (just a health-check route)

Days 3–4: Google Ads OAuth + Account Connect
    • NextAuth.js in web/: Configure Google provider with ads scope
    • 'Connect Google Ads Account' flow: OAuth consent → token stored encrypted in DB
    • engine/: POST /api/accounts/connect endpoint that validates the refresh token with a test GAQL query
    • web/: Account selector UI (if user has multiple MCC children)

Days 5–7: Sync Worker + Data Seeding
    • Implement full sync worker (Section 4). Test on real test account structure.
    • Write seed-metrics.ts script: Generate 90 days of realistic CampaignMetric, KeywordMetric, SearchTermSnapshot rows for your test account campaigns
    • Realistic distributions: CTR follows log-normal distribution, CPA has weekly seasonality (weekends convert worse), spend has daily budget caps
    • Run seed script. Verify data looks real in a DB viewer.
Week 2 — Rule Engine + Intelligence
Days 8–10: Rule Engine Core
    • Build Rule data model + CRUD API routes (web/api/rules)
    • Implement rule evaluator in engine/ (Section 5.2)
    • Implement all action executors (Section 5.3) — test each mutation on test account
    • Dry-run mode: evaluator returns preview result without executing mutations
    • RuleExecution logging + history endpoint

Days 11–12: Rule Builder UI
    • Condition row component: MetricFieldSelect + OperatorSelect + ValueInput + PeriodSelect
    • ConditionGroup component (AND/OR) with nested conditions
    • Action card components for each action type
    • Preview panel: slide-in drawer showing affected entities table
    • Framer Motion: stagger animate-in for condition rows

Days 13–14: Anomaly Detection + Gemini Integration
    • Anomaly detector (Z-score, Section 6.1)
    • Gemini ai-explainer (Section 6.2) — test with real anomalies from seeded data
    • Insight model population: Cron job that runs anomaly detection daily, stores Insight records
    • Recommendation queue API: GET /api/insights?limit=10&priority=desc
Week 3 — PPC Investigator + N-Gram Lab
Days 15–17: PPC Investigator
    • Metric decomposition algorithm (Section 7.1) as an API endpoint: POST /api/investigator {campaignId, periodA, periodB, metric}
    • Top movers SQL query + API endpoint
    • D3.js waterfall chart component (the hardest visual — budget 1 full day for this)
    • Gemini summary panel: calls ai-explainer with decomposition results

Days 18–19: N-Gram Lab
    • N-gram extraction algorithm (Section 8.1) as an API endpoint: POST /api/ngrams {campaignIds, dateRange, n, minImpressions}
    • N-gram signal classifier (Section 8.2)
    • D3.js bubble chart component (X=CTR, Y=CVR, size=cost, color=signal)
    • Bulk action modal: 'Add as negative keywords' with real API mutation

Days 20–21: Budget Pacing
    • Pacing calculator (Section 9.1) running in every-5-minute cron
    • Alert system: Detect conditions, write Alert records, dedup (don't re-alert same condition within 24h)
    • Pacing dashboard table + mini spark-bars
Week 4 — Dashboard Polish + Demo Prep
Days 22–24: Command Center
    • KPI cards with Framer Motion stagger animation
    • Dual-axis Chart.js main chart with date range selector
    • Campaign performance table with inline sparklines
    • Alert Center inbox UI

Days 25–26: UX Polish
    • Implement ALL Framer Motion interactions from Section 10.3
    • Responsive layout check (founders may demo on laptop)
    • Loading skeletons for every data-fetching component (shadcn Skeleton)
    • Error boundaries + graceful empty states

Days 27–28: Demo Prep
    • Final data seed: Make sure test account has 3+ campaigns with interesting, varied performance stories
    • Create 3 pre-built rules that demonstrate different use cases
    • Record a 3-minute Loom walkthrough: Rule Engine → Investigator → N-Gram Lab → Dashboard
    • Write a README.md that explains the architecture clearly — founders will read this
    • Performance audit: Every page load < 1.5s, every API call < 500ms (use Redis caching if needed)

12. What Makes This Hiring-Worthy
When you present this to Optmyzr founders, they will evaluate you on these dimensions:

Dimension	What You Need to Show
Do you understand PPC deeply?	The metric decomposition formula, N-gram aggregation rule (sum then divide), and pacing algorithm show you know what PPC managers actually need.
Can you architect at scale?	Two-service architecture, async cron jobs, encrypted token storage, upsert patterns in sync worker — these are production-grade decisions.
Can you ship product?	A working demo with real Google Ads API calls (even on test accounts) beats a pixel-perfect Figma mock every time.
Is your UX judgment good?	The specific Framer Motion interactions, the dry-run preview, the inline sparklines, the signal-classified N-grams — these show product thinking, not just engineering.
Can you integrate AI thoughtfully?	Using algorithmic anomaly detection first, then Gemini only for explanation, shows you understand when to use AI and when not to.

The single most impressive thing you can do: During the demo, create a new rule in the Rule Engine, hit Preview, show it would affect 4 keywords, then hit Apply and show the API call executing in real-time against your test Google Ads account. That is product execution. That is what gets you hired.

Stack summary:
    • Frontend: Next.js 14 (App Router), shadcn/ui, Tailwind, Framer Motion, Chart.js, D3.js, SWR, Zustand
    • Backend: Node.js/Express (Railway), google-ads-api (Opteo), node-cron, Gemini 1.5
    • Database: PostgreSQL (Railway), Prisma ORM
    • Deploy: web/ → Vercel, engine/ → Railway
    • Auth: NextAuth.js v5 with Google OAuth + Google Ads scope

Good luck. Build something you'd want to use. That's always the right compass.
