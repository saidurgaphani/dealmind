-- DealMind MVP schema (PostgreSQL)
-- Apply through Alembic migrations; this file is the reference baseline.
-- All tenant-owned business records carry organization_id.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TYPE app_role AS ENUM ('owner', 'manager', 'representative');
CREATE TYPE deal_stage AS ENUM ('new', 'discovery', 'evaluation', 'proposal', 'negotiation', 'closed_won', 'closed_lost');
CREATE TYPE deal_status AS ENUM ('open', 'won', 'lost', 'no_decision', 'archived');
CREATE TYPE interaction_source AS ENUM ('manual', 'upload');
CREATE TYPE processing_status AS ENUM ('pending', 'processing', 'needs_review', 'completed', 'failed');
CREATE TYPE insight_type AS ENUM ('need', 'objection', 'preference', 'stakeholder', 'commitment', 'risk', 'action_item', 'competitor', 'budget', 'timeline', 'other');
CREATE TYPE outcome_type AS ENUM ('won', 'lost', 'no_decision');

CREATE TABLE organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(160) NOT NULL,
    slug VARCHAR(100) NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    clerk_user_id VARCHAR(255) NOT NULL UNIQUE,
    email VARCHAR(320) NOT NULL,
    full_name VARCHAR(160),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE organization_memberships (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role app_role NOT NULL DEFAULT 'representative',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (organization_id, user_id)
);

CREATE TABLE customers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name VARCHAR(200) NOT NULL,
    company_name VARCHAR(200),
    email VARCHAR(320),
    phone VARCHAR(40),
    industry VARCHAR(120),
    website TEXT,
    notes TEXT,
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    archived_at TIMESTAMPTZ
);

CREATE TABLE deals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
    owner_user_id UUID REFERENCES users(id),
    name VARCHAR(220) NOT NULL,
    description TEXT,
    stage deal_stage NOT NULL DEFAULT 'new',
    status deal_status NOT NULL DEFAULT 'open',
    amount NUMERIC(14,2),
    currency CHAR(3) NOT NULL DEFAULT 'USD',
    expected_close_date DATE,
    hindsight_bank_id VARCHAR(180) UNIQUE,
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    archived_at TIMESTAMPTZ,
    CONSTRAINT deals_amount_nonnegative CHECK (amount IS NULL OR amount >= 0)
);

CREATE TABLE interactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    deal_id UUID NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
    created_by UUID REFERENCES users(id),
    source interaction_source NOT NULL,
    title VARCHAR(220),
    occurred_at TIMESTAMPTZ,
    raw_text TEXT,
    file_name VARCHAR(255),
    file_storage_key TEXT,
    file_mime_type VARCHAR(120),
    file_size_bytes BIGINT,
    extracted_text TEXT,
    summary TEXT,
    processing_status processing_status NOT NULL DEFAULT 'pending',
    processing_error TEXT,
    extraction_model VARCHAR(120),
    approved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT interaction_file_size_nonnegative CHECK (file_size_bytes IS NULL OR file_size_bytes >= 0)
);

CREATE TABLE extracted_insights (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    deal_id UUID NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
    interaction_id UUID NOT NULL REFERENCES interactions(id) ON DELETE CASCADE,
    insight_type insight_type NOT NULL,
    content TEXT NOT NULL,
    evidence_text TEXT,
    confidence NUMERIC(4,3),
    is_explicit BOOLEAN NOT NULL DEFAULT TRUE,
    review_status VARCHAR(20) NOT NULL DEFAULT 'pending',
    reviewed_by UUID REFERENCES users(id),
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT insight_confidence_range CHECK (confidence IS NULL OR (confidence >= 0 AND confidence <= 1)),
    CONSTRAINT insight_review_status CHECK (review_status IN ('pending', 'approved', 'edited', 'rejected'))
);

CREATE TABLE recommendations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    deal_id UUID NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
    created_by UUID REFERENCES users(id),
    recommendation_type VARCHAR(40) NOT NULL,
    title VARCHAR(220) NOT NULL,
    content JSONB NOT NULL,
    evidence JSONB NOT NULL DEFAULT '[]'::jsonb,
    model_name VARCHAR(120),
    memory_operation VARCHAR(30),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE deal_outcomes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    deal_id UUID NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
    recorded_by UUID REFERENCES users(id),
    outcome outcome_type NOT NULL,
    reason VARCHAR(220),
    notes TEXT,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE integration_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    deal_id UUID REFERENCES deals(id) ON DELETE CASCADE,
    interaction_id UUID REFERENCES interactions(id) ON DELETE CASCADE,
    operation_type VARCHAR(60) NOT NULL,
    idempotency_key VARCHAR(220) NOT NULL UNIQUE,
    status processing_status NOT NULL DEFAULT 'pending',
    attempts INTEGER NOT NULL DEFAULT 0,
    provider_operation_id VARCHAR(220),
    last_error TEXT,
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT job_attempts_nonnegative CHECK (attempts >= 0)
);

CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    actor_user_id UUID REFERENCES users(id),
    action VARCHAR(100) NOT NULL,
    entity_type VARCHAR(80),
    entity_id UUID,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_memberships_user ON organization_memberships(user_id);
CREATE INDEX idx_customers_org ON customers(organization_id) WHERE archived_at IS NULL;
CREATE INDEX idx_deals_org_status ON deals(organization_id, status) WHERE archived_at IS NULL;
CREATE INDEX idx_deals_customer ON deals(customer_id);
CREATE INDEX idx_interactions_deal_time ON interactions(deal_id, occurred_at DESC NULLS LAST, created_at DESC);
CREATE INDEX idx_insights_deal_type ON extracted_insights(deal_id, insight_type);
CREATE INDEX idx_recommendations_deal_time ON recommendations(deal_id, created_at DESC);
CREATE INDEX idx_outcomes_deal_time ON deal_outcomes(deal_id, recorded_at DESC);
CREATE INDEX idx_jobs_status_created ON integration_jobs(status, created_at);
CREATE INDEX idx_audit_org_time ON audit_logs(organization_id, created_at DESC);

-- Important implementation note:
-- Ensure organization_id consistency across parent/child records in service-layer
-- authorization and, where practical, composite foreign keys or PostgreSQL RLS.
-- Do not rely on UUID opacity as authorization.
