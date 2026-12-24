<p align="center">
  <img src="public/yyc3-family.png" alt="YYC³ AI Family" width="1800" height="450">
</p>

<div align="center">

# YYC³ AI Family Agent · 智能营销 SaaS 平台
<!-- yyc3:standard-badges -->
<p align="center">
  <a href="https://github.com/YYC-Cube/YYC3-AI-Family-SaaS-Platform/actions/workflows/deploy-pages.yml"><img src="https://img.shields.io/github/actions/workflow/status/YYC-Cube/YYC3-AI-Family-SaaS-Platform/deploy-pages.yml?branch=main&style=flat-square&label=Pages" alt="Pages"></a>
  <a href="https://family-saas.yyc3.top"><img src="https://img.shields.io/badge/site-family-saas.yyc3.top-00d4ff?style=flat-square&logo=githubpages&logoColor=white" alt="Live Site"></a>
  <a href="https://github.com/YYC-Cube/YYC3-AI-Family-SaaS-Platform"><img src="https://img.shields.io/github/last-commit/YYC-Cube/YYC3-AI-Family-SaaS-Platform?style=flat-square" alt="Last Commit"></a>
  <a href="https://github.com/YYC-Cube/YYC3-AI-Family-SaaS-Platform"><img src="https://img.shields.io/github/languages/top/YYC-Cube/YYC3-AI-Family-SaaS-Platform?style=flat-square" alt="Top Language"></a>
  <a href="https://github.com/YYC-Cube/YYC3-AI-Family-SaaS-Platform"><img src="https://img.shields.io/github/repo-size/YYC-Cube/YYC3-AI-Family-SaaS-Platform?style=flat-square" alt="Repo Size"></a>
  <img src="https://img.shields.io/badge/Fastify-000000?style=flat-square&logo=fastify&logoColor=white" alt="Fastify">
  <img src="https://img.shields.io/badge/Prisma-2D3748?style=flat-square&logo=prisma&logoColor=white" alt="Prisma">
  <a href="CONTRIBUTING.md"><img src="https://img.shields.io/badge/contributions-welcome-orange?style=flat-square" alt="Contributing"></a>
  <a href="CODE_OF_CONDUCT.md"><img src="https://img.shields.io/badge/code_of_conduct-v2.1-red?style=flat-square" alt="Code of Conduct"></a>
  <a href="SECURITY.md"><img src="https://img.shields.io/badge/security-policy-blueviolet?style=flat-square" alt="Security"></a>
</p>


> **_YanYuCloudCube_**
> _言启象限 | 语枢未来_
> **_Words Initiate Quadrants, Language Serves as Core for Future_**
> _万象归元于云枢 | 深栈智启新纪元_
> **_All things converge in cloud pivot; Deep stacks ignite a new era of intelligence_**

**AI 驱动的一站式出海营销 SaaS：以「评论信号 → 线索 → 触达 → 转化」为获客闭环，以「爆款解析 → AI 二创 → 矩阵发布 → 数据回流」为内容闭环，双闭环共享同一套账号矩阵与数据底座。**

[快速开始](#-快速开始) · [架构总览](#-架构可视化) · [文档导航](#-文档导航) · [贡献指南](docs/08-贡献/01-贡献指南.md) · [安全政策](docs/07-安全/01-安全政策.md)

</div>

---

## 🧭 节点定位与上游来源

> **本仓库所在机器 `yyc3-66` 是 YYC³ 全端的「测试设备」**（办公辅助、轻量开发参与），**不是主开发控制设备**。全端节点通过 **Tailscale** 组网。

| 项 | 值 |
| --- | --- |
| 原始创作 | **YYC³（YanYuCloudCube）** · [YYC-Cube/YYC3-AI-Family-Agent-HUB](https://github.com/YYC-Cube/YYC3-AI-Family-Agent-HUB.git) |
| **源项目路径** | `/Users/yanyu/YYC-Cube/personal/YYC3-AI-Family-Agent-Hub`（在 `yyc3-22` 上；实测目录名 `YYC3-AI-Family-Agent-HUB`） |
| **本仓库同步目标** | `yyc3-22:/Users/yanyu/YYC-Cube/personal/YYC3-AI-Family-SaaS-Platform` · 单向同步 `pwsh scripts/sync-to-primary.ps1` |
| 主开发控制设备 | `ssh yyc3-22`（macOS）· 权威域包路径见 [DOC-SRC](docs/10-附录/05-上游权威源与节点定位.md) |
| 本机角色 | `yyc3-66` · Windows · **测试设备**，不承载生产、不作推送源 |
| 取值优先级 | 全端终极台账 > 上游 OPS.md > 域包文档 > **本仓库文档（末位）** |
| 命名两条线 | `YYC3-AI-Family-Agent` = 人机协同·智能编程 · `YYC3-Family-AI-Agent` = 人从众曌众从人 |

> 本仓库是"本机视角的整理与实现"，**不是事实源**。上游规模远大于本地快照（上游含 20+ 域包与 5 个扩展包），详见 [DOC-SRC](docs/10-附录/05-上游权威源与节点定位.md)。

---

## 🏷️ 徽章

### 项目状态

[![Version](https://img.shields.io/badge/version-v1.0.0-1f6feb?style=flat-square)](CHANGELOG.md)
[![Status](https://img.shields.io/badge/status-dev--frozen%20(v1.0.0)-8957e5?style=flat-square)](docs/10-附录/07-本机职责完成度审核与冻结.md)
[![Docs](https://img.shields.io/badge/docs-36%20篇-8957e5?style=flat-square)](docs/README.md)
[![License](https://img.shields.io/badge/license-YFPL--1.0-2ea043?style=flat-square)](LICENSE)
[![Docs License](https://img.shields.io/badge/docs-CC--BY--4.0-blue?style=flat-square)](docs/08-贡献/03-许可证说明.md)

### 技术栈

[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178c6?style=flat-square&logo=typescript&logoColor=white)](docs/01-架构/04-tech-stack.md)
[![Node](https://img.shields.io/badge/Node.js-%E2%89%A520-339933?style=flat-square&logo=nodedotjs&logoColor=white)](docs/02-开发/02-环境配置.md)
[![pnpm](https://img.shields.io/badge/pnpm-10-f69220?style=flat-square&logo=pnpm&logoColor=white)](package.json)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16%20(planned)-4169e1?style=flat-square&logo=postgresql&logoColor=white)](docs/01-架构/08-data-architecture.md)
[![ClickHouse](https://img.shields.io/badge/ClickHouse-24.x%20(planned)-ffcc01?style=flat-square&logo=clickhouse&logoColor=black)](docs/01-架构/08-data-architecture.md)
[![Mermaid](https://img.shields.io/badge/diagrams-Mermaid-ff3670?style=flat-square&logo=mermaid&logoColor=white)](docs/01-架构/03-architecture.md)

### 质量与门禁

[![CI](https://img.shields.io/badge/CI-GitHub%20Actions-2088FF?style=flat-square&logo=githubactions&logoColor=white)](.github/workflows/ci.yml)
[![Tests](https://img.shields.io/badge/tests-61%20passing-2ea043?style=flat-square)](docs/04-测试/01-测试指南.md)
[![Contract Coverage](https://img.shields.io/badge/contract%20coverage-43%2F66-d29922?style=flat-square)](docs/03-API/01-接口契约与OpenAPI.md)
[![API](https://img.shields.io/badge/OpenAPI-3.1-6ba539?style=flat-square&logo=openapiinitiative&logoColor=white)](.openapi/openapi.json)
[![Arch Rules](https://img.shields.io/badge/arch%20rules-R1--R3%20enforced-blue?style=flat-square)](scripts/lint-rules.mjs)
[![Tenant Guard](https://img.shields.io/badge/tenant%20guard-V1--V3%20enforced-blue?style=flat-square)](scripts/verify-tenant.mjs)

### 治理

[![Contributing](https://img.shields.io/badge/contributing-welcome-2ea043?style=flat-square)](docs/08-贡献/01-贡献指南.md)
[![Code of Conduct](https://img.shields.io/badge/code%20of%20conduct-v2.1-4c4c4c?style=flat-square)](docs/08-贡献/02-行为准则.md)
[![Security](https://img.shields.io/badge/security-policy-critical?style=flat-square&logo=shield&logoColor=white)](docs/07-安全/01-安全政策.md)
[![Standards](https://img.shields.io/badge/standards-YYC%C2%B3%20标规-8957e5?style=flat-square)](docs/YYC3-团队通用-标准规范/YYC3-标准规范-体系索引.md)
[![Docs Gate](https://img.shields.io/badge/docs%20gate-check--docs%20%2B%20check--refs-2088FF?style=flat-square)](scripts/check-docs.mjs)

> **徽章分组说明**：四组分别对应「项目可信度」「技术可维护性」「交付质量门禁」「协作治理」。除 `version` 与 `license` 外，其余状态类徽章为**静态快照**（当前精确值），接入 GitHub 后应替换为动态徽章：CI 用 `https://github.com/{OWNER}/{REPO}/actions/workflows/ci.yml/badge.svg`，覆盖率用 Codecov/Coveralls 端点。

---

## 🎯 项目定位

| 维度 | 说明 |
| --- | --- |
| **目标客群** | 跨境电商卖家、MCN 机构、出海品牌方 |
| **核心价值** | 把「选品 → 内容 → 分发 → 获客」四段割裂的工作流收进一个 Agent 驱动的闭环 |
| **差异化** | 数据洞察选品 + AI 视频复刻 + 矩阵分发 + 智能客服四位一体，而非单点工具 |
| **不可妥协的四条铁律** | 令牌先持久化后使用、轮询超时不重提、init 429 不自动重试、评论自动回复默认草稿待批 → [DOC-12](docs/00-总览/12-roadmap-acceptance.md) |

```text
┌───────────────────────── 内容闭环 ─────────────────────────┐
│  爆款解析 → AI 二创 → 人工审核门 → 矩阵发布 → 数据回流 → 选品  │
└───────────────────────────────┬────────────────────────────┘
                                │ 共享
                    ┌───────────▼───────────┐
                    │  账号矩阵 + 数据底座   │
                    │ tenant_id + account_id │
                    └───────────┬───────────┘
                                │ 共享
┌───────────────────────────────▼────────────────────────────┐
│ 获客闭环：评论聚合 → 三阶段漏斗 → 线索评分 → 人工/自动触达 → 转化 │
└────────────────────────────────────────────────────────────┘
```

---

## 🚀 快速开始

```bash
# 1) 装依赖（Node ≥ 20、pnpm 10）
pnpm install

# 2) 一次跑完六道门禁（无需数据库：集成用例自动跳过，93 passed / 11 skipped）
pnpm verify

# 2b) 可选：起真实 PostgreSQL + Redis，跑含 RLS 与并发锁的全量测试（88 passed）
pnpm db:up && pnpm db:generate && pnpm db:migrate && pnpm db:seed
pnpm test:integration

# 3) 本地起服务
pnpm --filter @yyc3/api dev        # http://127.0.0.1:8787
pnpm --filter @yyc3/gateway dev    # http://127.0.0.1:8788 → 转发 api

# 4) 跑通一条发布流水线（mock 适配器）
pnpm exec tsx apps/workers/publish-worker/src/main.ts
```

预期输出：

```text
Test Files  10 passed (10)
     Tests  91 passed (91)
openapi: .openapi/openapi.json   paths: 57   contract coverage: 43/66
lint-rules: 35 个文件通过（R1 apps 互引 / R2 packages→apps / R3 process.env）
verify-tenant: 35 个文件通过（V1 原生 SQL 需设 tenant / V2 SQL 需带 tenant_id / V3 仓储签名带 tenantId）
```

> 详细步骤见 [02-开发/01-快速开始.md](docs/02-开发/01-快速开始.md)，环境变量见 [02-开发/02-环境配置.md](docs/02-开发/02-环境配置.md)。

---

## 🏗️ 架构可视化

### 系统分层（模块图）

```mermaid
flowchart TB
    subgraph 接入层
        W["Web 前端<br/>(Next.js)"]
        G["边缘网关<br/>租户编译 · /internal 404 · 限流"]
    end

    subgraph 业务服务层
        A["业务服务 api<br/>publish / social / signals / analytics"]
        Q["队列 · Outbox Relay"]
    end

    subgraph 执行层
        PW["发布 Worker<br/>账号级串行锁"]
        TW["令牌 Worker<br/>单飞刷新"]
        MC["指标采集器"]
    end

    subgraph AI 算力层
        AI["AI 服务<br/>LangGraph · LiteLLM"]
        GPU["GPU Worker<br/>ComfyUI 五阶段流水线"]
    end

    subgraph 数据层
        PG[("PostgreSQL<br/>业务状态真相")]
        CH[("ClickHouse<br/>指标与趋势")]
        RD[("Redis<br/>锁 / 队列 / 缓存")]
        VDB[("向量库<br/>租户隔离知识")]
    end

    W --> G --> A
    A --> Q
    Q --> PW
    Q --> TW
    Q --> MC
    A --> AI
    AI --> VDB
    PW --> 平台["TikTok / YouTube / Instagram"]
    TW --> 平台
    MC --> 平台
    A --> PG
    MC --> CH
    PW --> RD
    A --> RD
```

### 发布链路（交互图）

```mermaid
sequenceDiagram
    autonumber
    participant U as 运营
    participant G as 网关
    participant A as api
    participant Q as 队列
    participant W as 发布 Worker
    participant P as 平台
    participant O as Outbox→Kafka

    U->>G: POST /api/v1/publish/tasks（Idempotency-Key）
    G->>G: 验凭证 → 编译 TenantContext → 配额预检
    G->>A: 转发内部签名上下文
    A->>A: 幂等判定 + 账号日上限
    A->>A: 事务写 publish_tasks(pending) + outbox_events
    A-->>U: 202 { task_ids, quota_precheck }
    O->>Q: task.created
    Q->>W: 领取（publish_lock:{account_id}）
    W->>P: initPublish()
    P-->>W: publish_id
    W->>A: 先持久化 platform_ref
    loop 轮询 2s→5s→10s
        W->>P: pollStatus(publish_id)
    end
    W->>A: published / failed（或 stage=poll_timeout）
    A->>O: task.published
```

### 代码结构（目录树）

```text
YYC3-AI-Family-SaaS-Platform/
├── apps/
│   ├── gateway/                  边缘网关：租户编译、internal 404、限流
│   ├── api/                      业务服务：发布任务、配额、健康检查
│   └── workers/publish-worker/   发布流水线：锁 → init → 轮询 → 终态
├── packages/
│   ├── contracts/                66 条路由 · 21 个错误码 · OpenAPI 3.1
│   ├── tenant-context/           可信租户上下文、RLS 会话变量、HMAC 验签
│   ├── publish-core/             状态机 · 幂等 · 配额注册表 · 账号锁 · 仓储契约
│   ├── platform-adapters/        适配器接口 · 错误分类 · mock 适配器
│   ├── signal-engine/            三阶段漏斗 · 评分衰减 · 置信度门控
│   └── observability/            指标名与埋点字段镜像
├── test/contract/                DOC-14 §4.2 闭环断言 + HTTP 契约形状
├── scripts/                      check-docs / check-refs / check-links / lint-rules
│                                 / verify-tenant / gen-openapi / docx-to-md
├── docs/                         36 篇文档，按 11 层标规目录组织
├── public/                       品牌资产（yyc3-family.png、多端图标）
└── .github/workflows/ci.yml      六道 CI 门禁
```

### 模块依赖铁律

```mermaid
flowchart LR
    web["apps/web"] --> contracts["packages/contracts"]
    gateway["apps/gateway"] --> contracts
    gateway --> tc["packages/tenant-context"]
    api["apps/api"] --> contracts
    api --> core["packages/publish-core"]
    api --> sig["packages/signal-engine"]
    workers["apps/workers/*"] --> core
    workers --> adapters["packages/platform-adapters"]
    core --> contracts
    adapters --> contracts
    sig --> contracts
    tc --> contracts
```

> **R1** `apps/*` 之间禁止互相 import；**R2** `packages/*` 禁止依赖 `apps/*`；**R3** `packages/*` 禁止直读 `process.env`。全部由 [`scripts/lint-rules.mjs`](scripts/lint-rules.mjs) 在 CI 阻断。

---

<!-- yyc3:architecture -->
## 🧭 图标可视化架构

```text
┌──────────────────────────────────────────────────────────────┐
│  🌐 接入层          Web 前端 · 边缘网关（租户/限流/404）         │
├──────────────────────────────────────────────────────────────┤
│  🧩 业务服务层      apps/api（publish/social/signals/analytics） │
│                     apps/gateway · Outbox Relay                │
├──────────────────────────────────────────────────────────────┤
│  ⚙️ 执行与 AI 层    apps/workers（发布/令牌/指标） · AI 服务     │
├──────────────────────────────────────────────────────────────┤
│  🗄️ 数据层          PostgreSQL + Prisma · Redis/BullMQ          │
└──────────────────────────────────────────────────────────────┘
```

- **应用**：`apps/api`、`apps/gateway`、`apps/workers/*`。
- **共享包**：`packages/contracts`、`tenant-context`、`publish-core` 等。
- **数据**：PostgreSQL（Prisma）+ Redis（队列/锁）；完整文档见 `docs/00-总览` 至 `docs/10-附录`。


## 📚 文档导航

文档中心入口：[**docs/README.md**](docs/README.md) · 全量索引：[**DOC-00 总索引**](docs/00-总览/00-INDEX.md)

### 00 总览

| 文档 | 内容 | 主要读者 |
| --- | --- | --- |
| [DOC-01 项目概述与业务蓝图](docs/00-总览/01-overview.md) | 定位、客群、双闭环、商业模式 | 产品 / 业务 |
| [DOC-02 需求规格说明书](docs/00-总览/02-prd.md) | 36 条功能需求、22 条非功能需求、13 条业务规则 | 产品 / QA |
| [DOC-12 迭代路线图与验收门禁](docs/00-总览/12-roadmap-acceptance.md) | V1/V2/V3 范围、四条 P0 铁律、五道门禁 | 全员 |

### 01 架构

| 文档 | 内容 |
| --- | --- |
| [DOC-03 系统架构设计](docs/01-架构/03-architecture.md) | 业务/技术/数据三视图、九层映射、风险 Top6 |
| [DOC-04 技术栈框架核心](docs/01-架构/04-tech-stack.md) | 复用/借鉴/自研三层选型、分层骨架、核心抽象 |
| [DOC-05 开源借鉴矩阵](docs/01-架构/05-oss-benchmark.md) | Postiz / Chatwoot / Cal.com / Dify 等框架核心拆解 |
| [DOC-08 数据架构与存储设计](docs/01-架构/08-data-architecture.md) | 双库分工、RLS、DDL 要点、Outbox、迁移 |
| [DOC-09 多平台适配与配额治理](docs/01-架构/09-platform-adapter.md) | 适配器契约、配额注册表、令牌单飞、防关联 |
| [DOC-10 AI Agent 编排与 RAG](docs/01-架构/10-ai-orchestration.md) | 三阶段漏斗、评分衰减、LangGraph、五阶段流水线 |
| [DOC-15 拟人化多 Agent 架构](docs/01-架构/15-agent-persona-architecture.md) | 8 角色人格锚点模型、四编排模式、分层纳入评估 |

### 02 开发

| 文档 | 内容 |
| --- | --- |
| [01 快速开始](docs/02-开发/01-快速开始.md) | 四条命令跑通全部门禁 |
| [02 环境配置](docs/02-开发/02-环境配置.md) | 工具版本、环境变量表 |
| [03 项目结构](docs/02-开发/03-项目结构.md) | 目录树、包职责、依赖方向 |
| [04 开发规范](docs/02-开发/04-开发规范.md) | 提交规范、分层规则、禁止事项 10 条 |
| [05 构建与测试](docs/02-开发/05-构建与测试.md) | 六道门禁、测试分层、新增断言 |
| [06 调试指南](docs/02-开发/06-调试指南.md) | 三类调试场景、错误码处置 |
| [07 发布流程](docs/02-开发/07-发布流程.md) | SemVer、CHANGELOG、灰度与回滚 |
| [08 常见问题](docs/02-开发/08-常见问题.md) | 12+ 高频问题 |
| [DOC-06 功能链路逻辑说明](docs/02-开发/06-functional-chain.md) | 六条主链路时序与状态机 |
| [DOC-13 工程规范](docs/02-开发/13-engineering-standards.md) | 五维五高五标五化落地 |

### 03 API · 04 测试 · 05 部署 · 06 运维

| 文档 | 内容 |
| --- | --- |
| [DOC-07 API 路由规范](docs/03-API/07-api-routes.md) | 66 条路由全表、错误码、幂等 |
| [01 接口契约与 OpenAPI](docs/03-API/01-接口契约与OpenAPI.md) | 契约真相源、生成与测试 |
| [01 测试指南](docs/04-测试/01-测试指南.md) | 104 条测试的分层与新增方法 |
| [DOC-14 端到端闭环走查](docs/04-测试/14-traceability-closure.md) | 三条黄金路径、闭环总矩阵、自审评分 |
| [01 部署指南](docs/05-部署/01-部署指南.md) | 本地形态、环境矩阵、K8s 规划 |
| [DOC-11 DevOps 与可观测性](docs/06-运维/11-devops-observability.md) | 弹性伸缩、10 条告警、4 个 Runbook |

### 07 安全 · 08 贡献 · 09 变更日志 · 10 附录

| 文档 | 内容 |
| --- | --- |
| [01 安全政策](docs/07-安全/01-安全政策.md) | 漏洞上报、威胁模型、已落地防线 |
| [02 安全基线对接](docs/07-安全/02-安全基线对接.md) | 对接 ASVS / SLSA 的条目映射 |
| [01 贡献指南](docs/08-贡献/01-贡献指南.md) | 分支、提交、PR、评审 |
| [02 行为准则](docs/08-贡献/02-行为准则.md) | 社区行为规范 |
| [03 许可证说明](docs/08-贡献/03-许可证说明.md) | 许可证现状与决策边界 |
| [01 CHANGELOG](docs/09-变更日志/01-CHANGELOG.md) | Keep a Changelog 格式变更记录 |
| [DOC-A 术语表](docs/10-附录/appendix-a-glossary.md) | 112 条术语 |
| [DOC-B 架构决策记录](docs/10-附录/appendix-b-adr.md) | ADR-001~012 + 12 条待决问题 |
| [03 文档模版与落地规范](docs/10-附录/03-文档模版.md) | 标头标尾、锚点、编号例外 |
| [04 缓办事项登记册](docs/10-附录/04-缓办事项.md) | 12 项推迟事项与解锁条件 |
| [05 上游权威源与节点定位](docs/10-附录/05-上游权威源与节点定位.md) | 七节点台账、源项目路径、许可证三轨 |
| [06 会话压缩与交接](docs/10-附录/06-会话压缩与交接.md) | 未达项与衔接任务 |
| [07 本机职责完成度审核与冻结](docs/10-附录/07-本机职责完成度审核与冻结.md) | **接手先读**：十维度审核 + 冻结基线 + 移交清单 |
| [01 源文档](docs/10-附录/01-源文档-开发指导书.md) | .docx 转换件（frozen） |

### 团队标规（通用底座，跨项目复用）

| 文档 | 内容 |
| --- | --- |
| [YYC³ 标准规范体系索引](docs/YYC3-团队通用-标准规范/YYC3-标准规范-体系索引.md) | 四层架构、文档地图、治理规则 |
| [五维驱动](docs/YYC3-团队通用-标准规范/YYC3-团队通用-标规文档/YYC3-团队核心-五维驱动.md) | 五高 · 五标 · 五化 · 五维 |
| [文档质量度量](docs/YYC3-团队通用-标准规范/YYC3-团队通用-标规文档/YYC3-团队规范-文档质量.md) | Diátaxis、指标与阈值 |
| [标头标尾](docs/YYC3-团队通用-标准规范/YYC3-团队通用-文化标识/YYC3-团队通用-标头标尾.md) | 品牌标头标尾样例 |

---

## 🔐 四条不可妥协的铁律

```text
□ 令牌刷新：先持久化轮换后的 refresh token，再使用新 access token；锁覆盖完整临界区
□ 发布轮询超时：携带同一 publish_id 继续查询，绝不重新 init（否则重复帖子）
□ init 端点 429：不可自动重试，按平台 retry_after 或人工介入
□ 评论自动回复：默认状态为「草稿待人工批准」，高置信度逐步放开
```

这四条不是建议，是**验收门禁**——违反即造成不可逆业务损失（账号 brick、重复帖子、品牌事故）。详见 [DOC-12](docs/00-总览/12-roadmap-acceptance.md)。

---

## 🤝 贡献

1. **先改文档再改代码**：新增字段/路由/依赖必须先在 L1/L2 文档补决策，再动实现。
2. 提交信息遵循 [Conventional Commits](https://www.conventionalcommits.org/)。
3. PR 必须通过六道门禁：`pnpm typecheck && pnpm lint && pnpm test && pnpm openapi:build && pnpm verify:tenant && node scripts/check-docs.mjs`。
4. 破坏性变更必须在 [DOC-B](docs/10-附录/appendix-b-adr.md) 登记 ADR。

完整流程见 [贡献指南](docs/08-贡献/01-贡献指南.md) 与 [行为准则](docs/08-贡献/02-行为准则.md)。

---

## 🔒 安全

发现漏洞请**不要**公开提 issue，直接邮件至 **admin@yanyucloud.com**，我们承诺 24 小时内响应、48 小时内给出处置方案。完整政策见 [安全政策](docs/07-安全/01-安全政策.md)。

已在代码中落地的防线：租户上下文 HMAC 验签、`/internal/*` 网关强制 404、租户隔离静态校验 V1–V3、架构依赖规则 R1–R3。

---

<!-- yyc3:dev-docs -->
## 📚 开发文档

| 文档 | 说明 |
| --- | --- |
| [00-项目现状审核报告](docs/yyc3-top-20261224/00-项目现状审核报告.md) | 基线、文档/CI/安全现状审核 |
| [01-任务规划与节点目标](docs/yyc3-top-20261224/01-任务规划与节点目标.md) | 目标、节点与验收标准 |
| [02-执行日志与进度跟踪](docs/yyc3-top-20261224/02-执行日志与进度跟踪.md) | 实施记录与验证证据 |
| [03-总结文档与状态同步](docs/yyc3-top-20261224/03-总结文档与状态同步.md) | 交付总结、残留与交接 |

社区规范：[贡献指南](CONTRIBUTING.md) · [行为准则](CODE_OF_CONDUCT.md) · [安全政策](SECURITY.md) · [许可证](LICENSE)


## 📄 许可证

本仓库继承上游 **YFPL-1.0（YanYuCloudCube AI-Family Public License）v1.1.0** 的**三轨许可**：

| 轨 | 覆盖 | SPDX |
| --- | --- | --- |
| 轨一 代码 | `packages/` `apps/` `test/` `scripts/` | **MIT** |
| 轨二 技术文档 | `docs/` 正文与说明性文件 | **CC BY 4.0**（引用须署名） |
| 轨三 品牌与文化资产 | `YYC³`/`AI-Family` 名称与标志、`public/yyc3-family.png`、**八位家族成员名号与人格档案**、九层 UI | **保留所有权利**（`LicenseRef-YFPL-1.0-Brand`） |

一句话：**代码可以带走，方法可以传播，但「家人」的名字、故事与容颜，留在家里。**

- 全文：[LICENSE](LICENSE) · 商标：[TRADEMARK.md](TRADEMARK.md) · 第三方：[NOTICE](NOTICE) · 通俗解释：[LICENSE-FAQ.md](LICENSE-FAQ.md)
- 决策记录：[ADR-015](docs/10-附录/appendix-b-adr.md)；落地说明：[许可证说明](docs/08-贡献/03-许可证说明.md)
- 第三方组件许可证已在 [DOC-05 §2.2](docs/01-架构/05-oss-benchmark.md) 逐项登记；**AGPL 项目仅借鉴架构，禁止 fork 闭源商用；GPL 项目（ComfyUI）只能以独立进程 + HTTP 调用**。
- **对外产品化演绎八位人格（白标、联名、以 YYC³ 名义对外服务）需书面授权**；自有品牌输出必须替换为自有角色名与人格（YFPL §4.5 合规路径），见 [DOC-15 §7.2 C-7](docs/01-架构/15-agent-persona-architecture.md)。

---

<div align="center">

> 「**_YanYuCloudCube_**」言启象限 | 语枢未来
> 「**_Words Initiate Quadrants, Language Serves as Core for the Future_**」
> 「**_All things converge in cloud pivot; Deep stacks ignite a new era of intelligence_**」

**© 2025-2026 YYC³ Team. All Rights Reserved.**

<sub>联系方式：<a href="mailto:admin@yanyucloud.com">admin@yanyucloud.com</a></sub>

</div>

---

> ***YanYuCloudCube***
> *言启象限 | 语枢未来*
> *Words Initiate Quadrants, Language Serves as Core for Future*
> *万象归元于云枢 | 深栈智启新纪元*
