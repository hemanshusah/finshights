-- ============================================================
-- Migration 001: Initial Schema
-- Finsights Phase 1 — Xero Connection + Raw Data Sync
--
-- Run against all environments independently:
--   supabase db push  (local)
--   or paste into Supabase SQL Editor
-- ============================================================

-- Custom types
CREATE TYPE xero_connection_status AS ENUM ('active', 'needs_reconnect', 'disconnected');
CREATE TYPE sync_status AS ENUM ('running', 'completed', 'failed');

-- ============================================================
-- xero_oauth_states
-- Short-lived CSRF state tokens for OAuth flow validation.
-- Deleted/expired after use.
-- ============================================================
CREATE TABLE xero_oauth_states (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  state       TEXT NOT NULL UNIQUE,
  user_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  expires_at  TIMESTAMPTZ NOT NULL,
  used        BOOLEAN NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Auto-clean expired states (requires pg_cron or handle in app)
CREATE INDEX idx_oauth_states_state ON xero_oauth_states(state);
CREATE INDEX idx_oauth_states_user_id ON xero_oauth_states(user_id);
CREATE INDEX idx_oauth_states_expires_at ON xero_oauth_states(expires_at);

ALTER TABLE xero_oauth_states ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can only access their own OAuth states"
  ON xero_oauth_states
  FOR ALL
  USING (user_id = auth.uid());

-- ============================================================
-- xero_connections
-- One row per connected Xero organisation per user.
-- Tokens are encrypted (AES-256-GCM) — never plaintext.
-- ============================================================
CREATE TABLE xero_connections (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                  UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  tenant_id                TEXT NOT NULL,
  tenant_name              TEXT NOT NULL,
  tenant_type              TEXT NOT NULL DEFAULT 'ORGANISATION',
  access_token_encrypted   TEXT NOT NULL DEFAULT '',
  refresh_token_encrypted  TEXT NOT NULL DEFAULT '',
  token_expires_at         TIMESTAMPTZ NOT NULL,
  scopes                   TEXT[] NOT NULL DEFAULT '{}',
  status                   xero_connection_status NOT NULL DEFAULT 'active',
  connected_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- One active connection per user (can relax later for multi-org)
  CONSTRAINT unique_active_connection UNIQUE (user_id, tenant_id)
);

CREATE INDEX idx_xero_connections_user_id ON xero_connections(user_id);
CREATE INDEX idx_xero_connections_status ON xero_connections(status);

ALTER TABLE xero_connections ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can only access their own Xero connections"
  ON xero_connections
  FOR ALL
  USING (user_id = auth.uid());

-- ============================================================
-- raw_accounts (Chart of Accounts)
-- ============================================================
CREATE TABLE raw_accounts (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  connection_id  UUID NOT NULL REFERENCES xero_connections(id) ON DELETE CASCADE,
  xero_id        TEXT NOT NULL,
  raw_data       JSONB NOT NULL,
  synced_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT unique_raw_account UNIQUE (user_id, xero_id)
);

CREATE INDEX idx_raw_accounts_user_id ON raw_accounts(user_id);
CREATE INDEX idx_raw_accounts_xero_id ON raw_accounts(xero_id);
CREATE INDEX idx_raw_accounts_connection_id ON raw_accounts(connection_id);

ALTER TABLE raw_accounts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can only access their own raw accounts"
  ON raw_accounts
  FOR ALL
  USING (user_id = auth.uid());

-- ============================================================
-- raw_contacts
-- ============================================================
CREATE TABLE raw_contacts (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  connection_id  UUID NOT NULL REFERENCES xero_connections(id) ON DELETE CASCADE,
  xero_id        TEXT NOT NULL,
  raw_data       JSONB NOT NULL,
  synced_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT unique_raw_contact UNIQUE (user_id, xero_id)
);

CREATE INDEX idx_raw_contacts_user_id ON raw_contacts(user_id);
CREATE INDEX idx_raw_contacts_xero_id ON raw_contacts(xero_id);
CREATE INDEX idx_raw_contacts_connection_id ON raw_contacts(connection_id);

ALTER TABLE raw_contacts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can only access their own raw contacts"
  ON raw_contacts
  FOR ALL
  USING (user_id = auth.uid());

-- ============================================================
-- raw_invoices (ACCREC — Accounts Receivable)
-- ============================================================
CREATE TABLE raw_invoices (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  connection_id  UUID NOT NULL REFERENCES xero_connections(id) ON DELETE CASCADE,
  xero_id        TEXT NOT NULL,
  raw_data       JSONB NOT NULL,
  synced_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT unique_raw_invoice UNIQUE (user_id, xero_id)
);

CREATE INDEX idx_raw_invoices_user_id ON raw_invoices(user_id);
CREATE INDEX idx_raw_invoices_xero_id ON raw_invoices(xero_id);
CREATE INDEX idx_raw_invoices_connection_id ON raw_invoices(connection_id);

ALTER TABLE raw_invoices ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can only access their own raw invoices"
  ON raw_invoices
  FOR ALL
  USING (user_id = auth.uid());

-- ============================================================
-- raw_bills (ACCPAY — Accounts Payable)
-- ============================================================
CREATE TABLE raw_bills (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  connection_id  UUID NOT NULL REFERENCES xero_connections(id) ON DELETE CASCADE,
  xero_id        TEXT NOT NULL,
  raw_data       JSONB NOT NULL,
  synced_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT unique_raw_bill UNIQUE (user_id, xero_id)
);

CREATE INDEX idx_raw_bills_user_id ON raw_bills(user_id);
CREATE INDEX idx_raw_bills_xero_id ON raw_bills(xero_id);
CREATE INDEX idx_raw_bills_connection_id ON raw_bills(connection_id);

ALTER TABLE raw_bills ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can only access their own raw bills"
  ON raw_bills
  FOR ALL
  USING (user_id = auth.uid());

-- ============================================================
-- raw_bank_transactions
-- ============================================================
CREATE TABLE raw_bank_transactions (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  connection_id  UUID NOT NULL REFERENCES xero_connections(id) ON DELETE CASCADE,
  xero_id        TEXT NOT NULL,
  raw_data       JSONB NOT NULL,
  synced_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT unique_raw_bank_tx UNIQUE (user_id, xero_id)
);

CREATE INDEX idx_raw_bank_transactions_user_id ON raw_bank_transactions(user_id);
CREATE INDEX idx_raw_bank_transactions_xero_id ON raw_bank_transactions(xero_id);
CREATE INDEX idx_raw_bank_transactions_connection_id ON raw_bank_transactions(connection_id);

ALTER TABLE raw_bank_transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can only access their own raw bank transactions"
  ON raw_bank_transactions
  FOR ALL
  USING (user_id = auth.uid());

-- ============================================================
-- xero_sync_runs
-- Audit log of every sync attempt (success or failure).
-- ============================================================
CREATE TABLE xero_sync_runs (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  connection_id    UUID NOT NULL REFERENCES xero_connections(id) ON DELETE CASCADE,
  started_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at     TIMESTAMPTZ,
  status           sync_status NOT NULL DEFAULT 'running',
  records_synced   JSONB,    -- { accounts: 42, contacts: 18, invoices: 7, bills: 3, bank_transactions: 120 }
  error_message    TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_sync_runs_user_id ON xero_sync_runs(user_id);
CREATE INDEX idx_sync_runs_connection_id ON xero_sync_runs(connection_id);
CREATE INDEX idx_sync_runs_started_at ON xero_sync_runs(started_at DESC);

ALTER TABLE xero_sync_runs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can only access their own sync runs"
  ON xero_sync_runs
  FOR ALL
  USING (user_id = auth.uid());
