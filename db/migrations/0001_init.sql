-- 0001_init.sql · YYC³ AI Family Agent 初始架构
-- 原则（docs/01-架构/08-data-architecture.md §2.2）：UUID 主键 · TIMESTAMPTZ · VARCHAR+CHECK · 禁用 ON DELETE CASCADE
-- RLS（§3.1）：共享 Schema + 行级安全，current_setting('app.tenant_id', true)，策略遇 NULL 即拒绝
-- 应用连非超级用户 yyc3_app；迁移用超级用户 yyc3。

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 运行期应用角色（非超级用户，否则 RLS 被绕过）
CREATE ROLE yyc3_app LOGIN PASSWORD 'yyc3_app_dev_only' NOSUPERUSER NOCREATEDB NOCREATEROLE;

CREATE TABLE tenants (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug       varchar(64) NOT NULL UNIQUE,
  plan       varchar(16) NOT NULL DEFAULT 'free' CHECK (plan IN ('free','pro','enterprise')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE tenant_members (
  tenant_id  uuid NOT NULL REFERENCES tenants(id),
  user_id    uuid NOT NULL,
  role       varchar(16) NOT NULL CHECK (role IN ('owner','admin','operator','viewer')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, user_id)
);
CREATE INDEX idx_tenant_members_user ON tenant_members(user_id);

CREATE TABLE social_accounts (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           uuid NOT NULL REFERENCES tenants(id),
  platform            varchar(16) NOT NULL CHECK (platform IN ('tiktok','youtube','instagram')),
  display_name        varchar(120) NOT NULL,
  group_name          varchar(16) CHECK (group_name IN ('core','growth','matrix')),
  status              varchar(32) NOT NULL CHECK (status IN ('active','expired','revoked','reauthorization_required','disabled')),
  app_review_passed   boolean NOT NULL DEFAULT false,
  scope_snapshot      text[] NOT NULL DEFAULT '{}',
  access_token_enc    text,
  refresh_token_enc   text,
  token_version       integer NOT NULL DEFAULT 1,
  token_expires_at    timestamptz,
  proxy_region        varchar(32),
  timezone            varchar(64),
  fingerprint_hash    varchar(128),
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_social_accounts_tenant_platform ON social_accounts(tenant_id, platform);
CREATE INDEX idx_social_accounts_tenant_status ON social_accounts(tenant_id, status);

CREATE TABLE publish_tasks (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id        uuid NOT NULL REFERENCES tenants(id),
  account_id       uuid NOT NULL,
  platform         varchar(16) NOT NULL CHECK (platform IN ('tiktok','youtube','instagram')),
  status           varchar(16) NOT NULL CHECK (status IN ('pending','processing','published','failed','cancelled')),
  stage            varchar(24) NOT NULL CHECK (stage IN ('created','queued','initializing','polling','poll_timeout','inbox_draft')),
  platform_ref     varchar(160),
  platform_post_id varchar(160),
  poll_attempts    integer NOT NULL DEFAULT 0 CHECK (poll_attempts >= 0),
  fail_code        varchar(48),
  retryable        boolean NOT NULL DEFAULT false,
  idempotency_key  varchar(200) NOT NULL,
  content_hash     varchar(64) NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  -- 铁律：poll_timeout 必须保留 platform_ref（docs/02-开发/06-functional-chain.md §2.4）
  CONSTRAINT chk_poll_timeout_has_ref CHECK (stage <> 'poll_timeout' OR platform_ref IS NOT NULL),
  CONSTRAINT uq_publish_tasks_idem UNIQUE (tenant_id, idempotency_key)
);
CREATE INDEX idx_publish_tasks_account_date ON publish_tasks(tenant_id, account_id, created_at DESC);
CREATE INDEX idx_publish_tasks_tenant_status ON publish_tasks(tenant_id, status);

CREATE TABLE outbox_events (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id    uuid NOT NULL REFERENCES tenants(id),
  aggregate_id varchar(64) NOT NULL,
  type         varchar(64) NOT NULL,
  payload      jsonb NOT NULL,
  published_at timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_outbox_tenant_created ON outbox_events(tenant_id, created_at);
CREATE INDEX idx_outbox_unpublished ON outbox_events(published_at) WHERE published_at IS NULL;

CREATE TABLE idempotency_records (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id    uuid NOT NULL REFERENCES tenants(id),
  key          varchar(200) NOT NULL,
  request_hash varchar(64) NOT NULL,
  response     jsonb NOT NULL,
  expires_at   timestamptz NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_idem_tenant_key UNIQUE (tenant_id, key)
);

CREATE TABLE platform_quota_registry (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  platform       varchar(16) NOT NULL CHECK (platform IN ('tiktok','youtube','instagram')),
  quota_key      varchar(64) NOT NULL,
  limit_value    integer NOT NULL CHECK (limit_value >= 0),
  unit           varchar(24) NOT NULL CHECK (unit IN ('per_day','per_hour','per_minute','per_upload_unit')),
  source_url     text NOT NULL,
  verified_at    timestamptz NOT NULL,
  effective_from timestamptz NOT NULL DEFAULT now(),
  effective_to   timestamptz,
  CONSTRAINT uq_quota_platform_key_from UNIQUE (platform, quota_key, effective_from)
);

-- ---------------------------------------------------------------- RLS
-- 三条硬规则（docs/01-架构/08-data-architecture.md §3.2）：
--   1) current_setting 第二参数必须为 true —— 缺失时返回 NULL，策略遇 NULL 自动拒绝
--   2) FORCE ROW LEVEL SECURITY —— 否则表 owner 绕过策略
--   3) 应用连接必须非超级用户（见上方 yyc3_app）

ALTER TABLE tenants                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenants                 FORCE  ROW LEVEL SECURITY;
ALTER TABLE tenant_members          ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_members          FORCE  ROW LEVEL SECURITY;
ALTER TABLE social_accounts         ENABLE ROW LEVEL SECURITY;
ALTER TABLE social_accounts         FORCE  ROW LEVEL SECURITY;
ALTER TABLE publish_tasks           ENABLE ROW LEVEL SECURITY;
ALTER TABLE publish_tasks           FORCE  ROW LEVEL SECURITY;
ALTER TABLE outbox_events           ENABLE ROW LEVEL SECURITY;
ALTER TABLE outbox_events           FORCE  ROW LEVEL SECURITY;
ALTER TABLE idempotency_records     ENABLE ROW LEVEL SECURITY;
ALTER TABLE idempotency_records     FORCE  ROW LEVEL SECURITY;

CREATE POLICY tenant_self ON tenants
  USING (id = current_setting('app.tenant_id', true)::uuid)
  WITH CHECK (id = current_setting('app.tenant_id', true)::uuid);

CREATE POLICY tenant_scope ON tenant_members
  USING (tenant_id = current_setting('app.tenant_id', true)::uuid)
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid);

CREATE POLICY tenant_scope ON social_accounts
  USING (tenant_id = current_setting('app.tenant_id', true)::uuid)
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid);

CREATE POLICY tenant_scope ON publish_tasks
  USING (tenant_id = current_setting('app.tenant_id', true)::uuid)
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid);

CREATE POLICY tenant_scope ON outbox_events
  USING (tenant_id = current_setting('app.tenant_id', true)::uuid)
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid);

CREATE POLICY tenant_scope ON idempotency_records
  USING (tenant_id = current_setting('app.tenant_id', true)::uuid)
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid);

-- ---------------------------------------------------- 授权：应用角色最小权限
GRANT USAGE ON SCHEMA public TO yyc3_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  tenants, tenant_members, social_accounts, publish_tasks, outbox_events,
  idempotency_records, platform_quota_registry TO yyc3_app;
-- 平台配额注册表为全局表（无 tenant_id），不启用 RLS
