---
doc_id: DOC-08
file: 01-架构/08-data-architecture.md
description: 定义五存储分工、建库红线、RLS 租户隔离、核心表与 DDL 要点、状态机约束、Outbox、加密与迁移纪律
title: 数据架构与存储设计
author: YanYuCloudCube Team <admin@yanyucloud.com>
version: v1.0.0
created: 2026-06-01
updated: 2026-12-01
status: stable
owner: 数据组
upstream: [DOC-03]
downstream: [DOC-06, DOC-07, DOC-11, DOC-B]
tags: [数据架构, PostgreSQL, ClickHouse, RLS, Outbox, 加密, 迁移]
category: reference
language: zh-CN
audience: backend-developers,dba,data-engineers
complexity: advanced
---

<div align="center">

# 数据架构与存储设计

> **_YanYuCloudCube_**
> _言启象限 | 语枢未来_
> **_Words Initiate Quadrants, Language Serves as Core for Future_**
> _万象归元于云枢 | 深栈智启新纪元_
> **_All things converge in cloud pivot; Deep stacks ignite a new era of intelligence_**

| 属性         | 值 |
| ------------ | --- |
| **文档版本** | v1.0.0 |
| **发布日期** | 2026-12-01 |
| **文档性质** | 参考（Reference）：给出可直接执行的表结构、约束、验收 SQL 与迁移规则 |
| **适用范围** | 全部表结构、字段语义、RLS 策略、索引与迁移脚本；本文是表名与字段名的唯一真相源 |

</div>

---

> **一句话定位**：PostgreSQL 存「当前状态的唯一真相」，ClickHouse 存「可重算的历史趋势」，Redis 存「可从 PG 重建的加速层」，对象存储存「不可变的原始素材」，向量索引存「可重建的语义索引」。五者之间**不做分布式事务**，用 Transactional Outbox 连接。
> 本文是源文档卷三数据架构（约 1258–1490 行）与卷四后端数据库衔接（约 1490–1999 行）的工程化归并。凡卷四 DDL 与卷一 §8.1 早期表述冲突处，以卷四为准并在 §4.1 登记裁决；任何新增列必须先回 DOC-03 补决策、再改 DDL，顺序不可颠倒。

## 📋 目录

- [1. 总原则：双库分工，职责不重叠](#1-总原则双库分工职责不重叠)
- [2. 建库规范硬约束](#2-建库规范硬约束)
- [3. 多租户隔离：RLS 作为结构性防线](#3-多租户隔离rls-作为结构性防线)
- [4. 核心表清单与 DDL 要点](#4-核心表清单与-ddl-要点)
- [5. 状态机与 DB 约束](#5-状态机与-db-约束)
- [6. ClickHouse 三层建模范式](#6-clickhouse-三层建模范式)
- [7. 跨库一致性：Transactional Outbox](#7-跨库一致性transactional-outbox)
- [8. 令牌加密与密钥管理](#8-令牌加密与密钥管理)
- [9. 迁移策略与版本管理](#9-迁移策略与版本管理)
- [10. 数据生命周期与归档](#10-数据生命周期与归档)
- [11. 与代码层的契约](#11-与代码层的契约)
- [12. 上线前验收 SQL（必跑）](#12-上线前验收-sql必跑)
- [13. 验收清单](#13-验收清单)
- [14. 关联文档](#14-关联文档)
- [文档追溯信息](#文档追溯信息)

---

## 1. 总原则：双库分工，职责不重叠
### 1.1 五存储对照

| 存储 | 职责 | 不做什么 | 一致性要求 |
| --- | --- | --- | --- |
| PostgreSQL | 业务状态：租户、用户、社媒账号、发布任务、评论原始、信号、线索、知识库、Outbox——**当前状态的唯一真相** | 不承担大规模时间序列聚合；不存播放/点赞/曝光等指标列 | 强一致，提交即生效 |
| ClickHouse | 分析指标：播放、曝光、互动的时间序列——**历史趋势的查询引擎** | 不承担事务性状态写入；不承担业务主键唯一性；不存任务态/线索态 | 最终一致，分钟级可接受 |
| Redis | 分布式锁（`publish_lock:{account_id}` / `token_refresh:{account_id}`）、令牌缓存、队列索引、短期会话 | 不承担持久化真相；不存 PG 中不存在的业务状态 | 可丢弃，**必须能从 PG 重建** |
| 向量索引 | 知识库分块的语义检索（V2 起） | 不作为知识原文的存储；不作为租户隔离的唯一手段 | 可重建，从 PG 分块文本重算 |
| 对象存储 | 原始素材、拆解产物、渲染成片、导出文件 | 不作为业务状态的引用真相（指针在 PG）；不做权限判定 | 素材不可重建，必须版本化 + 跨区复制 |

**一句话铁律：任何 Redis 中的数据都必须能从 PG 重建。** 分界判据三条，命中即定：

1. **决定下一步动作的数字必须落 PG**——这条线索是否已被领取、这个任务是否已发布、这个账号是否可发布。
2. **可重算且丢几秒无影响的数字必须落 CH**——播放、曝光、点赞、分享、收藏、互动率。
3. **能由他人重建的一切都不得成为真相**——Redis 值、CH 聚合、信号表、向量索引，全部必须能从 PG 或对象存储重新生成。

校验方法：预发环境执行「清空 Redis + 删光 CH 分区」演练，业务必须仍能完成一次发布与一次线索领取；失败即说明某处把缓存当成了真相（见 §13 第 2 条）。
## 2. 建库规范硬约束
### 2.1 集群与库划分

```text
pg_cluster
├── agent_core        [V1] 业务主库：租户、账号、发布、评论、线索、知识库、outbox
├── agent_audit       [V2] 审计库：登录、令牌刷新、发布对账、越权尝试、归档数据
└── agent_test        [V1] 测试库：结构与 agent_core 同构，独立于生产
clickhouse_cluster
└── agent_analytics   [V1] 指标库：work_metrics_raw / work_metrics_daily / comment_events
```
### 2.2 六条建库红线

| # | 规则 | 依据 | 校验方法 |
| --- | --- | --- | --- |
| D1 | 主键统一 `UUID`（`gen_random_uuid()`，依赖 `pgcrypto`）；禁止自增 `bigserial` 作为对外暴露的 ID | 自增 ID 可枚举，泄露租户规模 | 迁移目录扫描：出现 `serial` / `bigserial` 即失败 |
| D2 | 所有时间列使用 `TIMESTAMPTZ`；禁止 `TIMESTAMP`（无时区） | 出海业务跨时区，无时区列是数据事故之源 | `timestamp without time zone` 列计数必须为 0（§12 第 8 条） |
| D3 | 枚举值一律 `VARCHAR + CHECK`；禁止 PG 原生 `ENUM` | `ALTER TYPE ADD VALUE` 在事务与回滚中有历史坑 | 扫描 `CREATE TYPE ... AS ENUM`，出现即失败 |
| D4 | 禁用 `ON DELETE CASCADE`；`REFERENCES` 仅作文档性声明，跨表清理由应用层编排 | 一次误删沿级联拖垮整租户数据 | `pg_constraint WHERE confdeltype = 'c'` 结果为空（§12 第 6 条） |
| D5 | 生产大表建索引必须 `CONCURRENTLY`（事务外单独执行） | 常规 `CREATE INDEX` 阻塞写入 | 迁移脚本扫描：生产迁移出现非 `CONCURRENTLY` 的建索引即失败 |
| D6 | 迁移不得包含业务数据修复；数据回填必须是独立脚本 | schema 迁移要可重复执行，回填往往不可重复 | 迁移目录不出现批量 `INSERT INTO ... SELECT` 回填 |

## 3. 多租户隔离：RLS 作为结构性防线
### 3.1 采用模型与策略模板

共享 Schema + 行级安全（RLS）：应用层遗漏 `WHERE tenant_id` 时，数据库层仍拒绝跨租户读取，把「一个忘记的过滤条件」从数据泄露降级为空结果集。每张含 `tenant_id` 的业务表执行同一模板，禁止逐表手写变体。

```text
ALTER TABLE {table} ENABLE ROW LEVEL SECURITY;
ALTER TABLE {table} FORCE ROW LEVEL SECURITY;          -- 表 owner 也受约束
CREATE POLICY tenant_isolation ON {table}
    USING (tenant_id = current_setting('app.tenant_id', true)::uuid)
    WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid);
```
### 3.2 四条工程红线

| # | 红线 | 违反后果 | 校验方法 |
| --- | --- | --- | --- |
| R1 | `current_setting` 第二参数**必须为 `true`**（缺失时返回 NULL 而非报错），策略遇 NULL 自动拒绝 | 未设租户的连接会报错，或被上层捕获后降级为无过滤 | 策略模板扫描：出现单参数 `current_setting` 形式即失败 |
| R2 | **必须开启 `FORCE ROW LEVEL SECURITY`** | 表 owner（通常是迁移账号）不受策略约束，测试环境误判「RLS 生效了」 | `pg_class.relforcerowsecurity` 必须为 true（§12 第 2 条） |
| R3 | 应用连接**必须是非超级用户** | 超级用户绕过 RLS，等于 RLS 完全失效 | `usesuper` 与 `usebypassrls` 必须均为 false（§12 第 3 条） |
| R4 | 连接池**优先 transaction 模式**（PgBouncer）；会话开始 `SET LOCAL app.tenant_id`，结束 `RESET` | session 模式下连接复用残留租户上下文，造成跨租户读 | 池配置审查 + `RESET` 有单测 |

RLS 不能替代网关验证：它只保证「`tenant_id` 被正确设置后不越界读取」，不保证「`tenant_id` 本身可信」。可信性由边缘网关编译（DOC-03 §2.2、DOC-07 §1.2）。
### 3.3 冗余 `tenant_id` 与向量检索顺序

`knowledge_chunks` 必须冗余 `tenant_id`，即使能通过 `kb_id` JOIN 推导——RLS 策略禁止依赖 JOIN 推导租户，性能与策略复杂度都不允许。向量检索必须租户过滤在前、向量排序在后：

```text
SELECT id, content FROM knowledge_chunks
 WHERE tenant_id = current_setting('app.tenant_id', true)::uuid
   AND kb_id = $1
 ORDER BY embedding <=> $2 LIMIT 20;
```
禁止先 `ORDER BY embedding <=> $2` 再在外层过滤租户——那会让其他租户的分块进入候选集，既慢又存在泄露路径。
## 4. 核心表清单与 DDL 要点
### 4.1 来源冲突裁决

源文档卷一 §8.1 与卷四 §三对同一批表给出两套 DDL，不能同时成立。本文裁决如下（同步登记 DOC-B ADR）：

| 冲突点 | 卷一 §8.1 | 卷四 §三 | 裁决 | 理由 |
| --- | --- | --- | --- | --- |
| 用户与租户关系 | `users.tenant_id` 直挂租户 | `tenant_members` 成员表 | **卷四** | 单用户可属多租户；网关「主体 → 权威租户目录」每次请求必经的查询只能落在成员表 |
| 评论模型 | `comments` 单表含 `sentiment` | `comments_raw`（不可变）+ `comment_signals`（可重建） | **卷四** | 模型迭代需回放原始评论，单表无法保留历史判定 |
| 指纹字段名 | `device_fingerprint_hash` | `fingerprint_hash` | **卷四** | 与令牌加密 AAD 绑定字段名统一，避免同名不同义 |
| 发布标识 | `publish_id` | `platform_ref` + `platform_post_id` | **卷四** | `platform_ref` 对三平台统一命名（TikTok `publish_id` / YouTube `video_id`） |
| 任务状态枚举 | 四态 | 上列 + `cancelled` | **卷四** | 用户主动取消是真实需求，缺该态会导致靠删除行表达取消 |

### 4.2 租户与用户域 `[V1]`

| 表 | 必须存在的列 | 约束 | 索引 |
| --- | --- | --- | --- |
| `tenants` | `id` `slug` `name` `plan` `status` `created_at` | `slug` UNIQUE；`plan` CHECK(free/pro/enterprise)；`status` CHECK(active/suspended/closed) | `slug` 唯一索引（网关子域名路由用） |
| `users` | `id` `email` `password_hash` `status` `created_at` | `email` UNIQUE；`password_hash` 允许 NULL（外部 SSO） | `email` 唯一索引 |
| `tenant_members` | `tenant_id` `user_id` `role` | 主键 `(tenant_id, user_id)`；`role` CHECK(owner/admin/member/viewer) | 主键外**必须**加 `(user_id)` 索引 |

`tenant_members(user_id)` 索引不是可选优化：网关每次请求执行 `SELECT tenant_id FROM tenant_members WHERE user_id = $1`，主键最左前缀是 `tenant_id`，无法支撑该查询。
### 4.3 社媒账号域 `[V1 建表 / V2 启用隔离字段]`

| 列组 | 必须存在的列与约束 |
| --- | --- |
| 标识 | `id` `tenant_id` `platform`（CHECK tiktok/youtube/instagram） `platform_user_id` `username` `avatar_url` `group_name`（核心账号/增长实验组/内容矩阵组） |
| 状态 | `status` CHECK(active/expired/revoked/reauthorization_required)；`last_health_check_at` `created_at` `updated_at` |
| 令牌 | `access_token_enc` `refresh_token_enc` `token_expires_at` `refresh_expires_at`；`token_version INTEGER NOT NULL DEFAULT 0`（单飞乐观锁） |
| 环境模板 | `proxy_region` `timezone` `fingerprint_hash` `proxy_endpoint_enc`——**V1 建列（允许 NULL），V2 启用联动约束**（DOC-03 §7.2 纠正二） |
| 配额 | `daily_publish_count`（滚动计数辅助值，权威值在 Redis） |

约束与索引：`UNIQUE (tenant_id, platform, platform_user_id)`；`idx_social_accounts_refresh_due ON (token_expires_at) WHERE status = 'active'`（刷新调度器专用部分索引）；`idx_social_accounts_tenant ON (tenant_id, platform, status)`。单飞刷新必须是带版本条件的更新：

```text
UPDATE social_accounts SET refresh_token_enc = $1, token_version = token_version + 1
 WHERE id = $2 AND token_version = $3;
```
影响行数为 0 即表示并发刷新，当前 Worker 必须放弃写入并重读存储，不得覆盖。
### 4.4 发布任务域 `[V1]`（代表性 DDL）

```text
CREATE TABLE publish_tasks (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id        UUID NOT NULL REFERENCES tenants(id),
    account_id       UUID NOT NULL REFERENCES social_accounts(id),
    platform         VARCHAR(32) NOT NULL,
    content_type     VARCHAR(16) NOT NULL CHECK (content_type IN ('video','image','text')),
    status           VARCHAR(32) NOT NULL DEFAULT 'pending'
                     CHECK (status IN ('pending','processing','published','failed','cancelled')),
    platform_ref     VARCHAR(128),   -- TikTok publish_id / YouTube video_id，只写一次
    platform_post_id VARCHAR(128),   -- 审核通过后才有
    idempotency_key  VARCHAR(128) NOT NULL,   -- 全链路幂等键（按 DOC-00 追溯表补齐）
    -- 另有 media_urls / fail_code / fail_reason / retryable / scheduled_at / started_at / finished_at / description 列，此处从略
    poll_attempts    SMALLINT NOT NULL DEFAULT 0,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (idempotency_key)
);
CREATE INDEX idx_publish_tasks_account_active ON publish_tasks (account_id, created_at DESC)
    WHERE status IN ('pending','processing');
CREATE INDEX idx_publish_tasks_scheduled ON publish_tasks (scheduled_at)
    WHERE status = 'pending' AND scheduled_at IS NOT NULL;
```
三点必须写进代码评审清单：`idempotency_key` 唯一索引是「重复提交不产生二次渲染」的数据库侧保证；`poll_attempts` 是「轮询超时不重提」铁律的落地列，超阈值置 `fail_code = poll_timeout` 且**不得清空 `platform_ref`**；账号级串行由 Redis 锁 `publish_lock:{account_id}` 与该部分索引共同支撑。
### 4.5 评论与信号域 `[V1 建表 / V2 启用信号逻辑]`

| 表 | 必须存在的列 | 约束与索引 |
| --- | --- | --- |
| `comments_raw`（不可变、仅追加） | `id` `tenant_id` `account_id` `platform` `platform_comment_id` `platform_post_id` `author_name` `author_platform_id` `content` `raw_payload` `fetched_at` | `UNIQUE (platform, platform_comment_id)` 即去重键；V2 按 `fetched_at` RANGE 分区 |
| `comment_signals`（可重建） | `comment_id`(PK) `tenant_id` `signal_type` `sentiment` `confidence` `entities` `negation_flag` `sarcasm_flag` `suggested_action` `decay_lambda` `triage_model_ver` `processed_at` | `comment_id` 引用 `comments_raw(id)`；`sentiment` CHECK 四值；`confidence` CHECK 0–1；`decay_lambda` 默认 0.150；`idx_comment_signals_intent ON (tenant_id, sentiment, confidence DESC) WHERE sentiment IN ('high_intent','medium_intent')` |

`triage_model_ver` 是「原始与信号分离」的价值兑现：模型升级后按版本重跑 `comments_raw` 生成新 signals，对比新旧线索精度再决定切换。没有这一列，模型迭代是黑盒。
### 4.6 线索域 `[V1 建表 / V2 启用]`

| 列组 | 必须存在的列与约束 |
| --- | --- |
| 来源 | `id` `tenant_id` `source_comment_id`（引用 `comments_raw(id)`） `platform` `username` |
| 评分 | `intent_level` CHECK(high/medium/low)；`score NUMERIC(5,2)`——衰减后的**有效分**，不是模型原分 |
| 流转 | `status` CHECK(unhandled/assigned/contacted/converted/rejected/closed)；`assigned_to` `last_contacted_at` `cooldown_until` |
| 反馈 | `reject_reason`（拒绝理由 → 反馈回路输入）；`created_at` |

索引两条缺一不可：`idx_leads_actionable ON (tenant_id, status, score DESC) WHERE status IN ('unhandled','assigned')`；`idx_leads_cooldown ON (tenant_id, cooldown_until) WHERE status = 'contacted'`。
### 4.7 知识库域 `[V2]`

| 表 | 必须存在的列 | 约束与索引 |
| --- | --- | --- |
| `knowledge_bases` | `id` `tenant_id` `name` `status` `created_at` | `status` CHECK(active/disabled) |
| `knowledge_chunks` | `id` `kb_id` `tenant_id` `content` `embedding` `metadata` `created_at` | `tenant_id` **冗余且必填**（RLS 必需）；`hnsw (embedding vector_cosine_ops)` |

`CREATE EXTENSION IF NOT EXISTS vector` 必须在 V2 迁移中显式声明。向量规模未达亿级前不引入独立向量库，与 §1.1 一致：向量库只是可重建的语义索引，不是第二个真相源；日后迁出须先登记 DOC-B ADR。
### 4.8 Outbox `[V1]`

| 列 | 约束与说明 |
| --- | --- |
| `id` | UUID 主键，同时是下游去重键 |
| `tenant_id` | NOT NULL，用于按租户消费与审计 |
| `aggregate_type` / `aggregate_id` | `publish_task` / `comment` / `lead` |
| `event_type` | `task.published` / `comment.fetched` / `lead.created`，点分命名 |
| `payload` / `created_at` / `published_at` | `payload` JSONB NOT NULL；`published_at IS NULL` 表示待投递 |

索引：`idx_outbox_unpublished ON (created_at) WHERE published_at IS NULL`。这是 Relay 的唯一扫描入口，禁止对全表无索引扫描。
### 4.9 他域归属表与 V3 预留表

下列标识符在其他文档中被引用，但**DDL 不归本文所有**或**尚未到建表版本**。本表的作用是消除"文档提到了某张表，却没人负责它的 DDL"这类悬空：每行必须指明归属文档与版本，否则视为文档缺陷。

| 名称 | 类型 | 归属（DDL 真相源） | 版本 | 必须存在的列 / 约束 |
| --- | --- | --- | --- | --- |
| `platform_quota_registry` | PG 表（全局，无 `tenant_id`） | **DOC-09 §3** | V1 | `platform`、`quota_key`、`quota_value`、`unit`、`source_url`、`verified_at`、`effective_from`、`effective_to`；`(platform, quota_key, effective_from)` 唯一 |
| `async_jobs` | PG 表（租户域） | 本文 V1 建表，状态机见 DOC-11 §5 | V1 | `id`、`tenant_id`、`job_type`、`status`（六值：`QUEUED/RUNNING/SUCCEEDED/FAILED/TIMEOUT/UNKNOWN`）、`idempotency_key`、`owner_worker`、`attempts`、`heartbeat_at`；`(tenant_id, idempotency_key)` 唯一 |
| `agent_decisions` | PG 表（Agent 决策轨迹） | 本文 V2 建表，字段与回放口径见 DOC-15 §8.2 | V2 | `id`、`tenant_id`、`trace_id`、`task_id`、`role`、`step`、`decision`、`evidence`、`tool_calls`、`created_at`；`(tenant_id, trace_id)` 索引 |
| `video_job_ledger` | PG 表（成本账本） | 本文 V3 建表，写入时机见 DOC-10 §10 | V3 | `id`、`tenant_id`、`job_id`、`scene_id`、`stage`、`cost_kind`（免费/付费）、`estimated_cost`、`actual_cost`、`currency`、`created_at`；**先写后跑**，无账本不执行 |
| `publish:*` / `render:gpu` / `token:refresh` | **Redis 队列键，不是表** | DOC-11 §5.1 | V1 | 命名与拆分原则见 DOC-11；禁止在 `publish_tasks` 上另建"队列状态"列 |
| `work_metrics_raw` / `work_metrics_daily` | ClickHouse 表 | 本文 §6 | V1 | 见 §6.1；DOC-01 简写为"作品指标"时须指向本节 |

**校验方法**：CI 扫描全库反引号标识符，凡是形似表名（`[a-z_]{4,}` 且含下划线）且既不在本文 §4 表清单、也不在本表 §4.9 的，判为文档缺陷。脚本见 `scripts/check-docs.mjs --refs`。

## 5. 状态机与 DB 约束
### 5.1 `publish_tasks` 五态

```mermaid
stateDiagram-v2
    [*] --> pending
    pending --> processing: Worker 领取并调用平台 init
    pending --> cancelled: 用户取消
    pending --> failed: 前置校验失败（不可重试）
    processing --> published: platform_post_id 落地
    processing --> failed: classify_error 判定不可重试
    processing --> failed: poll_attempts 超阈值（fail_code=poll_timeout）
    failed --> processing: 仅 retryable=true 且未超重试上限
    published --> [*]
    cancelled --> [*]
```
### 5.2 迁移合法性矩阵

| 当前 \ 目标 | pending | processing | published | failed | cancelled |
| --- | --- | --- | --- | --- | --- |
| pending | — | 允许 | **禁止**（必须经 processing） | 允许 | 允许 |
| processing | **禁止**（禁止回退重提） | — | 允许 | 允许 | 允许 |
| published | 禁止 | 禁止 | — | 禁止 | 禁止 |
| failed | 禁止 | 仅 `retryable=true` | 允许（重试后成功） | — | 允许 |
| cancelled | 禁止 | 禁止 | 禁止 | 禁止 | — |

### 5.3 其他状态机

| 表 | 状态集 | 终态与关键禁止 |
| --- | --- | --- |
| `social_accounts.status` | active / expired / revoked / reauthorization_required | `revoked` 为业务终态；禁止自动回到 `active`，只能由新的 OAuth 回调或管理员显式重置 |
| `leads.status` | unhandled / assigned / contacted / converted / rejected / closed | `converted` / `closed`；禁止 `converted` 回退到 `contacted`；`rejected` 后 90 天内禁止重新入池 |

### 5.4 DB 层与应用层双重把关

DB 层用 CHECK 与触发器拦住「结构性非法跃迁」，应用层负责「业务语义非法跃迁」；两层职责不可合并，也不可只留一层。

```text
CREATE OR REPLACE FUNCTION check_publish_transition() RETURNS TRIGGER AS $$
BEGIN
    IF OLD.status IN ('published','cancelled') THEN
        RAISE EXCEPTION 'terminal state % cannot transition', OLD.status;
    END IF;
    IF OLD.status = 'pending' AND NEW.status = 'published' THEN
        RAISE EXCEPTION 'cannot jump pending -> published, must pass processing';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER trg_publish_transition BEFORE UPDATE ON publish_tasks
    FOR EACH ROW EXECUTE FUNCTION check_publish_transition();
```

每个状态机必须同时具备四项：DB CHECK 枚举约束、DB 触发器终态保护、应用层状态机对象、覆盖全部非法跃迁的单测。缺任一项，该表不得进入 V1。
## 6. ClickHouse 三层建模范式
### 6.1 三层结构

| 层 | 表 | 引擎与关键子句 | 数据源 | 用途 |
| --- | --- | --- | --- | --- |
| 第一层 明细 | `work_metrics_raw` | `ReplacingMergeTree`；`PARTITION BY toYYYYMM(stat_date)`；`ORDER BY (tenant_id, platform, account_id, work_id, stat_date)` | 定时采集任务调用平台 API | 可追溯明细与重算来源 |
| 第二层 预聚合 | `work_metrics_daily` + `work_metrics_daily_mv` | `SummingMergeTree`；`ORDER BY (tenant_id, platform, stat_date)` | 物化视图在**插入时触发** | 看板加速，禁止扫明细 |
| 第三层 语义 | 转化漏斗（评论 → 高意向 → 线索 → 已触达 → 已转化） | 查询期 `windowFunnel` 或日粒度漏斗表 | **Outbox 事件流**，不是平台 API | 获客闭环度量 |

物化视图在插入时触发而非按调度运行，这是它与传统 ETL 的核心区别：`work_metrics_daily_mv` 一建好，之后每次 `work_metrics_raw` 插入都自动落入预聚合表。CH 禁止出现业务状态列，PG 禁止出现指标列；第三层漏斗的数据源是业务服务的 Outbox 事件，混用会导致漏斗口径与业务状态不一致。
### 6.2 三个必须避开的坑

| # | 坑 | 正确做法 | 校验方法 |
| --- | --- | --- | --- |
| K1 | 把去重用户数当普通 `UInt64` 求和 | UV 类指标必须用 `uniqCombinedState` 作中间态列，查询时 `uniqCombinedMerge` 合并 | 建表语句扫描：UV 相关列出现 `UInt64` 即失败 |
| K2 | 期望 `SummingMergeTree` 对 `ORDER BY` 列也求和 | 只有非 `ORDER BY` 的数值列自动求和；维度列不得放入被求和位置 | 插入两条测试数据触发合并，比对聚合结果 |
| K3 | 看板查询直接扫 `work_metrics_raw` 并加 `FINAL` | 明细层仅用于重算与审计，看板一律查 `work_metrics_daily` | 抓取看板 SQL，命中 `work_metrics_raw` 即失败 |

`ReplacingMergeTree` 处理「同一作品同一天被重复采集」：后台合并保留最后写入的行。看板容忍轻微过时时可不加 `FINAL`，需要精确去重时再加；禁止在常规查询路径上无条件 `FINAL`。
## 7. 跨库一致性：Transactional Outbox

```mermaid
sequenceDiagram
    participant S as 业务服务
    participant PG as PostgreSQL
    participant R as Outbox Relay
    participant K as Kafka
    participant C as 消费方（CH / Agent / 通知）
    S->>PG: BEGIN
    S->>PG: 写业务表 + 写 outbox_events（含 tenant_id / aggregate_id）
    S->>PG: COMMIT
    R->>PG: SELECT ... WHERE published_at IS NULL LIMIT n
    R->>K: 投递事件（event id 即去重键）
    R->>PG: UPDATE published_at = now()（幂等）
    K->>C: 消费并按去重键去重
```

不使用分布式事务。Outbox 保证「业务状态变更」与「事件发出」的原子性——不存在 PG 中状态已变但 Kafka 中无事件的窗口。
### 7.1 去重键与幂等

| 环节 | 幂等保证 | 校验方法 |
| --- | --- | --- |
| 事件投递 | 消费端以 `outbox_events.id` 为去重键，重复投递被消化 | 注入重复投递，处理后业务表无重复行 |
| Relay 标记已发 | `UPDATE ... SET published_at = now() WHERE id = $1 AND published_at IS NULL` | 两个 Relay 实例并发处理同一行，`published_at` 只被写一次 |
| 消费端处理 | 处理逻辑必须可重放（upsert 语义，非 insert-only） | 同一事件重放 10 次，结果一致 |
| 积压观测 | `count(*) WHERE published_at IS NULL` 与最老事件年龄 | 积压超 5 分钟触发告警（规则见 DOC-11 §7） |

### 7.2 唯一的例外：令牌刷新不走 Outbox

令牌刷新 Worker 是**同步写 PG、持锁完成**的路径，不经过 Outbox。理由：refresh token 轮换的正确性依赖写入顺序的严格性（先持久化新 refresh token，再使用新 access token），异步投递无法保证这一顺序；进程崩溃导致轮换后的 refresh token 丢失会使账号 brick。校验方法：代码扫描令牌刷新模块，若引用事件发布或 Outbox 写入，即判定架构违规。
## 8. 令牌加密与密钥管理

| 项 | 规定 |
| --- | --- |
| 算法 | ChaCha20-Poly1305（AEAD） |
| 密钥来源 | KMS 或环境变量，**绝不入库** |
| AAD（附加认证数据） | `account_id || fingerprint_hash` |
| 覆盖列 | `access_token_enc` / `refresh_token_enc` / `proxy_endpoint_enc` |
| 密文格式 | `v{n}:{nonce}:{ciphertext}`，解密按 `v{n}` 路由到对应密钥版本 |

AAD 绑定 `account_id || fingerprint_hash` 有两个作用：密文被复制到另一行时解密失败，防止数据库内部的密文搬运攻击；把令牌与账号环境模板绑死，指纹变化即失效。密钥轮换新增版本、保留旧版本解密能力，存量密文后台逐行重加密，禁止一次性全表重写（会长时间锁表）。

五条禁止：①业务代码禁止直接拼接密文 SQL，应用层加解密函数是唯一入口；②禁止明文令牌落库，含临时表、审计表、日志表；③禁止日志、异常栈、追踪属性出现令牌明文；④禁止把 `fingerprint_hash` 直接置空后再解密（AAD 不匹配），指纹变更必须走重新授权；⑤禁止在令牌刷新事务中夹带发布任务写入。

校验方法：预发环境抓包扫描 + 日志采样 + 数据库正则扫描三路并行，任一路命中明文令牌模式即阻断上线。
## 9. 迁移策略与版本管理

采用 golang-migrate 或 Flyway 的前后向可执行迁移，`.up.sql` 与 `.down.sql` 成对出现，`.down.sql` 必须在测试库实际执行过一次：

```text
migrations/
├── 000001_init_tenants.up.sql        / 000001_init_tenants.down.sql
├── 000002_social_accounts.up.sql     -- 含 V2 预留三列 / .down.sql
└── ...（后续迁移成对追加）
```

### 9.1 五条迁移纪律

| # | 纪律 | 说明 | 校验方法 |
| --- | --- | --- | --- |
| M1 | 迁移不包含业务数据修复 | 数据回填单独脚本，不混在 schema 迁移里 | 迁移目录扫描回填语句 |
| M2 | 破坏性变更三步走 | 加新列（可空）→ 双写 + 回填 → 删除旧列。**禁止**一步 `RENAME` | 迁移评审：出现单步 `RENAME COLUMN` 即拒绝 |
| M3 | V2 预留字段在 V1 迁移中建好 | `proxy_region` 等允许 NULL，避免 V2 时对核心表加锁 | V1 迁移包含三列；`information_schema` 查询命中 |
| M4 | 索引创建用 `CONCURRENTLY` | 生产大表加索引不阻塞写入（事务外单独执行） | 迁移脚本扫描 |
| M5 | 迁移在 CI 中对生产快照副本试跑 | 百万行级数据上的 DDL 耗时与锁行为必须提前验证 | CI 存在快照试跑步骤与耗时报告 |

### 9.2 不可逆迁移必须显式声明

`DROP COLUMN` 类迁移的 down 文件**不得**假装可以回滚，必须写为显性失败，把「以为能回滚」的隐性风险转成可评审的标记：

```text
DO $$ BEGIN RAISE EXCEPTION 'irreversible: column dropped, restore from backup'; END $$;
```

评审时看到 down 文件中的 `RAISE EXCEPTION`，即表示该迁移需要备份留存并在变更单上单独标注。
### 9.3 种子数据

V1 种子数据仅包含 `tenants` 的演示租户与 `tenant_members` 的演示用户，**不包含任何社媒账号令牌**——真实令牌只能通过 OAuth 流程生成。校验方法：种子脚本正则扫描，命中令牌字段即失败。
## 10. 数据生命周期与归档

| 数据 | 保留策略 | 执行方式 | 责任人 |
| --- | --- | --- | --- |
| `comments_raw` | 24 个月 | V2 改造为 `PARTITION BY RANGE (fetched_at)`，过期分区 `DROP` | 数据组 |
| `comment_signals` | 随源评论 | 随分区删除，不单独保留 | 数据组 |
| `leads`（已关闭） | 36 个月 | 归档到 `agent_audit` 后删除 | 数据组 |
| `outbox_events`（已投递） | 30 天 | 每日清理任务 | 后端 |
| CH `work_metrics_raw` | 25 个月 | TTL 表达式 `TTL stat_date + INTERVAL 25 MONTH` | 数据组 |
| 令牌明文 | 永不落库 | 仅内存中解密使用 | 账号与授权域 |
| 对象存储素材 | 作品生命周期 + 30 天缓冲 | 版本化 + 生命周期规则，删除前校验引用 | 后端 |

归档前必须导出校验和（行数 + 关键列哈希），归档后与源库比对；不一致即判定归档脚本缺陷，立即停止删除并回滚。校验和写入归档清单文件并与数据同版本保存，比对脚本进定时任务，失败告警到数据组：

```text
SELECT count(*), md5(string_agg(id::text, ',' ORDER BY id)) FROM leads WHERE status = 'closed';
```

## 11. 与代码层的契约
### 11.1 仓储层强制携带 `tenantID`

```text
type PublishTaskRepo interface {
    Create(ctx context.Context, tenantID uuid.UUID, task *PublishTask) error
    GetByID(ctx context.Context, tenantID, taskID uuid.UUID) (*PublishTask, error)
    ListActiveByAccount(ctx context.Context, tenantID, accountID uuid.UUID) ([]*PublishTask, error)
}
```

理由：RLS 是最后一道防线，不是唯一防线。显式传参让越权在 code review 阶段可见，并为未来「单库多 schema」迁移保留灵活性。校验方法：CI 扫描仓储层导出方法签名，缺少 `tenantID` 参数即失败。
### 11.2 事务边界

| 事务 | 范围 | 能否与其他事务合并 | 原因 |
| --- | --- | --- | --- |
| 业务写入 | 业务表 + `outbox_events`，同一个 `WithTx(ctx, fn)` 内 | 内部不可拆 | 保证状态与事件的原子性；`outbox.Record()` 必须在事务内调用 |
| 令牌刷新 | 仅 `social_accounts` 令牌列 + `token_version` | **必须独立** | 刷新失败不能回滚已创建的任务 |
| 评论信号写入 | 仅 `comment_signals` | **必须独立且晚于原始评论** | 信号写入失败可重试，不影响原始评论留存 |

校验方法：`WithTx` 调用点审查 + 单测断言「令牌刷新失败时已创建任务仍存在」。
## 12. 上线前验收 SQL（必跑）

```sql
-- 1 RLS 生效：模拟未设置租户的连接，期望 0
SELECT set_config('app.tenant_id', '', true);
SELECT count(*) FROM social_accounts;
-- 2 RLS 启用与强制状态，期望空
SELECT relname, relrowsecurity, relforcerowsecurity FROM pg_class
 WHERE relnamespace = 'public'::regnamespace AND relkind = 'r'
   AND (relrowsecurity IS FALSE OR relforcerowsecurity IS FALSE);
-- 3 应用账号必须非超级用户，期望 usesuper = usebypassrls = false
SELECT rolname, usesuper, usebypassrls FROM pg_roles WHERE rolname = current_user;
-- 4 状态机：跳过 processing 直接 published，期望 ERROR cannot jump pending -> published
UPDATE publish_tasks SET status = 'published' WHERE status = 'pending';
-- 5 跨租户越权：设置租户 A 查租户 B，期望 0
SELECT set_config('app.tenant_id', '{tenant_A}', true);
SELECT count(*) FROM publish_tasks WHERE tenant_id = '{tenant_B}';
-- 6 级联删除红线，期望空
SELECT conname, conrelid::regclass FROM pg_constraint WHERE contype = 'f' AND confdeltype = 'c';
-- 7 缺少 tenant_id 的业务表，期望空
SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
 WHERE n.nspname = 'public' AND c.relkind = 'r'
   AND NOT EXISTS (SELECT 1 FROM information_schema.columns col
                    WHERE col.table_name = c.relname AND col.column_name = 'tenant_id')
   AND c.relname NOT IN ('tenants','users','schema_migrations');
-- 8 无时区时间列，期望空
SELECT table_name, column_name FROM information_schema.columns
 WHERE table_schema = 'public' AND data_type = 'timestamp without time zone';
-- 9 幂等：同一 platform_comment_id 重复插入，第二次期望 UNIQUE violation 且应用层静默忽略
-- 10 部分索引有效性：期望走 idx_publish_tasks_account_active
EXPLAIN SELECT * FROM publish_tasks WHERE account_id = '{x}' AND status IN ('pending','processing');
```

另有两项非 SQL 验收：**令牌单飞并发测试**（两个 Worker 同时刷新同一账号，最终只有一次网络调用成功、`token_version` 恰好 +1、无 `invalid_grant` 导致的 revoked）与 **Outbox 积压观测**（注入事件后停掉 Relay，积压告警须在 5 分钟内触发）。
## 13. 验收清单

- [ ] §1.1 五存储职责无重叠，没有一方承担了两方的职责
- [ ] 「清空 Redis + 删光 CH 分区」演练通过，业务仍能完成一次发布与一次线索领取
- [ ] 建库六条红线 D1–D6 全部进 CI 静态扫描，扫描结果为空
- [ ] 所有含 `tenant_id` 的表都 `ENABLE` 且 `FORCE ROW LEVEL SECURITY`（§12 第 2 条为空）
- [ ] RLS 策略统一使用 `current_setting` 双参数形式，无单参数变体
- [ ] 应用连接为非超级用户且无 `bypassrls`（§12 第 3 条）
- [ ] PgBouncer 使用 transaction 模式；session 模式下的 `RESET` 已实现并有单测
- [ ] 七个域的库表全部存在且带 `tenant_id`（§12 第 7 条为空）
- [ ] `tenant_members(user_id)` 索引存在，网关租户目录查询 `EXPLAIN` 走索引
- [ ] `social_accounts` 含 `proxy_region` / `timezone` / `fingerprint_hash` 三列（V1 预留）
- [ ] `publish_tasks` 含 `idempotency_key` 唯一索引，重复提交不产生二次渲染
- [ ] `poll_timeout` 分支不清空 `platform_ref` 并转人工队列（单测覆盖）
- [ ] 状态机具备 DB CHECK + DB 触发器 + 应用层状态机 + 非法跃迁单测四项
- [ ] CH 的 UV 列使用 `uniqCombinedState`，看板查询不扫 `work_metrics_raw`
- [ ] Outbox 与业务表同事务写入；Relay 的 `published_at` 更新幂等；积压告警已配置
- [ ] 令牌刷新路径不经过 Outbox 且为独立事务（代码扫描 + 单测）
- [ ] 加密：AAD 为 `account_id || fingerprint_hash`，密文格式 `v{n}:{nonce}:{ciphertext}`，抓包/日志/DB 三路明文扫描为空
- [ ] 迁移成对存在且 `.down.sql` 在测试库执行过；不可逆迁移 down 显式 `RAISE EXCEPTION`
- [ ] 迁移已在 CI 对生产快照副本试跑，DDL 耗时与锁行为有报告
- [ ] 保留期任务实测生效（`comments_raw` 24 月 / `leads` 36 月 / outbox 30 天 / CH TTL 25 月）
- [ ] 归档校验和比对脚本已进定时任务，失败会告警
- [ ] §12 十条 SQL 全部执行通过，结果与期望注释一致
## 14. 关联文档

| 文档 | 关联点 |
| --- | --- |
| DOC-03 | 上游：五存储职责、PG/CH 分界、域边界由本文落为 DDL 与约束；本文「不做分布式事务」的结论来自 DOC-03 §4 |
| DOC-06 | 下游：功能链路中的状态机跃迁、幂等键语义、令牌刷新顺序以本文 §5、§7.2、§8 为准 |
| DOC-07 | 下游：路由的租户上下文编译必须在进入服务前完成 `SET LOCAL app.tenant_id`；`/internal/*` 令牌取用契约对应 §3.2 R4 |
| DOC-09 | 相关：配额计数 `daily_publish_count` 与适配器错误码 `fail_code` 取值登记于本文与 DOC-09 配额注册表 |
| DOC-11 | 下游：§12 验收 SQL、Outbox 积压告警、保留期任务、备份与重建演练纳入运维手册 |
| DOC-B | 下游：§4.1 的四处来源冲突裁决、`idempotency_key` 补齐、不可逆迁移声明均需登记 ADR |

---

## 文档追溯信息

| 属性     | 值 |
| -------- | --- |
| 文档版本 | v1.0.0 |
| 创建日期 | 2026-06-01 |
| 更新日期 | 2026-12-01 |
| 文档状态 | stable |
| 维护团队 | YanYuCloudCube Team |
| 关联文档 | DOC-03、DOC-06、DOC-07、DOC-09、DOC-11、DOC-B |

---

<div align="center">

> 「**_YanYuCloudCube_**」言启象限 | 语枢未来
> 「**_Words Initiate Quadrants, Language Serves as Core for the Future_**」
> 「**_All things converge in cloud pivot; Deep stacks ignite a new era of intelligence_**」

**© 2025-2026 YYC³ Team. All Rights Reserved.**

</div>
