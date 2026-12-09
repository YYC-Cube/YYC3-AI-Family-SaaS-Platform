---
doc_id: DOC-04
file: 01-架构/04-tech-stack.md
description: 定义复用 / 借鉴 / 自研三层选型规则、技术栈总表、分层骨架与黑名单，并给出可直接落地的工程骨架
title: 技术栈框架核心（复用 / 借鉴 / 自研）
author: YanYuCloudCube Team <admin@yanyucloud.com>
version: v1.0.0
created: 2026-06-01
updated: 2026-12-01
status: stable
owner: 架构组
upstream: [DOC-03, DOC-05]
downstream: [DOC-06, DOC-07, DOC-08, DOC-10, DOC-13]
tags: [技术栈, 框架核心, 选型, 分层, 复用]
category: reference
language: zh-CN
audience: architects,backend-developers,frontend-developers
complexity: intermediate
---

<div align="center">

# 技术栈框架核心（复用 / 借鉴 / 自研）

> **_YanYuCloudCube_**
> _言启象限 | 语枢未来_
> **_Words Initiate Quadrants, Language Serves as Core for Future_**
> _万象归元于云枢 | 深栈智启新纪元_
> **_All things converge in cloud pivot; Deep stacks ignite a new era of intelligence_**

| 属性         | 值 |
| ------------ | --- |
| **文档版本** | v1.0.0 |
| **发布日期** | 2026-12-01 |
| **文档性质** | 参考（Reference）：给出可逐条核对的选型判据、栈组件、版本与许可证基线 |
| **适用范围** | 全部技术依赖声明、版本基线、目录骨架与依赖 lint 规则；语言、框架、云厂商与模型供应商的裁决权在本文 |

</div>

---

> 本文不是"技术名词清单"，而是**一套选型决策规则 + 一张可执行的落地骨架**。读完它，一个新加入的工程师应当能在 30 分钟内搭出与团队完全一致的项目骨架，并知道每个目录为什么存在、每个抽象为什么这么切。

---

## 📋 目录

- [1. 选型三原则](#1-选型三原则)
- [2. 技术栈总表](#2-技术栈总表)
- [3. 框架核心：分层与依赖规则](#3-框架核心分层与依赖规则)
- [4. 分层技术细节](#4-分层技术细节)
- [5. 脚手架与工程骨架](#5-脚手架与工程骨架)
- [6. 明确不选的技术（黑名单）](#6-明确不选的技术黑名单)
- [7. 验收清单](#7-验收清单)
- [8. 关联文档](#8-关联文档)
- [文档追溯信息](#文档追溯信息)

---

## 1. 选型三原则

### 1.1 三层决策规则

任何一个技术点，必须先回答"它落在哪一层"，再谈选什么：

| 层级 | 判据 | 默认动作 | 本项目适用对象 |
| --- | --- | --- | --- |
| **L-Reuse 复用** | 开源项目已把问题解决到生产级，且许可证允许直接依赖 | 直接作为依赖引入，禁止 fork 后魔改 | 队列、ORM、UI 组件库、OLAP、RAG 运行时、工作流引擎 |
| **L-Borrow 借鉴** | 开源项目解决了同类问题，但许可证不允许闭源商用，或场景差异过大 | 只借鉴**架构抽象与状态机**，代码自行实现 | 多平台发布抽象、多租户隔离范式、评论信号漏斗 |
| **L-Build 自研** | 属于本项目差异化能力，或开源方案会引入不可接受的耦合 | 必须自研，并沉淀为内部 SDK | 发布状态机 + 配额注册表、信号评分、五阶段视频流水线、防关联环境模板、租户上下文编译 |

**一句话判据**：如果一个能力的竞争对手也会用同样的开源方案实现，它就**不是**差异化能力 → 走 L-Reuse。只有当"做对了能省钱 / 做错了会封号"时，才走 L-Build。

### 1.2 选型评分卡

每个候选技术必须打分（1–5），总分低于 18 分不得进入主链路：

| 维度 | 权重 | 说明 |
| --- | --- | --- |
| 生态成熟度 | 20 | 是否有活跃社区、稳定发版节奏、可查的故障复盘 |
| 团队可维护性 | 20 | 团队是否已有该语言/框架经验；招聘难度 |
| 与本项目契合度 | 20 | 是否天然支持多租户、长任务、高并发写入 |
| 运维成本 | 15 | 是否引入新的有状态组件、新的运维技能栈 |
| 许可证与合规 | 15 | 是否 AGPL / 商用限制 / 出海数据合规风险 |
| 退出成本 | 10 | 若 12 个月后要替换，代价多大 |

### 1.3 与源文档的差异声明

源文档 §二 推荐"Java Spring Boot 3.x 或 Go + Python FastAPI"。本文给出**主推方案（TypeScript 全栈 + Python AI）**，理由是复用度评分更高（见 §2.3 决策对比）。**该差异必须作为 ADR 登记**（ADR-013），并在技术评审通过后才可落地；若团队为 Java 背景，源文档方案同样成立，只需替换 §4 的业务服务段，其余分层不变。

---

## 2. 技术栈总表

### 2.1 全景

| 层 | 组件 | 选型 | 来源 | 使用方式 |
| --- | --- | --- | --- | --- |
| 前端 | 框架 | Next.js 14+ (App Router) + React 18 + TypeScript | 社区 | 直接依赖 |
| 前端 | UI | Ant Design 5 + Ant Design Pro 布局 | 社区 | 直接依赖 |
| 前端 | 图表 | ECharts 5 + AntV G2 | 社区 | 直接依赖 |
| 前端 | 数据层 | TanStack Query + Zustand | 社区 | 直接依赖 |
| 前端 | 表单/校验 | React Hook Form + Zod（与后端共享 schema） | 社区 | 直接依赖 |
| 前端 | 国际化 | next-intl | 社区 | 直接依赖 |
| 接入 | API 网关 | NestJS 自建边缘网关（Fastify adapter） | 自研薄层 | L-Build |
| 业务 | 服务框架 | NestJS 10 + TypeScript | 社区 | 直接依赖 |
| 业务 | ORM | Prisma（迁移用 golang-migrate 管 SQL 幂等） | 社区 | 直接依赖 |
| 业务 | 校验 | Zod / class-validator + OpenAPI 3.1 生成 | 社区 | 直接依赖 |
| 异步 | 队列 | BullMQ（Redis Streams 承载） | 社区 | 直接依赖 |
| 异步 | 事件总线 | Kafka（Outbox Relay 下游） | 社区 | 直接依赖 |
| AI | 编排 | LangGraph（Python） | 社区 | 直接依赖 |
| AI | LLM 网关 | LiteLLM Proxy（统一多模型、限流、计费埋点） | 社区 | 直接依赖 |
| AI | 可观测 | Langfuse | 社区 | 直接依赖 |
| AI | 服务 | FastAPI + Pydantic v2 | 社区 | 直接依赖 |
| AI | 视频 | FFmpeg + ComfyUI（换人/重绘工作流） | 社区 | 直接依赖 |
| 数据 | 业务库 | PostgreSQL 16 + pgcrypto + RLS | 社区 | 直接依赖 |
| 数据 | 数仓 | ClickHouse 24.x | 社区 | 直接依赖 |
| 数据 | 缓存/锁 | Redis 7 | 社区 | 直接依赖 |
| 数据 | 向量库 | pgvector（V1）→ Qdrant（V2 规模化后） | 社区 | 直接依赖 |
| 数据 | 对象存储 | S3 兼容（MinIO 自建 / 云 OSS） | 社区 | 直接依赖 |
| 基础设施 | 编排 | Kubernetes + KEDA + ArgoCD | 社区 | 直接依赖 |
| 基础设施 | 观测 | OpenTelemetry + Prometheus + Grafana + Loki + Tempo | 社区 | 直接依赖 |
| 基础设施 | 密钥 | Vault / 云 KMS | 社区 | 直接依赖 |
| 差异化 | 发布状态机 | 内部 `@yyc3/publish-core` | 自研 | L-Build |
| 差异化 | 平台适配器 | 内部 `@yyc3/platform-adapters` | 借鉴 + 自研 | L-Borrow + L-Build |
| 差异化 | 信号漏斗 | 内部 `@yyc3/signal-engine` | 借鉴 + 自研 | L-Borrow + L-Build |
| 差异化 | 租户上下文 | 内部 `@yyc3/tenant-context` | 自研 | L-Build |

### 2.2 版本与许可证基线

| 组件 | 版本基线 | 许可证 | 使用边界 |
| --- | --- | --- | --- |
| Next.js / React | 14+ / 18 | MIT | 自由使用 |
| NestJS | 10+ | MIT | 自由使用 |
| Prisma | 6+ | Apache-2.0 | 自由使用 |
| BullMQ | 5+ | MIT | 自由使用 |
| PostgreSQL | 16 | PostgreSQL License | 自由使用 |
| ClickHouse | 24.x | Apache-2.0 | 自由使用 |
| LangGraph | 0.2+ | MIT | 自由使用 |
| Langfuse | 3.x | MIT / 部分企业版 | 仅使用社区版能力 |
| ComfyUI | 主干 | GPL-3.0 | **作为独立进程调用，不与业务代码静态链接** |
| KEDA / ArgoCD / OTel | 最新稳定 | Apache-2.0 | 自由使用 |
| Postiz | 参考 | AGPL-3.0 | **禁止 fork 闭源商用**，仅可阅读借鉴 |
| Mixpost | 参考 | 商用许可 | 仅可阅读借鉴 |
| Chatwoot | 参考 | MIT + 商业版 | 架构可借鉴，代码谨慎复用 |

> 纪律：任何 AGPL/GPL 组件进入技术栈，必须在 DOC-13 §10 的安全清单中登记"隔离方式"（进程隔离 / 网络调用 / 不静态链接）。

### 2.3 业务服务语言决策对比

| 维度 | 方案 A：NestJS + TS（主推） | 方案 B：Spring Boot 3 + Java（源文档） |
| --- | --- | --- |
| 复用开源发布生态 | 高（Postiz 等主流开源方案为 TS） | 低（需重写适配层） |
| 前后端同语言 | 是，schema 可共享（Zod ↔ OpenAPI） | 否 |
| 高并发 IO | 足够（异步 IO，网关层可水平扩） | 强（线程模型成熟） |
| CPU 密集任务承载 | 弱（必须外置到 Go/Python Worker） | 强 |
| 团队招聘 | 易（全栈 TS） | 中 |
| **结论** | **主推**，CPU 密集任务（视频、图像、批量解析）一律外置到 Python/Go Worker | 若团队已具备 Java 能力则替换，分层与契约不变 |

---

## 3. 框架核心：分层与依赖规则

### 3.1 分层骨架

```text
apps/
├── web/                      # Next.js 前端（仅消费 BFF/网关，不直连服务）
├── gateway/                  # 边缘网关：鉴权、租户上下文编译、配额、限流、/internal 拦截
├── api/                      # 业务服务（NestJS）：按域切模块
│   └── src/
│       ├── modules/
│       │   ├── identity/     # 登录、租户、成员、角色
│       │   ├── social/       # 社媒账号、OAuth、健康度
│       │   ├── publish/      # 发布任务、状态机、重试
│       │   ├── analytics/    # 看板查询、指标聚合
│       │   ├── signals/      # 评论聚合、信号、线索
│       │   └── knowledge/    # 知识库、FAQ、话术
│       ├── shared/           # 跨模块基础设施（不承载业务规则）
│       └── contracts/        # OpenAPI schema（唯一对外契约源）
├── workers/
│   ├── publish-worker/       # 发布执行（按平台分队列）
│   ├── token-worker/         # 令牌刷新（单飞）
│   ├── outbox-relay/         # Outbox → Kafka
│   └── metrics-collector/    # T+1 指标采集
└── ai-services/              # Python FastAPI
    ├── signal-pipeline/      # 评论三阶段漏斗
    ├── agent-graph/          # LangGraph 工作流
    ├── video-recreate/       # 五阶段流水线调度
    └── rag-service/          # 租户隔离检索

packages/
├── tenant-context/           # 租户上下文类型与传播（全栈共用）
├── platform-adapters/        # 平台适配器接口 + 三平台实现
├── publish-core/             # 状态机、幂等、配额注册表
├── signal-engine/            # 评分、衰减、ICP 门控
├── contracts/                # Zod schema + OpenAPI 生成物
└── observability/            # OTel 初始化、结构化日志、指标封装
```

### 3.2 依赖方向铁律

```text
web ──▶ contracts（只读类型）
gateway ──▶ tenant-context, contracts
api ──▶ packages/*（不得反向依赖 apps/*）
workers ──▶ packages/*, contracts
ai-services ──▶ contracts（通过 HTTP/消息，不共享数据库连接）
```

必须遵守的 5 条：

1. **禁止跨域直连数据库**：`signals` 模块不得直接查 `publish_tasks` 表，只能通过领域服务接口或事件。
2. **禁止业务服务解释租户身份**：租户身份只由网关编译，业务服务只消费已验签的 `TenantContext`。
3. **禁止编排层写平台 if-else**：平台差异只允许出现在 `platform-adapters` 内部。
4. **禁止 `apps/*` 之间相互 import**：跨应用只允许通过 `packages/*` 或 HTTP/消息。
5. **禁止在 `shared/` 里写业务规则**：`shared/` 只放技术能力（日志、错误、基类）。

> **自动化落地**：第 1、2、4 条由 `scripts/lint-rules.mjs`（R1/R2）在 CI 阻断；第 3 条由 `packages/platform-adapters` 的接口边界保证；仓储层租户显式传参由 `scripts/verify-tenant.mjs` 的 V3 规则阻断（见 DOC-08 §11.1）。

### 3.3 五个核心抽象

| 抽象 | 位置 | 职责 | 不允许做的事 |
| --- | --- | --- | --- |
| `TenantContext` | packages/tenant-context | 携带 `tenant_id / user_id / roles / api_version`，随请求与任务传播 | 不得由业务代码自行构造或从请求头读取 |
| `PlatformAdapter` | packages/platform-adapters | 封装平台差异：授权、刷新、校验、初始化发布、轮询、错误分类、拉取指标与评论 | 不得处理租户授权与配额统计 |
| `TaskStateMachine` | packages/publish-core | 定义任务合法跃迁与副作用 | 不得被业务代码绕过直接改状态字段 |
| `IdempotencyGuard` | packages/publish-core | 以 `idempotency_key` 去重，覆盖提交—轮询—结果全链路 | 不得作为"失败重试"的替代品 |
| `QuotaRegistry` | packages/publish-core | 平台配额的外部可配置来源 + 前置检查 | 不得硬编码任何配额数值 |

---

## 4. 分层技术细节

### 4.1 前端

- **渲染策略**：营销页 SSR/ISR；后台工作台 CSR + 路由级懒加载。看板首屏必须骨架屏，禁止全屏白等。
- **数据获取**：TanStack Query 统一缓存与失效；`queryKey` 约定 `[domain, resource, tenantId, params]`，避免跨租户缓存串号。
- **状态**：服务端状态归 Query，客户端 UI 状态归 Zustand，**禁止把服务端数据复制到全局 store**。
- **类型契约**：所有请求/响应类型由 `packages/contracts` 的 Zod schema 推导，前端不手写 DTO。
- **图表**：ECharts 封装 `<ChartCard>` 统一空态/加载态/错误态；大数据量必须由后端预聚合，前端不做百万级数据计算。
- **国际化**：文案禁止硬编码中文；多语言评论场景下所有时间展示必须带时区。

### 4.2 接入层（网关）

网关是唯一可信边界，顺序不能变：

```text
1. 验证凭证（JWT / API Key）→ 失败即 401
2. 主体 → 权威租户目录（tenant_members）→ 得到权威 tenant_id
3. 与公网 X-Tenant-ID 声明比对：不一致则拒绝（绝不向后端转发两个冲突值）
4. 注入内部可信上下文（签名头），业务服务只认这个
5. 配额与限流（租户级 + 账号级两层）
6. 路由：/api/v1/* 放行；/api/v1/internal/* 一律拦截公网
```

### 4.3 业务服务

- 模块内分层：`controller → application(use case) → domain → repository`，**domain 层不依赖 NestJS 装饰器**，以便单测。
- 事务：`WithTx(ctx, fn)` 包裹；业务写入与 Outbox 写入必须同事务；令牌刷新必须独立事务。
- 仓储接口**必须显式携带 `tenantId`**，即使 RLS 已启用（RLS 是最后一道防线，不是唯一防线）。
- 错误模型：统一 `AppError{ code, httpStatus, retryable, message, details }`；平台错误在适配器内映射为稳定错误码，禁止把平台原始报文透传给前端。

### 4.4 异步任务

- 队列按平台拆分（`publish:tiktok` / `publish:youtube` / `publish:instagram` / `render:gpu` / `signal:comment`），理由见 DOC-09 §2。
- 消费并发：同一 `account_id` 必须串行（`publish_lock:{account_id}`），不同账号可并行。
- 每个 Job 必须携带 `tenant_id + account_id + idempotency_key`，三者缺一不可。
- 重试策略由 `classify_error` 决定，**禁止统一固定重试次数**。

### 4.5 AI 服务

- 所有 LLM 调用必须经 LiteLLM Proxy，以获得统一限流、成本核算、模型切换能力；业务代码禁止直连厂商 SDK。
- 每次调用必须写入 Langfuse（trace_id 与业务 `task_id` 关联），否则视为不可观测。
- Prompt 与模型版本变更必须走版本号（`triage_model_ver`），支持按版本重放历史数据做对比。

### 4.6 数据层

| 存储 | 承载 | 一致性 | 可重建性 |
| --- | --- | --- | --- |
| PostgreSQL | 账号、任务、评论原始、信号、线索、知识库、Outbox | 强一致（事务） | 不可重建，必须备份 |
| ClickHouse | 作品/账号维度时间序列指标 | 最终一致 | 可由平台 API 重采（成本高） |
| Redis | 锁、令牌缓存、队列、短期会话 | 弱一致 | **必须可重建** |
| pgvector / Qdrant | 知识库 chunk 向量 | 最终一致 | 可由原文重建 |
| 对象存储 | 素材、成片、原始抓取报文 | 强一致（写后读） | 源文件丢失不可重建 |

---

## 5. 脚手架与工程骨架

初始化顺序（新环境复现必须严格按此顺序）：

```bash
# 1. 基础
pnpm init && pnpm add -D typescript tsx vitest eslint prettier

# 2. 工作区
# pnpm-workspace.yaml: packages: ['apps/*', 'packages/*']

# 3. 契约先行
pnpm --filter @yyc3/contracts build   # 生成 OpenAPI 3.1 与 TS 类型

# 4. 数据
docker compose up -d postgres redis clickhouse
pnpm prisma migrate deploy && pnpm db:seed

# 5. 服务
pnpm --filter gateway dev & pnpm --filter api dev & pnpm --filter web dev

# 6. 观测
docker compose up -d otel-collector prometheus grafana loki tempo
```

必须存在的根级脚本（缺失即视为骨架不完整）：

| 脚本 | 作用 | 门禁 |
| --- | --- | --- |
| `pnpm lint` | ESLint + Prettier 检查 | CI 必过 |
| `pnpm typecheck` | 全工作区 tsc --noEmit | CI 必过 |
| `pnpm test:unit` | 单测（覆盖率门禁见 DOC-13） | CI 必过 |
| `pnpm test:contract` | OpenAPI 契约测试 | CI 必过 |
| `pnpm db:migrate:check` | 迁移 dry-run + 不可逆检查 | CI 必过 |
| `pnpm verify:tenant` | 扫描无 tenant_id 的查询与表 | CI 必过（P0 门禁） |

---

## 6. 明确不选的技术（黑名单）

| 技术 | 不选理由 |
| --- | --- |
| MongoDB 作为业务主库 | 需要事务性状态机与 RLS 级隔离，文档库成本高 |
| 原生 PG `ENUM` | `ALTER TYPE ADD VALUE` 在事务/回滚中有历史坑，统一用 VARCHAR + CHECK |
| `ON DELETE CASCADE` | 一次误删可拖垮租户数据，跨表清理由应用层编排 |
| 自增 bigserial 作为对外 ID | 可枚举、泄露规模，统一 UUID |
| `TIMESTAMP`（无时区） | 出海业务跨时区，统一 `TIMESTAMPTZ` |
| 前端直连业务服务 | 绕过网关即失去租户上下文与限流 |
| 分布式事务（2PC） | 用 Transactional Outbox 替代 |
| HPA 按 GPU 利用率伸缩 | GPU 利用率滞后且抖动，必须用 KEDA 队列长度 |
| 业务代码硬编码平台配额 | 平台变更即断裂，必须走 QuotaRegistry |

---

## 7. 验收清单

- [ ] §2.1 总表中每一行都能在代码库找到对应目录或依赖声明
- [ ] §3.2 的 5 条依赖铁律已配置为 lint 规则或 CI 检查（禁止 import 检查）
- [ ] §3.3 五个核心抽象均有接口定义与至少一个实现
- [ ] 根级脚本表 6 条全部存在且可执行
- [ ] `pnpm verify:tenant` 在 CI 中为阻断项
- [ ] 所有 AGPL/GPL 组件已在 DOC-13 §10 登记隔离方式
- [ ] 与源文档 §二的差异已在 DOC-B 登记 ADR-013 并完成评审

---

## 8. 关联文档

| 文档 | 关系 |
| --- | --- |
| DOC-03 系统架构设计 | 上游：本文的技术栈必须落在架构分层内 |
| DOC-05 开源借鉴矩阵 | 上游：L-Borrow 与 L-Reuse 的具体来源 |
| DOC-06 功能链路逻辑说明 | 下游：链路中的每一步由本文组件承载 |
| DOC-07 API 路由规范 | 下游：契约层由 `packages/contracts` 生成 |
| DOC-08 数据架构 | 下游：§4.6 的存储职责在此展开为 DDL |
| DOC-13 工程规范 | 下游：本文的规范由 DOC-13 校验落地 |

---

## 文档追溯信息

| 属性     | 值 |
| -------- | --- |
| 文档版本 | v1.0.0 |
| 创建日期 | 2026-06-01 |
| 更新日期 | 2026-12-01 |
| 文档状态 | stable |
| 维护团队 | YanYuCloudCube Team |
| 关联文档 | DOC-03、DOC-05、DOC-06、DOC-07、DOC-08、DOC-13 |

---

<div align="center">

> 「**_YanYuCloudCube_**」言启象限 | 语枢未来
> 「**_Words Initiate Quadrants, Language Serves as Core for the Future_**」
> 「**_All things converge in cloud pivot; Deep stacks ignite a new era of intelligence_**」

**© 2025-2026 YYC³ Team. All Rights Reserved.**

</div>
