-- ════════════════════════════════════════════════════════════════
-- Scraper Engine Database Schema
-- ════════════════════════════════════════════════════════════════

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ────────────────────────────────────────────────────────────────
-- Table 1: scraped_data
-- Purpose: Store all scraped data with metadata
-- ────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS scraped_data (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  job_id TEXT NOT NULL,
  site_key TEXT NOT NULL,
  url TEXT NOT NULL,
  data JSONB NOT NULL,
  ai_processed JSONB,
  status TEXT DEFAULT 'raw' CHECK (status IN ('raw', 'processed', 'failed')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  metadata JSONB DEFAULT '{}'::jsonb
);

-- Index for faster queries
CREATE INDEX IF NOT EXISTS idx_scraped_data_job_id ON scraped_data(job_id);
CREATE INDEX IF NOT EXISTS idx_scraped_data_site_key ON scraped_data(site_key);
CREATE INDEX IF NOT EXISTS idx_scraped_data_created_at ON scraped_data(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_scraped_data_status ON scraped_data(status);

-- ────────────────────────────────────────────────────────────────
-- Table 2: jobs_history
-- Purpose: Track all job executions and their results
-- ────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS jobs_history (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  job_id TEXT NOT NULL UNIQUE,
  job_type TEXT NOT NULL,
  site_key TEXT,
  payload JSONB NOT NULL,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'completed', 'failed')),
  result JSONB,
  error TEXT,
  attempts INTEGER DEFAULT 0,
  started_at TIMESTAMP WITH TIME ZONE,
  completed_at TIMESTAMP WITH TIME ZONE,
  duration_ms INTEGER,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  metadata JSONB DEFAULT '{}'::jsonb
);

-- Index for faster queries
CREATE INDEX IF NOT EXISTS idx_jobs_history_job_id ON jobs_history(job_id);
CREATE INDEX IF NOT EXISTS idx_jobs_history_status ON jobs_history(status);
CREATE INDEX IF NOT EXISTS idx_jobs_history_created_at ON jobs_history(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_jobs_history_job_type ON jobs_history(job_type);

-- ────────────────────────────────────────────────────────────────
-- Table 3: schedules
-- Purpose: Backup for scheduler (persistent storage)
-- ────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS schedules (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  cron_expression TEXT NOT NULL,
  job_type TEXT NOT NULL,
  payload JSONB NOT NULL,
  enabled BOOLEAN DEFAULT true,
  last_run_at TIMESTAMP WITH TIME ZONE,
  next_run_at TIMESTAMP WITH TIME ZONE,
  run_count INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  metadata JSONB DEFAULT '{}'::jsonb
);

-- Index for faster queries
CREATE INDEX IF NOT EXISTS idx_schedules_enabled ON schedules(enabled);
CREATE INDEX IF NOT EXISTS idx_schedules_next_run ON schedules(next_run_at);

-- ────────────────────────────────────────────────────────────────
-- Table 4: api_keys (for future multi-tenancy)
-- Purpose: Manage API keys for different users/projects
-- ────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS api_keys (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  user_email TEXT,
  rate_limit INTEGER DEFAULT 100,
  is_active BOOLEAN DEFAULT true,
  expires_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  last_used_at TIMESTAMP WITH TIME ZONE,
  usage_count INTEGER DEFAULT 0,
  metadata JSONB DEFAULT '{}'::jsonb
);

-- Index for faster queries
CREATE INDEX IF NOT EXISTS idx_api_keys_key ON api_keys(key);
CREATE INDEX IF NOT EXISTS idx_api_keys_is_active ON api_keys(is_active);

-- ────────────────────────────────────────────────────────────────
-- Table 5: webhooks
-- Purpose: Store webhook configurations for job completion alerts
-- ────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS webhooks (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  events TEXT[] DEFAULT ARRAY['job.completed', 'job.failed']::TEXT[],
  is_active BOOLEAN DEFAULT true,
  secret TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  last_triggered_at TIMESTAMP WITH TIME ZONE,
  trigger_count INTEGER DEFAULT 0,
  metadata JSONB DEFAULT '{}'::jsonb
);

-- Index for faster queries
CREATE INDEX IF NOT EXISTS idx_webhooks_is_active ON webhooks(is_active);

-- ────────────────────────────────────────────────────────────────
-- Auto-update updated_at timestamp function
-- ────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply trigger to tables with updated_at column
CREATE TRIGGER update_scraped_data_updated_at BEFORE UPDATE ON scraped_data
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_schedules_updated_at BEFORE UPDATE ON schedules
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ────────────────────────────────────────────────────────────────
-- Row Level Security (RLS) - Optional but recommended
-- ────────────────────────────────────────────────────────────────
-- Enable RLS on all tables
ALTER TABLE scraped_data ENABLE ROW LEVEL SECURITY;
ALTER TABLE jobs_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE api_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE webhooks ENABLE ROW LEVEL SECURITY;

-- Create policies (currently allow all - customize based on your needs)
CREATE POLICY "Allow all access to scraped_data" ON scraped_data FOR ALL USING (true);
CREATE POLICY "Allow all access to jobs_history" ON jobs_history FOR ALL USING (true);
CREATE POLICY "Allow all access to schedules" ON schedules FOR ALL USING (true);
CREATE POLICY "Allow all access to api_keys" ON api_keys FOR ALL USING (true);
CREATE POLICY "Allow all access to webhooks" ON webhooks FOR ALL USING (true);

-- ════════════════════════════════════════════════════════════════
-- Schema created successfully!
-- Next: Run this in Supabase SQL Editor
-- ════════════════════════════════════════════════════════════════