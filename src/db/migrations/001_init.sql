-- AdsPilot Full Database Schema
-- Migration 001: Initial Schema

-- Users
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  email TEXT UNIQUE NOT NULL,
  name TEXT,
  image TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Google Ads Accounts
CREATE TABLE IF NOT EXISTS google_ads_accounts (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  google_customer_id TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  currency TEXT DEFAULT 'USD',
  timezone TEXT NOT NULL DEFAULT 'America/New_York',
  refresh_token TEXT NOT NULL,
  last_synced_at TIMESTAMPTZ,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_google_ads_accounts_user_id ON google_ads_accounts(user_id);

-- Campaigns
CREATE TABLE IF NOT EXISTS campaigns (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  google_id TEXT NOT NULL,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ENABLED',
  channel_type TEXT NOT NULL DEFAULT 'SEARCH',
  bidding_strategy TEXT NOT NULL DEFAULT 'MANUAL_CPC',
  daily_budget_micros BIGINT NOT NULL DEFAULT 0,
  account_id TEXT NOT NULL REFERENCES google_ads_accounts(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(google_id, account_id)
);

CREATE INDEX IF NOT EXISTS idx_campaigns_account_id ON campaigns(account_id);
CREATE INDEX IF NOT EXISTS idx_campaigns_status ON campaigns(status);

-- Ad Groups
CREATE TABLE IF NOT EXISTS ad_groups (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  google_id TEXT NOT NULL,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ENABLED',
  cpc_bid_micros BIGINT,
  campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(google_id, campaign_id)
);

CREATE INDEX IF NOT EXISTS idx_ad_groups_campaign_id ON ad_groups(campaign_id);

-- Keywords
CREATE TABLE IF NOT EXISTS keywords (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  google_id TEXT NOT NULL,
  text TEXT NOT NULL,
  match_type TEXT NOT NULL DEFAULT 'BROAD',
  status TEXT NOT NULL DEFAULT 'ENABLED',
  cpc_bid_micros BIGINT,
  quality_score INTEGER,
  ad_group_id TEXT NOT NULL REFERENCES ad_groups(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(google_id, ad_group_id)
);

CREATE INDEX IF NOT EXISTS idx_keywords_ad_group_id ON keywords(ad_group_id);
CREATE INDEX IF NOT EXISTS idx_keywords_status ON keywords(status);

-- Campaign Metrics (daily snapshots)
CREATE TABLE IF NOT EXISTS campaign_metrics (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  date DATE NOT NULL,
  campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  clicks INTEGER NOT NULL DEFAULT 0,
  impressions INTEGER NOT NULL DEFAULT 0,
  cost_micros BIGINT NOT NULL DEFAULT 0,
  conversions DOUBLE PRECISION NOT NULL DEFAULT 0,
  conversion_value DOUBLE PRECISION NOT NULL DEFAULT 0,
  ctr DOUBLE PRECISION NOT NULL DEFAULT 0,
  avg_cpc_micros BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(campaign_id, date)
);

CREATE INDEX IF NOT EXISTS idx_campaign_metrics_campaign_date ON campaign_metrics(campaign_id, date);
CREATE INDEX IF NOT EXISTS idx_campaign_metrics_date ON campaign_metrics(date);

-- Keyword Metrics (daily snapshots)
CREATE TABLE IF NOT EXISTS keyword_metrics (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  date DATE NOT NULL,
  keyword_id TEXT NOT NULL REFERENCES keywords(id) ON DELETE CASCADE,
  clicks INTEGER NOT NULL DEFAULT 0,
  impressions INTEGER NOT NULL DEFAULT 0,
  cost_micros BIGINT NOT NULL DEFAULT 0,
  conversions DOUBLE PRECISION NOT NULL DEFAULT 0,
  ctr DOUBLE PRECISION NOT NULL DEFAULT 0,
  avg_cpc_micros BIGINT NOT NULL DEFAULT 0,
  quality_score INTEGER,
  UNIQUE(keyword_id, date)
);

CREATE INDEX IF NOT EXISTS idx_keyword_metrics_keyword_date ON keyword_metrics(keyword_id, date);

-- Search Term Snapshots
CREATE TABLE IF NOT EXISTS search_term_snapshots (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  snapshot_date DATE NOT NULL,
  search_term TEXT NOT NULL,
  campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  ad_group_id TEXT,
  clicks INTEGER NOT NULL DEFAULT 0,
  impressions INTEGER NOT NULL DEFAULT 0,
  cost_micros BIGINT NOT NULL DEFAULT 0,
  conversions DOUBLE PRECISION NOT NULL DEFAULT 0,
  ctr DOUBLE PRECISION NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_search_terms_date_campaign ON search_term_snapshots(snapshot_date, campaign_id);
CREATE INDEX IF NOT EXISTS idx_search_terms_term ON search_term_snapshots(search_term);

-- Rules
CREATE TABLE IF NOT EXISTS rules (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  name TEXT NOT NULL,
  description TEXT,
  is_active BOOLEAN DEFAULT TRUE,
  conditions JSONB NOT NULL DEFAULT '{}',
  actions JSONB NOT NULL DEFAULT '[]',
  scope JSONB NOT NULL DEFAULT '{"all": true}',
  frequency TEXT NOT NULL DEFAULT 'DAILY',
  last_run_at TIMESTAMPTZ,
  next_run_at TIMESTAMPTZ,
  account_id TEXT NOT NULL REFERENCES google_ads_accounts(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rules_account_id ON rules(account_id);
CREATE INDEX IF NOT EXISTS idx_rules_is_active ON rules(is_active);
CREATE INDEX IF NOT EXISTS idx_rules_next_run_at ON rules(next_run_at);

-- Rule Executions
CREATE TABLE IF NOT EXISTS rule_executions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  rule_id TEXT NOT NULL REFERENCES rules(id) ON DELETE CASCADE,
  executed_at TIMESTAMPTZ DEFAULT NOW(),
  status TEXT NOT NULL DEFAULT 'COMPLETED',
  entities_affected INTEGER DEFAULT 0,
  log JSONB NOT NULL DEFAULT '[]',
  error TEXT,
  is_dry_run BOOLEAN DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS idx_rule_executions_rule_id ON rule_executions(rule_id);
CREATE INDEX IF NOT EXISTS idx_rule_executions_executed_at ON rule_executions(executed_at);

-- Insights
CREATE TABLE IF NOT EXISTS insights (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  type TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'MEDIUM',
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}',
  is_read BOOLEAN DEFAULT FALSE,
  is_dismissed BOOLEAN DEFAULT FALSE,
  applied_at TIMESTAMPTZ,
  account_id TEXT NOT NULL REFERENCES google_ads_accounts(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_insights_account_id ON insights(account_id);
CREATE INDEX IF NOT EXISTS idx_insights_type ON insights(type);
CREATE INDEX IF NOT EXISTS idx_insights_is_read ON insights(is_read);
CREATE INDEX IF NOT EXISTS idx_insights_created_at ON insights(created_at DESC);

-- Budget Pacing
CREATE TABLE IF NOT EXISTS budget_pacings (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  month DATE NOT NULL,
  target_budget DOUBLE PRECISION NOT NULL,
  spent_so_far DOUBLE PRECISION NOT NULL DEFAULT 0,
  projected_spend DOUBLE PRECISION NOT NULL DEFAULT 0,
  pacing_status TEXT NOT NULL DEFAULT 'ON_TRACK',
  pacing_pct DOUBLE PRECISION NOT NULL DEFAULT 1.0,
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(campaign_id, month)
);

CREATE INDEX IF NOT EXISTS idx_budget_pacings_campaign_id ON budget_pacings(campaign_id);

-- Alerts
CREATE TABLE IF NOT EXISTS alerts (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  type TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'MEDIUM',
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  entity_name TEXT,
  metadata JSONB NOT NULL DEFAULT '{}',
  is_resolved BOOLEAN DEFAULT FALSE,
  resolved_at TIMESTAMPTZ,
  account_id TEXT NOT NULL REFERENCES google_ads_accounts(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_alerts_account_id ON alerts(account_id);
CREATE INDEX IF NOT EXISTS idx_alerts_is_resolved ON alerts(is_resolved);
CREATE INDEX IF NOT EXISTS idx_alerts_created_at ON alerts(created_at DESC);

-- NextAuth compatible sessions table (for token storage)
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_token TEXT UNIQUE NOT NULL,
  expires TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(session_token);

-- Accounts (NextAuth OAuth accounts)
CREATE TABLE IF NOT EXISTS oauth_accounts (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  provider TEXT NOT NULL,
  provider_account_id TEXT NOT NULL,
  refresh_token TEXT,
  access_token TEXT,
  expires_at BIGINT,
  token_type TEXT,
  scope TEXT,
  id_token TEXT,
  session_state TEXT,
  UNIQUE(provider, provider_account_id)
);

CREATE INDEX IF NOT EXISTS idx_oauth_accounts_user_id ON oauth_accounts(user_id);
