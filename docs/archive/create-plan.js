const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  HeadingLevel, AlignmentType, BorderStyle, WidthType, ShadingType,
  LevelFormat, PageBreak, TabStopType, TabStopPosition, UnderlineType
} = require('docx');
const fs = require('fs');

const BRAND = "1A56DB"; // blue
const DARK = "111827";
const MID = "374151";
const LIGHT = "6B7280";
const ACCENT = "059669"; // green
const WARN = "D97706"; // amber
const BG_HEADER = "EFF6FF";
const BG_ALT = "F9FAFB";

const border = { style: BorderStyle.SINGLE, size: 1, color: "D1D5DB" };
const borders = { top: border, bottom: border, left: border, right: border };

function h1(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    spacing: { before: 400, after: 160 },
    children: [new TextRun({ text, font: "Arial", size: 32, bold: true, color: DARK })]
  });
}

function h2(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 300, after: 120 },
    children: [new TextRun({ text, font: "Arial", size: 26, bold: true, color: BRAND })]
  });
}

function h3(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_3,
    spacing: { before: 220, after: 80 },
    children: [new TextRun({ text, font: "Arial", size: 22, bold: true, color: MID })]
  });
}

function h4(text) {
  return new Paragraph({
    spacing: { before: 160, after: 60 },
    children: [new TextRun({ text, font: "Arial", size: 20, bold: true, color: DARK })]
  });
}

function body(text, opts = {}) {
  return new Paragraph({
    spacing: { before: 60, after: 80 },
    children: [new TextRun({ text, font: "Arial", size: 20, color: opts.color || MID, bold: opts.bold || false, italics: opts.italic || false })]
  });
}

function bullet(text, level = 0) {
  return new Paragraph({
    numbering: { reference: "bullets", level },
    spacing: { before: 40, after: 40 },
    children: [new TextRun({ text, font: "Arial", size: 20, color: MID })]
  });
}

function bullet2(text, level = 0) {
  // For code-style inline content
  return new Paragraph({
    numbering: { reference: "bullets", level },
    spacing: { before: 40, after: 40 },
    children: [new TextRun({ text, font: "Courier New", size: 18, color: "B91C1C" })]
  });
}

function mixedBullet(parts) {
  // parts: [{text, bold?, code?, color?}]
  return new Paragraph({
    numbering: { reference: "bullets", level: 0 },
    spacing: { before: 40, after: 40 },
    children: parts.map(p => new TextRun({
      text: p.text,
      font: p.code ? "Courier New" : "Arial",
      size: p.code ? 18 : 20,
      bold: p.bold || false,
      color: p.code ? "B91C1C" : (p.color || MID)
    }))
  });
}

function code(text) {
  return new Paragraph({
    spacing: { before: 80, after: 80 },
    shading: { fill: "F3F4F6", type: ShadingType.CLEAR },
    indent: { left: 360 },
    children: [new TextRun({ text, font: "Courier New", size: 17, color: "1F2937" })]
  });
}

function spacer(size = 160) {
  return new Paragraph({ spacing: { before: size, after: 0 }, children: [new TextRun("")] });
}

function divider() {
  return new Paragraph({
    spacing: { before: 200, after: 200 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: "E5E7EB", space: 1 } },
    children: [new TextRun("")]
  });
}

function callout(text, color = BRAND) {
  return new Paragraph({
    spacing: { before: 120, after: 120 },
    indent: { left: 360 },
    border: { left: { style: BorderStyle.SINGLE, size: 16, color, space: 4 } },
    children: [new TextRun({ text, font: "Arial", size: 19, color: MID, italics: true })]
  });
}

function labeledPara(label, text) {
  return new Paragraph({
    spacing: { before: 80, after: 80 },
    children: [
      new TextRun({ text: label + ": ", font: "Arial", size: 20, bold: true, color: DARK }),
      new TextRun({ text, font: "Arial", size: 20, color: MID })
    ]
  });
}

// Two-col table
function twoCol(rows, col1Width = 3000, col2Width = 6360) {
  return new Table({
    width: { size: 9360, type: WidthType.DXA },
    columnWidths: [col1Width, col2Width],
    rows: rows.map(([a, b, isHeader]) => new TableRow({
      children: [
        new TableCell({
          borders,
          width: { size: col1Width, type: WidthType.DXA },
          shading: isHeader ? { fill: BG_HEADER, type: ShadingType.CLEAR } : { fill: "FFFFFF", type: ShadingType.CLEAR },
          margins: { top: 80, bottom: 80, left: 160, right: 160 },
          children: [new Paragraph({ children: [new TextRun({ text: a, font: "Arial", size: 19, bold: isHeader, color: isHeader ? BRAND : DARK })] })]
        }),
        new TableCell({
          borders,
          width: { size: col2Width, type: WidthType.DXA },
          shading: isHeader ? { fill: BG_HEADER, type: ShadingType.CLEAR } : { fill: "FFFFFF", type: ShadingType.CLEAR },
          margins: { top: 80, bottom: 80, left: 160, right: 160 },
          children: [new Paragraph({ children: [new TextRun({ text: b, font: "Arial", size: 19, bold: isHeader, color: MID })] })]
        })
      ]
    }))
  });
}

function threeCol(rows, w1 = 2000, w2 = 4000, w3 = 3360) {
  return new Table({
    width: { size: 9360, type: WidthType.DXA },
    columnWidths: [w1, w2, w3],
    rows: rows.map(([a, b, c, isHeader]) => new TableRow({
      children: [a, b, c].map((cell, i) => new TableCell({
        borders,
        width: { size: [w1, w2, w3][i], type: WidthType.DXA },
        shading: isHeader ? { fill: BG_HEADER, type: ShadingType.CLEAR } : (i % 2 === 0 ? { fill: "FFFFFF", type: ShadingType.CLEAR } : { fill: "FFFFFF", type: ShadingType.CLEAR }),
        margins: { top: 80, bottom: 80, left: 160, right: 160 },
        children: [new Paragraph({ children: [new TextRun({ text: cell, font: "Arial", size: 18, bold: isHeader, color: isHeader ? BRAND : MID })] })]
      }))
    }))
  });
}

function fourCol(rows, w1, w2, w3, w4) {
  return new Table({
    width: { size: 9360, type: WidthType.DXA },
    columnWidths: [w1, w2, w3, w4],
    rows: rows.map(([a, b, c, d, isHeader]) => new TableRow({
      children: [a, b, c, d].map((cell, i) => new TableCell({
        borders,
        width: { size: [w1, w2, w3, w4][i], type: WidthType.DXA },
        shading: isHeader ? { fill: BG_HEADER, type: ShadingType.CLEAR } : { fill: "FFFFFF", type: ShadingType.CLEAR },
        margins: { top: 80, bottom: 80, left: 120, right: 120 },
        children: [new Paragraph({ children: [new TextRun({ text: cell, font: "Arial", size: 17, bold: isHeader, color: isHeader ? BRAND : MID })] })]
      }))
    }))
  });
}

const doc = new Document({
  numbering: {
    config: [
      {
        reference: "bullets",
        levels: [{
          level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT,
          style: { paragraph: { indent: { left: 540, hanging: 280 } } }
        }, {
          level: 1, format: LevelFormat.BULLET, text: "–", alignment: AlignmentType.LEFT,
          style: { paragraph: { indent: { left: 900, hanging: 280 } } }
        }]
      }
    ]
  },
  styles: {
    default: { document: { run: { font: "Arial", size: 20 } } },
    paragraphStyles: [
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true, run: { size: 32, bold: true, font: "Arial" }, paragraph: { spacing: { before: 400, after: 160 }, outlineLevel: 0 } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true, run: { size: 26, bold: true, font: "Arial" }, paragraph: { spacing: { before: 300, after: 120 }, outlineLevel: 1 } },
      { id: "Heading3", name: "Heading 3", basedOn: "Normal", next: "Normal", quickFormat: true, run: { size: 22, bold: true, font: "Arial" }, paragraph: { spacing: { before: 220, after: 80 }, outlineLevel: 2 } },
    ]
  },
  sections: [{
    properties: {
      page: {
        size: { width: 12240, height: 15840 },
        margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 }
      }
    },
    children: [

      // ═══════════════════════════════════════
      // COVER
      // ═══════════════════════════════════════
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 1200, after: 80 },
        children: [new TextRun({ text: "AdPilot", font: "Arial", size: 72, bold: true, color: BRAND })]
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 240 },
        children: [new TextRun({ text: "End-to-End Implementation Plan", font: "Arial", size: 32, color: MID })]
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 80 },
        children: [new TextRun({ text: "A Professional Google Ads Intelligence Platform", font: "Arial", size: 24, italics: true, color: LIGHT })]
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 80 },
        children: [new TextRun({ text: "Built to Compete with Optmyzr — and Beat It", font: "Arial", size: 22, color: ACCENT, bold: true })]
      }),
      spacer(200),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 80 },
        border: { top: { style: BorderStyle.SINGLE, size: 4, color: "E5E7EB", space: 6 }, bottom: { style: BorderStyle.SINGLE, size: 4, color: "E5E7EB", space: 6 } },
        children: [new TextRun({ text: "Stack: Next.js 14 · Node.js/Express · PostgreSQL/Prisma · Gemini AI · Chart.js · D3.js · Framer Motion", font: "Arial", size: 18, color: LIGHT })]
      }),
      spacer(200),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 80, after: 80 },
        children: [new TextRun({ text: "Timeline: 3–4 Weeks", font: "Arial", size: 22, bold: true, color: DARK })]
      }),
      new Paragraph({ children: [new PageBreak()] }),

      // ═══════════════════════════════════════
      // SECTION 0 — PHILOSOPHY
      // ═══════════════════════════════════════
      h1("0. What This Is and What It Is Not"),
      callout("The goal is not to clone Optmyzr feature-for-feature. The goal is to build the 5 things that matter most to PPC professionals, and build them 10x better than Optmyzr does — with a UI that feels like a modern product, not a 2015 SaaS dashboard.", BRAND),
      spacer(80),
      body("Optmyzr's strength is breadth — 50+ tools stitched together. Its weakness is depth and UX coherence. AdPilot inverts this: fewer features, far more depth, a UI that earns trust on first glance."),
      spacer(80),
      body("The five pillars of AdPilot are:", { bold: true }),
      bullet("The Sync Engine — real-time Google Ads data in your database, always fresh"),
      bullet("The Rule Engine — no-code automation that actually understands PPC logic"),
      bullet("The Intelligence Engine — Gemini-powered insights that tell you WHAT changed and WHY"),
      bullet("The Search Term Lab — N-gram analysis as a first-class product, not a CSV export"),
      bullet("The Command Center — a dashboard that makes every number actionable"),
      divider(),

      // ═══════════════════════════════════════
      // SECTION 1 — ARCHITECTURE
      // ═══════════════════════════════════════
      h1("1. Architecture Overview"),

      h2("1.1 Repository & Service Split"),
      body("Two services. One repository (monorepo with npm workspaces)."),
      spacer(60),
      twoCol([
        ["Service", "Description", true],
        ["web/ (Next.js 14)", "App Router, all UI, Next.js API routes for lightweight endpoints (auth, user prefs, webhook receives). Deployed to Vercel."],
        ["engine/ (Node.js + Express)", "The brain. Handles all Google Ads API calls, cron sync jobs, rule evaluation, analytics pipeline, AI calls. Deployed to Railway. Communicates with web/ via internal REST API (shared secret) and writes to shared PostgreSQL."],
      ]),
      spacer(120),
      callout("Why separate engine? Next.js on Vercel has a 10-second function timeout and no persistent processes. The Rule Engine needs long-running cron jobs, queue workers, and streaming API calls. Railway runs these natively with no timeout.", WARN),

      h2("1.2 Data Flow Diagram"),
      body("The canonical flow — every feature follows this loop:"),
      spacer(60),
      bullet("Google Ads API → Sync Worker (engine) → PostgreSQL → Next.js API route → React UI"),
      bullet("UI action (e.g., apply rule) → Next.js API → engine REST endpoint → Google Ads API mutate → confirmation stored in PostgreSQL → UI updates via SWR revalidation"),
      bullet("Cron job (engine, node-cron) → fetch fresh data → analytics pipeline → Gemini AI → insight records stored in DB → UI surfaces them"),

      h2("1.3 Tech Stack — Every Library, Every Decision"),
      spacer(60),
      fourCol([
        ["Layer", "Library / Tool", "Version", "Why", true],
        ["Google Ads", "google-ads-api (Opteo)", "^23.0", "Best Node.js client, typed GAQL, supports mutations"],
        ["AI", "@google/generative-ai", "^0.21", "Gemini 1.5 Flash for low-latency, Pro for deep analysis"],
        ["ORM", "Prisma", "^5.x", "Type-safe, migrations, great with PostgreSQL"],
        ["Job Queue", "node-cron", "^3.x", "Simple cron within Railway — no Redis needed at MVP scale"],
        ["Auth", "NextAuth.js v5", "^5.x", "Google OAuth built-in, session management"],
        ["Charts", "Chart.js + react-chartjs-2", "^4.x", "Most performant for real-time data-dense charts"],
        ["Viz", "D3.js", "^7.x", "N-gram bubble chart, Cause Chart waterfall"],
        ["Motion", "Framer Motion", "^11.x", "Microinteractions, page transitions"],
        ["UI", "shadcn/ui + Tailwind", "latest", "Consistent, professional, headless"],
        ["State", "Zustand", "^4.x", "Lightweight global state (selected account, date range)"],
        ["Data fetching", "SWR", "^2.x", "Real-time UI with stale-while-revalidate"],
        ["Validation", "Zod", "^3.x", "Schema validation on API routes and rule engine"],
        ["Background jobs", "Railway cron (engine)", "—", "Runs engine/src/workers/*.ts on schedule"],
      ], 1600, 2500, 1300, 3960),

      divider(),

      // ═══════════════════════════════════════
      // SECTION 2 — GOOGLE ADS SETUP
      // ═══════════════════════════════════════
      h1("2. Google Ads API Setup (Do This Day 1)"),
      callout("This takes 1–3 days to approve. Start immediately. You can build the full UI with seeded data while waiting for API access.", WARN),

      h2("2.1 Step-by-Step Developer Token Process"),
      h3("Step 1: Create a Production Manager Account (MCC)"),
      bullet("Go to ads.google.com → click 'Start now' → choose 'Manage multiple accounts'"),
      bullet("Use a fresh Google account not linked to any existing Google Ads account"),
      bullet("Complete business info with a live website URL (GitHub Pages works fine)"),
      bullet("This is your production MCC. You will use its developer token for ALL API calls, including against test accounts"),
      spacer(80),
      h3("Step 2: Apply for Developer Token"),
      bullet("Inside your MCC: Tools & Settings → Setup → API Center"),
      bullet("Fill out the API Access form. Describe the app honestly: 'PPC management platform for Google Ads accounts'"),
      bullet("You will receive either: Explorer Access (immediate, ~2880 ops/day on production) OR Test Account Access (immediate, test accounts only)"),
      bullet("Either works for your demo. Test Account Access + seeded DB data is sufficient to impress"),
      spacer(80),
      h3("Step 3: Create Test MCC and Test Client Accounts"),
      bullet("Go to ads.google.com/intl/en_us/home/tools/manager-accounts/ and create a TEST Manager account (separate link, creates account with red 'TEST' label)"),
      bullet("Under your test MCC, create 2–3 test client accounts"),
      bullet("Create campaigns, ad groups, keywords inside these test accounts via the API or UI"),
      bullet("IMPORTANT: Test accounts have zero serving metrics (impressions, clicks, cost are 0). This is where your seeding strategy comes in"),
      spacer(80),
      h3("Step 4: OAuth 2.0 Setup"),
      bullet("Google Cloud Console → New Project → Enable 'Google Ads API'"),
      bullet("OAuth consent screen → External → Add scopes: https://www.googleapis.com/auth/adwords"),
      bullet("Create OAuth credentials → Web application → Add redirect URI: http://localhost:3000/api/auth/callback/google (dev) + your Vercel URL (prod)"),
      bullet("Save client_id, client_secret. These go in .env"),
      spacer(80),
      h3("Step 5: Environment Variables"),
      code("GOOGLE_ADS_DEVELOPER_TOKEN=your_22_char_token"),
      code("GOOGLE_ADS_CLIENT_ID=your_oauth_client_id"),
      code("GOOGLE_ADS_CLIENT_SECRET=your_oauth_client_secret"),
      code("GOOGLE_ADS_LOGIN_CUSTOMER_ID=your_production_mcc_id"),
      code("GEMINI_API_KEY=your_gemini_key"),
      code("DATABASE_URL=postgresql://..."),
      code("ENGINE_SECRET=random_shared_secret_for_web_to_engine_calls"),

      h2("2.2 The Data Strategy: Real Structure + Seeded Metrics"),
      body("Since test accounts have zero serving data, you need a strategy to show realistic-looking PPC data in your demo without spending money on real ads:"),
      spacer(80),
      twoCol([
        ["What's REAL (from API)", "What's SEEDED (in your DB)", true],
        ["Campaign names, IDs, structure", "90 days of daily metric snapshots per campaign"],
        ["Ad group hierarchy", "Search term data with realistic CTR/CPC/CPA spread"],
        ["Keyword list + match types", "Keyword performance history"],
        ["Budget settings", "Anomaly events (days where metrics spike or drop)"],
        ["Account settings", "Conversion actions + conversion history"],
      ]),
      spacer(120),
      callout("Build a seed script (engine/src/scripts/seed-metrics.ts) that generates realistic metric data for each campaign in your test account. Use real PPC benchmark distributions — e-commerce campaigns avg 2–5% CTR, B2B avg 0.5–2%. This makes your demo completely indistinguishable from a real account to a founder reviewing it."),

      divider(),

      // ═══════════════════════════════════════
      // SECTION 3 — DATABASE SCHEMA
      // ═══════════════════════════════════════
      h1("3. Database Schema (Prisma)"),
      body("This is the canonical schema. Every feature draws from this foundation. Build all of this in Week 1."),
      spacer(80),

      h2("3.1 Account & Auth Models"),
      code("model User {"),
      code("  id            String   @id @default(cuid())"),
      code("  email         String   @unique"),
      code("  name          String?"),
      code("  image         String?"),
      code("  accounts      GoogleAdsAccount[]"),
      code("  createdAt     DateTime @default(now())"),
      code("}"),
      spacer(80),
      code("model GoogleAdsAccount {"),
      code("  id               String   @id @default(cuid())"),
      code("  googleCustomerId String   @unique  // 10-digit ID, no hyphens"),
      code("  name             String"),
      code("  currency         String   @default(\"USD\")"),
      code("  timezone         String"),
      code("  refreshToken     String   // encrypted with AES-256"),
      code("  lastSyncedAt     DateTime?"),
      code("  userId           String"),
      code("  user             User     @relation(fields: [userId], references: [id])"),
      code("  campaigns        Campaign[]"),
      code("  rules            Rule[]"),
      code("  alerts           Alert[]"),
      code("}"),

      h2("3.2 Campaign Hierarchy Models"),
      code("model Campaign {"),
      code("  id               String          @id @default(cuid())"),
      code("  googleId         String"),
      code("  name             String"),
      code("  status           CampaignStatus  // ENABLED | PAUSED | REMOVED"),
      code("  channelType      String          // SEARCH | SHOPPING | PMAX"),
      code("  biddingStrategy  String          // TARGET_CPA | TARGET_ROAS | MANUAL_CPC"),
      code("  dailyBudgetMicros BigInt"),
      code("  accountId        String"),
      code("  account          GoogleAdsAccount @relation(...)"),
      code("  adGroups         AdGroup[]"),
      code("  dailyMetrics     CampaignMetric[]"),
      code("  budgetPacing     BudgetPacing[]"),
      code("}"),
      spacer(80),
      code("model AdGroup {"),
      code("  id         String @id @default(cuid())"),
      code("  googleId   String"),
      code("  name       String"),
      code("  status     String"),
      code("  cpcBidMicros BigInt?"),
      code("  campaignId String"),
      code("  campaign   Campaign  @relation(...)"),
      code("  keywords   Keyword[]"),
      code("}"),
      spacer(80),
      code("model Keyword {"),
      code("  id           String @id @default(cuid())"),
      code("  googleId     String"),
      code("  text         String"),
      code("  matchType    String   // BROAD | PHRASE | EXACT"),
      code("  status       String"),
      code("  cpcBidMicros BigInt?"),
      code("  qualityScore Int?"),
      code("  adGroupId    String"),
      code("  adGroup      AdGroup @relation(...)"),
      code("  dailyMetrics KeywordMetric[]"),
      code("}"),

      h2("3.3 Metrics Tables (Time-Series Snapshots)"),
      code("model CampaignMetric {"),
      code("  id              String   @id @default(cuid())"),
      code("  date            DateTime"),
      code("  campaignId      String"),
      code("  campaign        Campaign @relation(...)"),
      code("  clicks          Int"),
      code("  impressions     Int"),
      code("  costMicros      BigInt"),
      code("  conversions     Float"),
      code("  conversionValue Float"),
      code("  ctr             Float    // computed: clicks/impressions"),
      code("  avgCpcMicros    BigInt   // computed: cost/clicks"),
      code("  @@unique([campaignId, date])"),
      code("  @@index([campaignId, date])"),
      code("}"),
      spacer(80),
      code("model SearchTermSnapshot {"),
      code("  id            String   @id @default(cuid())"),
      code("  snapshotDate  DateTime"),
      code("  searchTerm    String"),
      code("  campaignId    String"),
      code("  adGroupId     String"),
      code("  clicks        Int"),
      code("  impressions   Int"),
      code("  costMicros    BigInt"),
      code("  conversions   Float"),
      code("  ctr           Float"),
      code("  @@index([snapshotDate, campaignId])"),
      code("}"),

      h2("3.4 Rule Engine Models"),
      code("model Rule {"),
      code("  id          String     @id @default(cuid())"),
      code("  name        String"),
      code("  description String?"),
      code("  isActive    Boolean    @default(true)"),
      code("  conditions  Json       // ConditionGroup[]"),
      code("  actions     Json       // Action[]"),
      code("  scope       Json       // {campaignIds?: string[], all?: boolean}"),
      code("  frequency   RuleFrequency  // HOURLY | DAILY | WEEKLY"),
      code("  lastRunAt   DateTime?"),
      code("  nextRunAt   DateTime?"),
      code("  accountId   String"),
      code("  executions  RuleExecution[]"),
      code("}"),
      spacer(80),
      code("model RuleExecution {"),
      code("  id               String   @id @default(cuid())"),
      code("  ruleId           String"),
      code("  rule             Rule     @relation(...)"),
      code("  executedAt       DateTime @default(now())"),
      code("  status           String   // COMPLETED | FAILED | SKIPPED"),
      code("  entitiesAffected Int      @default(0)"),
      code("  log              Json     // [{entity, action, before, after}]"),
      code("  error            String?"),
      code("}"),

      h2("3.5 Intelligence & Alert Models"),
      code("model Insight {"),
      code("  id          String   @id @default(cuid())"),
      code("  type        String   // ANOMALY | OPPORTUNITY | WARNING | TREND"),
      code("  severity    String   // HIGH | MEDIUM | LOW"),
      code("  title       String"),
      code("  body        String   // AI-generated explanation"),
      code("  entityType  String   // CAMPAIGN | KEYWORD | ACCOUNT"),
      code("  entityId    String"),
      code("  metadata    Json     // {delta, metric, period, ...}"),
      code("  isRead      Boolean  @default(false)"),
      code("  accountId   String"),
      code("  createdAt   DateTime @default(now())"),
      code("}"),
      spacer(80),
      code("model BudgetPacing {"),
      code("  id              String   @id @default(cuid())"),
      code("  campaignId      String"),
      code("  campaign        Campaign @relation(...)"),
      code("  month           DateTime // first day of month"),
      code("  targetBudget    Float    // monthly budget"),
      code("  spentSoFar      Float"),
      code("  projectedSpend  Float    // linear projection to month end"),
      code("  pacingStatus    String   // AHEAD | BEHIND | ON_TRACK | CRITICAL"),
      code("  updatedAt       DateTime @updatedAt"),
      code("}"),

      divider(),

      // ═══════════════════════════════════════
      // SECTION 4 — SYNC ENGINE
      // ═══════════════════════════════════════
      h1("4. The Sync Engine (engine/src/workers/sync.ts)"),
      body("The sync engine is what makes AdPilot feel alive. Every insight, every rule evaluation, every dashboard number depends on fresh data. This is the foundation everything else builds on."),

      h2("4.1 How the Sync Worker Works"),
      body("The sync worker runs on Railway as a persistent Node.js process. It uses node-cron to schedule jobs:"),
      spacer(80),
      twoCol([
        ["Cron Expression", "Job Description", true],
        ["*/30 * * * *  (every 30 min)", "Sync campaign-level metrics for last 3 days"],
        ["0 */2 * * *   (every 2 hours)", "Sync keyword metrics + search terms"],
        ["0 6 * * *     (daily at 6am)", "Full sync: structure + 30-day history refresh"],
        ["*/5 * * * *   (every 5 min)", "Budget pacing recalculation + alert check"],
      ]),

      h2("4.2 GAQL Queries You Will Use"),
      body("These are the actual Google Ads Query Language queries your sync worker runs:"),
      spacer(80),
      h3("Campaign Performance (daily)"),
      code("SELECT"),
      code("  campaign.id, campaign.name, campaign.status,"),
      code("  campaign.advertising_channel_type,"),
      code("  campaign.bidding_strategy_type,"),
      code("  campaign_budget.amount_micros,"),
      code("  metrics.clicks, metrics.impressions, metrics.cost_micros,"),
      code("  metrics.conversions, metrics.conversions_value,"),
      code("  metrics.ctr, metrics.average_cpc,"),
      code("  segments.date"),
      code("FROM campaign"),
      code("WHERE segments.date BETWEEN '2024-01-01' AND '2024-03-13'"),
      code("  AND campaign.status != 'REMOVED'"),
      code("ORDER BY segments.date DESC"),
      spacer(100),
      h3("Search Term Performance (30 days)"),
      code("SELECT"),
      code("  search_term_view.search_term,"),
      code("  search_term_view.status,"),
      code("  campaign.id, campaign.name,"),
      code("  ad_group.id, ad_group.name,"),
      code("  metrics.clicks, metrics.impressions,"),
      code("  metrics.cost_micros, metrics.conversions, metrics.ctr,"),
      code("  segments.date"),
      code("FROM search_term_view"),
      code("WHERE segments.date DURING LAST_30_DAYS"),
      code("  AND metrics.impressions > 0"),
      spacer(100),
      h3("Keyword Performance + Quality Score"),
      code("SELECT"),
      code("  ad_group_criterion.keyword.text,"),
      code("  ad_group_criterion.keyword.match_type,"),
      code("  ad_group_criterion.status,"),
      code("  ad_group_criterion.quality_info.quality_score,"),
      code("  ad_group_criterion.cpc_bid_micros,"),
      code("  ad_group.id, campaign.id,"),
      code("  metrics.clicks, metrics.impressions,"),
      code("  metrics.cost_micros, metrics.conversions, metrics.ctr"),
      code("FROM keyword_view"),
      code("WHERE segments.date DURING LAST_30_DAYS"),

      h2("4.3 Sync Worker Code Structure"),
      code("// engine/src/workers/sync.ts"),
      code("import { GoogleAdsApi } from 'google-ads-api';"),
      code("import { prisma } from '../db';"),
      code("import cron from 'node-cron';"),
      spacer(60),
      code("export async function syncCampaignMetrics(accountId: string) {"),
      code("  const account = await prisma.googleAdsAccount.findUnique(...)"),
      code("  const client = new GoogleAdsApi({ client_id, client_secret, developer_token });"),
      code("  const customer = client.Customer({"),
      code("    customer_id: account.googleCustomerId,"),
      code("    refresh_token: decrypt(account.refreshToken),"),
      code("    login_customer_id: process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID"),
      code("  });"),
      spacer(40),
      code("  const rows = await customer.query(`...GAQL query...`);"),
      spacer(40),
      code("  // Upsert into CampaignMetric table — never INSERT duplicates"),
      code("  await prisma.$transaction("),
      code("    rows.map(row => prisma.campaignMetric.upsert({"),
      code("      where: { campaignId_date: { campaignId: row.campaign.id, date } },"),
      code("      create: { ...metricsFromRow(row) },"),
      code("      update: { ...metricsFromRow(row) }"),
      code("    }))"),
      code("  );"),
      code("}"),

      divider(),

      // ═══════════════════════════════════════
      // SECTION 5 — RULE ENGINE
      // ═══════════════════════════════════════
      h1("5. The Rule Engine — The Core Product"),
      callout("This is the hardest and most impressive part of the build. A working Rule Engine with a visual builder, real mutation execution, and dry-run mode will get you hired on the spot.", BRAND),

      h2("5.1 Data Model: Conditions and Actions (JSON Schema)"),
      body("Rules are stored as JSON in PostgreSQL. The schema must be flexible enough to express any PPC logic while being structured enough for a no-code UI to build and serialize."),
      spacer(80),
      h3("Condition Group Schema"),
      code("interface ConditionGroup {"),
      code("  operator: 'AND' | 'OR';"),
      code("  conditions: Condition[];"),
      code("}"),
      spacer(60),
      code("interface Condition {"),
      code("  field: MetricField;       // e.g. 'metrics.cpa', 'campaign.status'"),
      code("  operator: CompareOp;      // 'gt' | 'lt' | 'gte' | 'lte' | 'eq' | 'neq'"),
      code("  value: number | string;"),
      code("  period?: '7d' | '14d' | '30d'; // time window for metric evaluation"),
      code("}"),
      spacer(60),
      code("type MetricField ="),
      code("  | 'metrics.cpa'"),
      code("  | 'metrics.ctr'"),
      code("  | 'metrics.avg_cpc'"),
      code("  | 'metrics.roas'"),
      code("  | 'metrics.impressions'"),
      code("  | 'metrics.conversions'"),
      code("  | 'metrics.cost'"),
      code("  | 'campaign.daily_budget'"),
      code("  | 'keyword.quality_score'"),
      code("  | 'pacing.percent_spent'; // budget pacing %"),
      spacer(80),
      h3("Action Schema"),
      code("interface Action {"),
      code("  type: ActionType;"),
      code("  params: Record<string, any>;"),
      code("}"),
      spacer(60),
      code("type ActionType ="),
      code("  | 'PAUSE_KEYWORD'         // params: {}"),
      code("  | 'ENABLE_KEYWORD'        // params: {}"),
      code("  | 'PAUSE_CAMPAIGN'        // params: {}"),
      code("  | 'CHANGE_KEYWORD_BID'    // params: {type: 'SET'|'INCREASE'|'DECREASE', value, unit: 'ABS'|'PCT'}"),
      code("  | 'CHANGE_CAMPAIGN_BUDGET'// params: {type: 'SET'|'INCREASE'|'DECREASE', value, unit: 'ABS'|'PCT'}"),
      code("  | 'ADD_NEGATIVE_KEYWORD'  // params: {matchType: 'PHRASE'|'EXACT', campaignLevel: boolean}"),
      code("  | 'SEND_ALERT'            // params: {message: string}"),

      h2("5.2 Rule Evaluator (The Algorithm)"),
      body("The evaluator is the most complex piece. Here is the exact logic it implements:"),
      spacer(80),
      code("// engine/src/rule-engine/evaluator.ts"),
      spacer(40),
      code("async function evaluateRule(rule: Rule, account: GoogleAdsAccount) {"),
      code("  // 1. Determine scope — which entities does this rule apply to?"),
      code("  const scope = getEntitiesInScope(rule.scope, account);"),
      code("  // scope = [{ type: 'KEYWORD', id, campaignId, adGroupId, ... }]"),
      spacer(40),
      code("  const affected: AffectedEntity[] = [];"),
      spacer(40),
      code("  for (const entity of scope) {"),
      code("    // 2. Fetch metric snapshot for entity over required periods"),
      code("    const metrics = await fetchEntityMetrics(entity, rule.conditions);"),
      code("    // metrics = { cpa: 45.20, ctr: 0.023, cost: 234.50, ... }"),
      spacer(40),
      code("    // 3. Evaluate condition group (recursive AND/OR)"),
      code("    const match = evaluateConditionGroup(rule.conditions, metrics);"),
      spacer(40),
      code("    if (match) {"),
      code("      // 4. Execute actions (or dry-run: log only)"),
      code("      const result = await executeActions(rule.actions, entity, account);"),
      code("      affected.push({ entity, result });"),
      code("    }"),
      code("  }"),
      spacer(40),
      code("  // 5. Store execution record"),
      code("  await prisma.ruleExecution.create({"),
      code("    data: { ruleId: rule.id, entitiesAffected: affected.length, log: affected }"),
      code("  });"),
      code("}"),
      spacer(80),
      h3("Condition Evaluator (recursive)"),
      code("function evaluateConditionGroup(group: ConditionGroup, metrics: Metrics): boolean {"),
      code("  const results = group.conditions.map(c => evaluateSingleCondition(c, metrics));"),
      code("  return group.operator === 'AND' ? results.every(Boolean) : results.some(Boolean);"),
      code("}"),
      spacer(60),
      code("function evaluateSingleCondition(c: Condition, metrics: Metrics): boolean {"),
      code("  const value = getMetricValue(metrics, c.field, c.period);"),
      code("  switch (c.operator) {"),
      code("    case 'gt':  return value > c.value;"),
      code("    case 'lt':  return value < c.value;"),
      code("    case 'gte': return value >= c.value;"),
      code("    case 'lte': return value <= c.value;"),
      code("    case 'eq':  return value === c.value;"),
      code("    default: return false;"),
      code("  }"),
      code("}"),

      h2("5.3 Action Execution (Mutations to Google Ads API)"),
      body("This is where AdPilot actually changes things in Google Ads. Each action type maps to a specific Google Ads API mutation:"),
      spacer(80),
      twoCol([
        ["Action", "Google Ads API Mutation", true],
        ["PAUSE_KEYWORD", "customer.adGroupCriteria.mutate([{ updateMask: 'status', resource: { status: PAUSED } }])"],
        ["CHANGE_KEYWORD_BID", "customer.adGroupCriteria.mutate([{ updateMask: 'cpc_bid_micros', resource: { cpc_bid_micros: newBidMicros } }])"],
        ["PAUSE_CAMPAIGN", "customer.campaigns.mutate([{ updateMask: 'status', resource: { status: PAUSED } }])"],
        ["CHANGE_CAMPAIGN_BUDGET", "customer.campaignBudgets.mutate([{ updateMask: 'amount_micros', resource: { amount_micros } }])"],
        ["ADD_NEGATIVE_KEYWORD", "customer.campaignCriteria.mutate([{ create: { keyword: { text, match_type }, negative: true } }])"],
      ]),
      spacer(120),
      callout("Dry-Run Mode: Every rule has a 'Preview' button. In preview, the evaluator runs the full condition check and shows EXACTLY which keywords/campaigns would be affected and what changes would be made — without executing. This is the feature that makes PPC managers trust your tool.", ACCENT),

      h2("5.4 Rule Engine UI — The No-Code Builder"),
      body("The UI for building rules is the most UX-sensitive part of the engine. The builder must feel like assembling lego blocks, not writing configuration."),
      spacer(80),
      h3("Visual Structure"),
      bullet("Top bar: Rule name, frequency selector (Hourly/Daily/Weekly), scope picker (All campaigns / Select campaigns), Enable/Disable toggle, Save + Preview buttons"),
      bullet("IF section: One or more condition rows. Each row: [METRIC dropdown] [OPERATOR dropdown] [VALUE input] [PERIOD dropdown] [X remove]. Add Condition Group (AND/OR nested)"),
      bullet("THEN section: One or more action cards. Each card: [ACTION TYPE] [params]. E.g. 'Change keyword bid → Increase by 15%'"),
      bullet("Preview panel (slides in from right): Table showing 'If rule ran now, these N entities would be affected:' with before/after values per entity"),
      spacer(80),
      h3("Key UX Details"),
      bullet("Condition rows show real metric values next to the field label — e.g. 'CPA (Current avg: $42.30)' so the user knows what they're comparing against"),
      bullet("Action preview auto-fills: 'This would change 7 keyword bids from an average of $1.20 to $1.38'"),
      bullet("Framer Motion animate-in for each new condition/action row"),
      bullet("Auto-save draft to localStorage every 2 seconds"),

      divider(),

      // ═══════════════════════════════════════
      // SECTION 6 — INTELLIGENCE ENGINE
      // ═══════════════════════════════════════
      h1("6. The Intelligence Engine (Gemini AI)"),
      callout("The intelligence engine is what separates AdPilot from a reporting tool. It doesn't just show you data — it tells you what happened, why, and what to do about it.", ACCENT),

      h2("6.1 Anomaly Detection (Algorithmic, Before AI)"),
      body("Anomaly detection runs on the engine service, not in Gemini. Gemini only explains anomalies that the algorithm detects first. This makes the AI calls targeted and fast:"),
      spacer(80),
      code("// engine/src/intelligence/anomaly-detector.ts"),
      spacer(40),
      code("interface AnomalyDetectorConfig {"),
      code("  metricField: 'clicks' | 'ctr' | 'costMicros' | 'conversions' | 'cpa';"),
      code("  windowDays: 14;      // baseline period"),
      code("  zScoreThreshold: 2;  // standard deviations to flag"),
      code("}"),
      spacer(60),
      code("async function detectAnomalies(campaignId: string): Promise<Anomaly[]> {"),
      code("  // Fetch last 30 days of daily metrics"),
      code("  const metrics = await prisma.campaignMetric.findMany({"),
      code("    where: { campaignId },"),
      code("    orderBy: { date: 'desc' },"),
      code("    take: 30"),
      code("  });"),
      spacer(40),
      code("  const anomalies: Anomaly[] = [];"),
      spacer(40),
      code("  for (const field of ['clicks', 'ctr', 'conversions'] as const) {"),
      code("    const values = metrics.map(m => m[field]);"),
      code("    const baseline = values.slice(1, 15); // days 2-15 as baseline"),
      code("    const today = values[0];"),
      spacer(40),
      code("    const mean = baseline.reduce((a, b) => a + b, 0) / baseline.length;"),
      code("    const std = Math.sqrt(baseline.reduce((a, b) => a + (b-mean)**2, 0) / baseline.length);"),
      code("    const zScore = Math.abs((today - mean) / std);"),
      spacer(40),
      code("    if (zScore > 2 && std > 0) {"),
      code("      anomalies.push({ field, today, mean, zScore, direction: today > mean ? 'UP' : 'DOWN' });"),
      code("    }"),
      code("  }"),
      code("  return anomalies;"),
      code("}"),

      h2("6.2 Gemini Integration — The AI Explainer"),
      body("Once anomalies are detected, Gemini generates the human explanation. The prompt is structured to give Gemini exactly the data it needs to be precise, not generic:"),
      spacer(80),
      code("// engine/src/intelligence/ai-explainer.ts"),
      code("import { GoogleGenerativeAI } from '@google/generative-ai';"),
      spacer(60),
      code("const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);"),
      code("const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });"),
      spacer(60),
      code("async function explainAnomaly(anomaly: Anomaly, context: AccountContext) {"),
      code("  const prompt = `"),
      code("You are a senior PPC analyst. Analyze this Google Ads anomaly and explain:"),
      code("1. What likely caused it (3 possible reasons, ranked by likelihood)"),
      code("2. What immediate action to take"),
      code("3. What to monitor over next 48 hours"),
      spacer(20),
      code("Account: ${context.accountName}"),
      code("Campaign: ${context.campaignName}  "),
      code("Anomaly: ${anomaly.field} dropped/spiked ${anomaly.direction}"),
      code("Today: ${anomaly.today} | 14-day avg: ${anomaly.mean} | Z-score: ${anomaly.zScore}"),
      code("Related metrics today: CTR=${context.ctr}, CPC=$${context.avgCpc}, Conversions=${context.conversions}"),
      code("Recent changes (last 7 days): ${context.changeHistory}"),
      spacer(20),
      code("Respond in JSON: { causes: string[], action: string, monitor: string }"),
      code("  \`;"),
      code("  const result = await model.generateContent(prompt);"),
      code("  return JSON.parse(result.response.text());"),
      code("}"),

      h2("6.3 Insight Types & How They Surface"),
      twoCol([
        ["Insight Type", "Trigger & Gemini Role", true],
        ["ANOMALY", "Algorithm detects Z-score > 2 on any metric. Gemini explains causes + action."],
        ["OPPORTUNITY", "Keyword with CTR > 8% and no bid increase in 14 days. Gemini suggests bid strategy."],
        ["WASTE_ALERT", "N-gram with CPA > 3x account avg and spend > $50. Gemini writes negative keyword rationale."],
        ["BUDGET_WARNING", "Pacing algo projects overspend > 110% of monthly target. Gemini advises rebalancing."],
        ["QUALITY_SCORE", "Keyword QS drops from >= 7 to <= 5. Gemini suggests ad copy + landing page fixes."],
        ["WEEKLY_SUMMARY", "Every Monday, Gemini generates a 3-paragraph narrative of last 7 days performance."],
      ]),

      h2("6.4 The Recommendations Queue"),
      body("Insights surface in a prioritized queue in the UI — the 'Action Center'. Items are ordered by estimated revenue impact:"),
      spacer(80),
      bullet("Impact Score formula: (estimated_daily_savings + estimated_revenue_gain) × confidence_score"),
      bullet("Each recommendation has: Title, 1-line summary, Impact badge (e.g. 'Save ~$340/mo'), 'Apply Now' button (fires mutation immediately), 'Preview Impact' button (dry-run), 'Dismiss' (with reason picker)"),
      bullet("Applied recommendations are tracked in DB with before/after metrics to measure real impact. Show this as 'You saved $1,240 last 30 days' on the dashboard."),

      divider(),

      // ═══════════════════════════════════════
      // SECTION 7 — PPC INVESTIGATOR
      // ═══════════════════════════════════════
      h1("7. PPC Investigator — Root Cause Analysis"),
      body("Optmyzr's Cause Chart is one of their strongest features. AdPilot's version goes further: it decomposes performance changes automatically and layers in Gemini to explain the drivers."),

      h2("7.1 The Metric Decomposition Algorithm"),
      body("The investigator answers: 'My conversions dropped 40% this week. Why?' It decomposes the change into its mathematical drivers:"),
      spacer(80),
      body("The decomposition uses this identity:", { bold: true }),
      callout("Conversions = Impressions × CTR × CVR", BRAND),
      spacer(80),
      body("And for spend:"),
      callout("Cost = Impressions × CTR × CPC", BRAND),
      spacer(80),
      code("// engine/src/investigator/decompose.ts"),
      spacer(40),
      code("interface DecompositionResult {"),
      code("  metric: string;           // 'conversions'"),
      code("  periodA: MetricSnapshot;  // comparison period"),
      code("  periodB: MetricSnapshot;  // current period"),
      code("  delta: number;            // absolute change"),
      code("  deltaPercent: number;     // % change"),
      code("  drivers: Driver[];        // sorted by contribution"),
      code("}"),
      spacer(60),
      code("interface Driver {"),
      code("  component: 'impressions' | 'ctr' | 'cvr' | 'cpc';"),
      code("  contribution: number;     // % of total delta explained by this factor"),
      code("  direction: 'positive' | 'negative' | 'neutral';"),
      code("  valueA: number;"),
      code("  valueB: number;"),
      code("}"),
      spacer(60),
      code("function decomposeConversionDelta(a: MetricSnapshot, b: MetricSnapshot): Driver[] {"),
      code("  // Marginal attribution: hold all other factors constant"),
      code("  const impliedConvA = a.impressions * a.ctr * a.cvr;"),
      code("  const impliedConvB = b.impressions * b.ctr * b.cvr;"),
      spacer(40),
      code("  // Isolate impression effect (hold CTR, CVR at period A levels)"),
      code("  const impressionEffect = (b.impressions - a.impressions) * a.ctr * a.cvr;"),
      code("  // Isolate CTR effect (hold impressions at B, CVR at A)"),
      code("  const ctrEffect = b.impressions * (b.ctr - a.ctr) * a.cvr;"),
      code("  // Isolate CVR effect (hold impressions and CTR at B)"),
      code("  const cvrEffect = b.impressions * b.ctr * (b.cvr - a.cvr);"),
      spacer(40),
      code("  // Each effect as % of total delta"),
      code("  const totalDelta = impliedConvB - impliedConvA;"),
      code("  return ["),
      code("    { component: 'impressions', contribution: (impressionEffect / totalDelta) * 100 },"),
      code("    { component: 'ctr', contribution: (ctrEffect / totalDelta) * 100 },"),
      code("    { component: 'cvr', contribution: (cvrEffect / totalDelta) * 100 },"),
      code("  ].sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));"),
      code("}"),

      h2("7.2 Top Movers Analysis"),
      body("Alongside decomposition, the investigator shows which specific campaigns/ad groups/keywords changed most (by absolute value AND by percentage):"),
      spacer(80),
      code("// Top movers query"),
      code("SELECT c.name, c.id,"),
      code("  SUM(m_now.conversions) as conversions_now,"),
      code("  SUM(m_prev.conversions) as conversions_prev,"),
      code("  SUM(m_now.conversions) - SUM(m_prev.conversions) as delta"),
      code("FROM Campaign c"),
      code("JOIN CampaignMetric m_now ON c.id = m_now.campaignId"),
      code("  AND m_now.date >= NOW() - INTERVAL '7 days'"),
      code("JOIN CampaignMetric m_prev ON c.id = m_prev.campaignId"),
      code("  AND m_prev.date BETWEEN NOW() - INTERVAL '14 days' AND NOW() - INTERVAL '7 days'"),
      code("GROUP BY c.id ORDER BY ABS(delta) DESC LIMIT 10"),

      h2("7.3 Investigator UI"),
      bullet("Date range picker: 'This week vs last week', 'This month vs last month', custom"),
      bullet("Primary metric selector: Conversions | Cost | Clicks | Impressions | CTR | ROAS"),
      bullet("Waterfall/bridge chart (D3.js): Shows baseline, then each driver as a bar (green = positive contribution, red = negative). Final bar = actual result. This is the visual that makes founders say wow."),
      bullet("Top Movers table: Campaign/Ad Group/Keyword tabs. Sortable by delta, % change. Click a row to drill into that entity's decomposition."),
      bullet("Gemini summary panel: 1-paragraph natural language explanation of the decomposition, with specific recommendations"),

      divider(),

      // ═══════════════════════════════════════
      // SECTION 8 — N-GRAM LAB
      // ═══════════════════════════════════════
      h1("8. Search Term Lab — N-Gram Analysis"),
      callout("N-gram analysis is already a known feature in PPC. AdPilot's version wins by making it interactive, visual, and directly actionable — not a CSV you download and open in Excel.", BRAND),

      h2("8.1 The N-Gram Algorithm"),
      code("// engine/src/analytics/ngram.ts"),
      spacer(40),
      code("interface NGram {"),
      code("  phrase: string;         // '1-gram: shoe', '2-gram: running shoes'"),
      code("  n: 1 | 2 | 3;"),
      code("  occurrences: number;    // how many search terms contain this n-gram"),
      code("  clicks: number;         // sum of clicks from all containing terms"),
      code("  impressions: number;"),
      code("  costMicros: bigint;"),
      code("  conversions: number;"),
      code("  ctr: number;            // computed: clicks / impressions"),
      code("  cpa: number;            // computed: cost / conversions (in dollars)"),
      code("  conversionRate: number; // conversions / clicks"),
      code("}"),
      spacer(60),
      code("function extractNGrams(searchTerms: SearchTermSnapshot[], n: 1 | 2 | 3): NGram[] {"),
      code("  const ngramMap = new Map<string, NGramAccumulator>();"),
      spacer(40),
      code("  for (const term of searchTerms) {"),
      code("    const words = term.searchTerm.toLowerCase()"),
      code("      .replace(/[^a-z0-9\\s]/g, '')"),
      code("      .split(/\\s+/)"),
      code("      .filter(w => w.length > 1);  // skip single-char words"),
      spacer(40),
      code("    // Generate all n-grams of length n from this term"),
      code("    for (let i = 0; i <= words.length - n; i++) {"),
      code("      const phrase = words.slice(i, i + n).join(' ');"),
      spacer(40),
      code("      // Accumulate absolute values (NOT calculated metrics)"),
      code("      // Rule: always sum absolute values first, then compute ratios after"),
      code("      if (!ngramMap.has(phrase)) {"),
      code("        ngramMap.set(phrase, { phrase, n, occurrences: 0,"),
      code("          clicks: 0, impressions: 0, costMicros: 0n, conversions: 0 });"),
      code("      }"),
      code("      const acc = ngramMap.get(phrase)!;"),
      code("      acc.occurrences++;"),
      code("      acc.clicks += term.clicks;"),
      code("      acc.impressions += term.impressions;"),
      code("      acc.costMicros += term.costMicros;"),
      code("      acc.conversions += term.conversions;"),
      code("    }"),
      code("  }"),
      spacer(40),
      code("  // Now compute derived metrics from aggregated absolute values"),
      code("  return Array.from(ngramMap.values()).map(acc => ({"),
      code("    ...acc,"),
      code("    ctr: acc.clicks / Math.max(acc.impressions, 1),"),
      code("    cpa: acc.conversions > 0 ? Number(acc.costMicros) / 1_000_000 / acc.conversions : 0,"),
      code("    conversionRate: acc.clicks > 0 ? acc.conversions / acc.clicks : 0,"),
      code("  })).filter(ng => ng.impressions >= 10);  // minimum volume filter"),
      code("}"),

      h2("8.2 N-Gram Signals for Recommendations"),
      body("N-grams are most valuable when you classify them into buckets and make them actionable. The engine automatically classifies:"),
      spacer(80),
      twoCol([
        ["N-Gram Signal", "Criteria + Action", true],
        ["🔴 Waste (Negative Candidate)", "CPA > 3× account avg AND conversions < 1 AND cost > $20. → 'Add as negative keyword'"],
        ["🟢 Hero (Expand Candidate)", "CVR > 2× account avg AND clicks > 50 AND no exact-match keyword. → 'Create exact match keyword'"],
        ["🟡 Volume Opportunity", "Impressions > 1000, CTR < 1%, QS data suggests low relevance. → 'Create dedicated ad group'"],
        ["⚪ Informational", "Sufficient volume, metrics near account average. Monitor only."],
      ]),

      h2("8.3 N-Gram Lab UI"),
      bullet("Filters: Campaign multi-select, date range, min impressions, N size (1/2/3), Show only: [All | Waste | Hero | Opportunity]"),
      bullet("Visualization: D3.js bubble chart — X axis = CTR, Y axis = CVR, bubble size = cost, color = signal type. Hovering a bubble shows the n-gram phrase + stats card. This is the wow visual."),
      bullet("Table below chart: All n-grams, sortable by any column. Checkbox select rows for bulk actions."),
      bullet("Bulk actions: 'Add selected as negative keywords' (modal: choose campaign level or ad group level, match type) → fires API mutation immediately"),
      bullet("'Create keyword from n-gram': Opens side panel with keyword text pre-filled, match type picker, bid suggestion (account avg CPC for that CVR tier)"),

      divider(),

      // ═══════════════════════════════════════
      // SECTION 9 — BUDGET PACING
      // ═══════════════════════════════════════
      h1("9. Budget Pacing & Alerts"),

      h2("9.1 Pacing Algorithm"),
      code("// engine/src/analytics/budget-pacing.ts"),
      spacer(60),
      code("function calculatePacing(campaign: Campaign, spendHistory: CampaignMetric[]): BudgetPacing {"),
      code("  const now = new Date();"),
      code("  const daysInMonth = getDaysInMonth(now);"),
      code("  const dayOfMonth = now.getDate();"),
      code("  const daysRemaining = daysInMonth - dayOfMonth;"),
      spacer(40),
      code("  // Monthly target = daily budget × days in month"),
      code("  const monthlyTarget = Number(campaign.dailyBudgetMicros) / 1_000_000 * daysInMonth;"),
      spacer(40),
      code("  // Actual spend this month"),
      code("  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);"),
      code("  const spentSoFar = spendHistory"),
      code("    .filter(m => m.date >= startOfMonth)"),
      code("    .reduce((sum, m) => sum + Number(m.costMicros) / 1_000_000, 0);"),
      spacer(40),
      code("  // Projected spend: linear projection from current run rate"),
      code("  const dailyRunRate = spentSoFar / dayOfMonth;"),
      code("  const projectedSpend = spentSoFar + (dailyRunRate * daysRemaining);"),
      spacer(40),
      code("  // Pacing percentage: projected vs target"),
      code("  const pacingPct = projectedSpend / monthlyTarget;"),
      spacer(40),
      code("  // Status classification"),
      code("  let pacingStatus: PacingStatus;"),
      code("  if (pacingPct > 1.1) pacingStatus = 'CRITICAL_OVER';   // >110%"),
      code("  else if (pacingPct > 1.05) pacingStatus = 'AHEAD';     // 105-110%"),
      code("  else if (pacingPct < 0.85) pacingStatus = 'BEHIND';    // <85%"),
      code("  else if (pacingPct < 0.95) pacingStatus = 'SLOW';      // 85-95%"),
      code("  else pacingStatus = 'ON_TRACK';                         // 95-105%"),
      spacer(40),
      code("  return { campaignId: campaign.id, monthlyTarget, spentSoFar,"),
      code("           projectedSpend, pacingStatus, pacingPct, updatedAt: now };"),
      code("}"),

      h2("9.2 Alert System"),
      body("Alerts fire from the engine's every-5-minute cron job. They write to the Alert table and can trigger webhooks (Slack, email) in future:"),
      spacer(80),
      twoCol([
        ["Alert Type", "Trigger Condition", true],
        ["BUDGET_OVERPACE", "pacingPct > 1.10 (projected 10%+ over budget)"],
        ["BUDGET_UNDERPACE", "pacingPct < 0.80 AND dayOfMonth > 15 (burning too slow)"],
        ["ZERO_CONVERSIONS", "Campaign had > $50 spend today with 0 conversions"],
        ["CTR_CRASH", "Campaign CTR dropped > 50% vs 7-day avg (impression share issue?)"],
        ["QUALITY_SCORE_DROP", "Keyword QS dropped by >= 2 points"],
        ["ANOMALY_DETECTED", "Z-score > 2.5 on any key metric (clicks, conversions, cost)"],
      ]),

      h2("9.3 Budget Pacing UI"),
      bullet("Portfolio view: Table of all campaigns with a mini spark-bar showing days 1→31, colored segments for: spent (blue), projected (light blue), target line"),
      bullet("Campaign detail modal: Full pacing chart (Chart.js area chart), recommended daily budget adjustment to hit target, one-click 'Apply adjustment' button"),
      bullet("Alert center: Unified inbox of all alert types. Each alert: icon + color, title, description, timestamp, 'Investigate' link that opens relevant tool, 'Mark resolved'"),

      divider(),

      // ═══════════════════════════════════════
      // SECTION 10 — DASHBOARD & REPORTING
      // ═══════════════════════════════════════
      h1("10. Dashboard & Reporting"),

      h2("10.1 Command Center (Main Dashboard)"),
      body("The command center is the first thing users see after login. Every metric must be immediately interpretable. Design principles:"),
      bullet("No raw numbers without context — every KPI shows delta vs prior period"),
      bullet("Every chart is interactive — click a data point to see the breakdown"),
      bullet("Insights sidebar — 3 most urgent items from the Action Center"),
      spacer(80),
      h3("KPI Cards (Top Row)"),
      twoCol([
        ["KPI Card", "What it Shows", true],
        ["Total Spend", "MTD spend with pacing status color (green/amber/red) + sparkline"],
        ["Conversions", "MTD count + % delta vs same period last month + trend arrow"],
        ["CPA", "Account-level CPA + benchmark comparison indicator"],
        ["ROAS", "Return on ad spend + 30-day trend chart inline"],
        ["Impression Share", "Lost IS breakdown: budget vs rank"],
        ["Active Alerts", "Count of unresolved alerts, click opens Alert Center"],
      ]),
      spacer(120),
      h3("Main Chart"),
      bullet("Dual-axis Chart.js line chart: Primary metric (Conversions/Cost/Clicks) on left Y-axis, secondary metric (CPA/CTR/CVR) on right Y-axis"),
      bullet("Date range selector: Last 7 / 14 / 30 / 90 days, custom. Animates chart on change (Chart.js built-in animation)."),
      bullet("Segmentation: By Campaign, By Device (Mobile/Desktop/Tablet), By Day-of-week heatmap"),

      h2("10.2 Campaign Performance Table"),
      body("The data-dense table that PPC managers live in. Must be excellent:"),
      bullet("Columns: Campaign name, Status badge, Budget, Spend (with pacing mini-bar), Impressions, Clicks, CTR, Avg CPC, Conversions, Conv Rate, CPA, ROAS"),
      bullet("Column sorting, sticky first column, compact row height (36px)"),
      bullet("Inline sparklines in CTR and CPA columns (7-day trend)"),
      bullet("Row actions on hover: Pause/Enable campaign, Edit budget, View in Investigator"),
      bullet("Column visibility toggle (user preference stored in DB)"),

      h2("10.3 Framer Motion — The Specific Interactions"),
      body("These are the exact microinteractions to implement. Not generic — specific:"),
      spacer(80),
      twoCol([
        ["Interaction", "Implementation", true],
        ["KPI card load", "AnimatePresence staggerChildren: each card slides up 16px and fades in, 50ms delay between cards"],
        ["Metric delta badge", "Number animates from 0 to value on mount (useSpring from Framer Motion)"],
        ["Alert badge count", "Scale pulse animation when new alert arrives (useAnimation + keyframes)"],
        ["Rule 'Apply' confirmation", "Checkmark draws itself (SVG pathLength animation) then fades out"],
        ["Table row hover", "Background color transition 150ms + action buttons slide in from right"],
        ["Sidebar navigation", "Active indicator is a pill that glides between nav items (layoutId='nav-pill')"],
        ["Chart tooltip", "Custom floating tooltip with spring physics on mouse movement"],
        ["Modal open/close", "Scale from 0.95 + fade, backdrop blur animates in"],
        ["N-gram bubble hover", "Bubble scales to 1.2 + tooltip appears with spring, others dim to 0.4 opacity"],
      ]),

      divider(),

      // ═══════════════════════════════════════
      // SECTION 11 — WEEK-BY-WEEK PLAN
      // ═══════════════════════════════════════
      h1("11. Week-by-Week Build Plan"),

      h2("Week 1 — Foundation & Real Data Pipeline"),
      h3("Days 1–2: Infrastructure"),
      bullet("Create monorepo: mkdir adpilot && npm init -w web -w engine"),
      bullet("web/: npx create-next-app@latest --typescript --tailwind --app"),
      bullet("engine/: npm init -y + Express + TypeScript + Prisma + google-ads-api"),
      bullet("PostgreSQL on Railway. Connect both services via DATABASE_URL"),
      bullet("Apply full Prisma schema (Section 3). npx prisma migrate dev --name init"),
      bullet("Deploy engine skeleton to Railway (just a health-check route)"),
      spacer(80),
      h3("Days 3–4: Google Ads OAuth + Account Connect"),
      bullet("NextAuth.js in web/: Configure Google provider with ads scope"),
      bullet("'Connect Google Ads Account' flow: OAuth consent → token stored encrypted in DB"),
      bullet("engine/: POST /api/accounts/connect endpoint that validates the refresh token with a test GAQL query"),
      bullet("web/: Account selector UI (if user has multiple MCC children)"),
      spacer(80),
      h3("Days 5–7: Sync Worker + Data Seeding"),
      bullet("Implement full sync worker (Section 4). Test on real test account structure."),
      bullet("Write seed-metrics.ts script: Generate 90 days of realistic CampaignMetric, KeywordMetric, SearchTermSnapshot rows for your test account campaigns"),
      bullet("Realistic distributions: CTR follows log-normal distribution, CPA has weekly seasonality (weekends convert worse), spend has daily budget caps"),
      bullet("Run seed script. Verify data looks real in a DB viewer."),

      h2("Week 2 — Rule Engine + Intelligence"),
      h3("Days 8–10: Rule Engine Core"),
      bullet("Build Rule data model + CRUD API routes (web/api/rules)"),
      bullet("Implement rule evaluator in engine/ (Section 5.2)"),
      bullet("Implement all action executors (Section 5.3) — test each mutation on test account"),
      bullet("Dry-run mode: evaluator returns preview result without executing mutations"),
      bullet("RuleExecution logging + history endpoint"),
      spacer(80),
      h3("Days 11–12: Rule Builder UI"),
      bullet("Condition row component: MetricFieldSelect + OperatorSelect + ValueInput + PeriodSelect"),
      bullet("ConditionGroup component (AND/OR) with nested conditions"),
      bullet("Action card components for each action type"),
      bullet("Preview panel: slide-in drawer showing affected entities table"),
      bullet("Framer Motion: stagger animate-in for condition rows"),
      spacer(80),
      h3("Days 13–14: Anomaly Detection + Gemini Integration"),
      bullet("Anomaly detector (Z-score, Section 6.1)"),
      bullet("Gemini ai-explainer (Section 6.2) — test with real anomalies from seeded data"),
      bullet("Insight model population: Cron job that runs anomaly detection daily, stores Insight records"),
      bullet("Recommendation queue API: GET /api/insights?limit=10&priority=desc"),

      h2("Week 3 — PPC Investigator + N-Gram Lab"),
      h3("Days 15–17: PPC Investigator"),
      bullet("Metric decomposition algorithm (Section 7.1) as an API endpoint: POST /api/investigator {campaignId, periodA, periodB, metric}"),
      bullet("Top movers SQL query + API endpoint"),
      bullet("D3.js waterfall chart component (the hardest visual — budget 1 full day for this)"),
      bullet("Gemini summary panel: calls ai-explainer with decomposition results"),
      spacer(80),
      h3("Days 18–19: N-Gram Lab"),
      bullet("N-gram extraction algorithm (Section 8.1) as an API endpoint: POST /api/ngrams {campaignIds, dateRange, n, minImpressions}"),
      bullet("N-gram signal classifier (Section 8.2)"),
      bullet("D3.js bubble chart component (X=CTR, Y=CVR, size=cost, color=signal)"),
      bullet("Bulk action modal: 'Add as negative keywords' with real API mutation"),
      spacer(80),
      h3("Days 20–21: Budget Pacing"),
      bullet("Pacing calculator (Section 9.1) running in every-5-minute cron"),
      bullet("Alert system: Detect conditions, write Alert records, dedup (don't re-alert same condition within 24h)"),
      bullet("Pacing dashboard table + mini spark-bars"),

      h2("Week 4 — Dashboard Polish + Demo Prep"),
      h3("Days 22–24: Command Center"),
      bullet("KPI cards with Framer Motion stagger animation"),
      bullet("Dual-axis Chart.js main chart with date range selector"),
      bullet("Campaign performance table with inline sparklines"),
      bullet("Alert Center inbox UI"),
      spacer(80),
      h3("Days 25–26: UX Polish"),
      bullet("Implement ALL Framer Motion interactions from Section 10.3"),
      bullet("Responsive layout check (founders may demo on laptop)"),
      bullet("Loading skeletons for every data-fetching component (shadcn Skeleton)"),
      bullet("Error boundaries + graceful empty states"),
      spacer(80),
      h3("Days 27–28: Demo Prep"),
      bullet("Final data seed: Make sure test account has 3+ campaigns with interesting, varied performance stories"),
      bullet("Create 3 pre-built rules that demonstrate different use cases"),
      bullet("Record a 3-minute Loom walkthrough: Rule Engine → Investigator → N-Gram Lab → Dashboard"),
      bullet("Write a README.md that explains the architecture clearly — founders will read this"),
      bullet("Performance audit: Every page load < 1.5s, every API call < 500ms (use Redis caching if needed)"),

      divider(),

      // ═══════════════════════════════════════
      // SECTION 12 — WHAT MAKES THIS HIRING-WORTHY
      // ═══════════════════════════════════════
      h1("12. What Makes This Hiring-Worthy"),
      body("When you present this to Optmyzr founders, they will evaluate you on these dimensions:"),
      spacer(80),
      twoCol([
        ["Dimension", "What You Need to Show", true],
        ["Do you understand PPC deeply?", "The metric decomposition formula, N-gram aggregation rule (sum then divide), and pacing algorithm show you know what PPC managers actually need."],
        ["Can you architect at scale?", "Two-service architecture, async cron jobs, encrypted token storage, upsert patterns in sync worker — these are production-grade decisions."],
        ["Can you ship product?", "A working demo with real Google Ads API calls (even on test accounts) beats a pixel-perfect Figma mock every time."],
        ["Is your UX judgment good?", "The specific Framer Motion interactions, the dry-run preview, the inline sparklines, the signal-classified N-grams — these show product thinking, not just engineering."],
        ["Can you integrate AI thoughtfully?", "Using algorithmic anomaly detection first, then Gemini only for explanation, shows you understand when to use AI and when not to."],
      ]),
      spacer(120),
      callout("The single most impressive thing you can do: During the demo, create a new rule in the Rule Engine, hit Preview, show it would affect 4 keywords, then hit Apply and show the API call executing in real-time against your test Google Ads account. That is product execution. That is what gets you hired.", ACCENT),
      spacer(100),
      body("Stack summary:", { bold: true }),
      bullet("Frontend: Next.js 14 (App Router), shadcn/ui, Tailwind, Framer Motion, Chart.js, D3.js, SWR, Zustand"),
      bullet("Backend: Node.js/Express (Railway), google-ads-api (Opteo), node-cron, Gemini 1.5"),
      bullet("Database: PostgreSQL (Railway), Prisma ORM"),
      bullet("Deploy: web/ → Vercel, engine/ → Railway"),
      bullet("Auth: NextAuth.js v5 with Google OAuth + Google Ads scope"),
      spacer(80),
      body("Good luck. Build something you'd want to use. That's always the right compass.", { italic: true, color: LIGHT }),
      spacer(200),
    ]
  }]
});

Packer.toBuffer(doc).then(buffer => {
  fs.writeFileSync('/home/claude/AdPilot_Implementation_Plan.docx', buffer);
  console.log('Done');
}).catch(console.error);
