---
doc_id: DOC-13
file: 02-开发/13-engineering-standards.md
description: YYC³ 工程规范 — 把五维五高五标五化落成可采集、可卡点、可验收的指标与工具链
title: 工程规范（五维五高五标五化落地）
author: YanYuCloudCube Team <admin@yanyucloud.com>
version: v1.0.0
created: 2026-11-23
updated: 2026-12-01
status: stable
owner: 技术委员会
upstream: [DOC-04, DOC-12]
downstream: [DOC-11, DOC-B]
tags: [工程规范, 五维, 五高, 五标, 五化, 门禁, 代码规范]
category: reference
language: zh-CN
audience: developers,tech-leads,qa
complexity: intermediate
---

<div align="center">

# 工程规范（五维五高五标五化落地）

> **_YanYuCloudCube_**
> _言启象限 | 语枢未来_
> **_Words Initiate Quadrants, Language Serves as Core for Future_**
> _万象归元于云枢 | 深栈智启新纪元_
> **_All things converge in cloud pivot; Deep stacks ignite a new era of intelligence_**

| 属性         | 值                                                                        |
| ------------ | ------------------------------------------------------------------------- |
| **文档版本** | v1.0.0                                                                    |
| **发布日期** | 2026-12-01                                                                |
| **文档性质** | 参考（Reference）：把源文档卷五的理念框图改写为可校验的工程指标与门禁配置 |
| **适用范围** | 全体开发者的编码、测试、提交、评审与 CI 门禁                              |

</div>

---

> **本文职责**：把源文档卷五「五维五高五标五化」的理念框图改写成**可采集、可卡点、可验收**的工程指标与工具链配置。凡不能落到「指标 + 阈值 + 采集方式 + 卡点位置」四要素的条目，一律不进入本文，登记为 DOC-B 的待决策问题。

---

## 📋 目录

- [1. 从理念到门禁的转换原则](#1-从理念到门禁的转换原则)
- [2. 五维评估层落地](#2-五维评估层落地)
- [3. 五高架构层落地](#3-五高架构层落地)
- [4. 五标规范层落地](#4-五标规范层落地)
- [5. 五化转型层落地](#5-五化转型层落地)
- [6. 代码规范](#6-代码规范)
- [7. 测试规范](#7-测试规范)
- [8. 提交与评审规范](#8-提交与评审规范)
- [9. 可访问性与国际化](#9-可访问性与国际化)
- [10. 安全检查清单](#10-安全检查清单)
- [11. 验收清单](#11-验收清单)
- [12. 关联文档](#12-关联文档)
- [文档追溯信息](#文档追溯信息)

---

## 1. 从理念到门禁的转换原则

### 1.1 四要素转换公式

卷五给出的每一条理念必须完成四步改写后才允许进入本文，缺少任一步视为未落地。

```text
理念条目  →  ① 指标：可被程序读取的数值或布尔量
          →  ② 阈值：通过 / 不通过的判据（含单位与窗口）
          →  ③ 采集方式：谁在什么时刻用什么工具采集
          →  ④ 卡点位置：不通过时在哪里被拦住（CI / 发布门 / 运行期告警）
```

| 原始表述（不可验收） | 改写结论（可验收） | 校验方法 |
| --- | --- | --- |
| 「响应快」 | 网关层首字节 P99 < 500ms (target) | Prometheus histogram + 发布前压测报告比对阈值 |
| 「覆盖率要高」 | 全仓语句覆盖率 > 80% (target)；`platform/`、`domain/` > 90% (target) | CI 覆盖率报告，低于阈值阻断合并 |
| 「安全要有保障」 | 高危依赖漏洞 = 0；越权用例全部返回 403 或空集 | 依赖扫描报告 + 验收 SQL 结果 |
| 「要可追踪」 | 请求与异步任务均携带 `trace_id`，日志关键字段存在率 = 100% | 日志采样断言脚本 |

### 1.2 四层与本项目的对应关系

| 层 | 源文档表述 | 本项目的落地物 | 未落地时的处理 |
| --- | --- | --- | --- |
| 五维评估层 | 时间 / 空间 / 属性 / 事件 / 关联 | §2 的指标表 | 无采集渠道的指标登记 DOC-B |
| 五高架构层 | 高可用 / 高性能 / 高安全 / 高扩展 / 高智能 | §3 的最小实现与排除项 | 排除项写入 DOC-12 版本范围 |
| 五标规范层 | 标准化 / 规范化 / 自动化 / 可视化 / 智能化 | §4 的工具链与门禁命令 | 无工具的规范降级为评审清单 |
| 五化转型层 | 流程化 / 数字化 / 生态化 / 工具化 / 服务化 | §5 的项目映射 | 与 V1 无关项（插件市场等）显式排除 |

### 1.3 指标口径纪律

1. 凡引自卷五的数值一律标注 `(target)`，禁止以任何形式表述为当前实测值。
2. 实测值只允许来自 DOC-11 的压测报告与线上监控，格式为 `(current: 数值, 采集时间)`。
3. 同一指标同时存在目标与实测时必须并列：`P99 < 500ms (target) / 320ms (current: 2026-05-20)`。
4. 平台配额类数值禁止在本文出现，一律引用 DOC-09 配额注册表。
5. **校验方法**：CI 执行 `scripts/check-metric-annotations.mjs` 扫描 `docs/`，命中 `(P99|QPS|覆盖率|命中率).{0,20}[<>]\s*\d` 且无 `(target)` 或 `(current:` 标注即构建失败。

---

## 2. 五维评估层落地

五维各给 4 个可采集指标，共 20 项。每项均具备目标值、采集方式与卡点位置；无采集渠道的指标不得进入本表。

| 维度 | 指标 | 目标值 | 采集方式 | 卡点位置 |
| --- | --- | --- | --- | --- |
| ⏱️ 时间维 | 网关首字节响应时间 | < 100ms (target) | 网关 Prometheus histogram，按 `route` 分桶 | 发布前压测报告（DOC-12 门禁） |
| ⏱️ 时间维 | 同步接口完整响应 | < 2s (target) | 同上传 histogram | 运行期告警（DOC-11） |
| ⏱️ 时间维 | 延迟分布 | P99 < 500ms (target) | `histogram_quantile(0.99, ...)` | 运行期告警 |
| ⏱️ 时间维 | 异步任务提交延迟 | < 300ms (target)，**不适用 2s 规则** | 任务创建接口计时 | CI 契约测试断言 202 且返回 `task_id` |
| 💾 空间维 | 单服务运行时内存 | < 512MB (target) | `container_memory_working_set_bytes` | K8s `resources.limits` 硬限 + 告警 |
| 💾 空间维 | 冷热数据分层 | `comments_raw` 按月分区，保留 24 个月 | PG 分区列表 + ClickHouse TTL | 迁移评审 + 月度容量巡检 |
| 💾 空间维 | 缓存命中率 | > 95% (target) | Redis `keyspace_hits/(hits+misses)` 按业务前缀拆分 | 周报表，低于阈值触发缓存键评审 |
| 💾 空间维 | GPU 显存水位 | 下发前读取实时占用，禁止双大任务同卡 | Worker 上报 + 调度器预检 | 调度器拒绝下发（OOM 雪崩防线） |
| 🏷️ 属性维 | 语句覆盖率 | > 80% (target) | Vitest coverage / go cover | PR 门禁，低于阈值阻断 |
| 🏷️ 属性维 | 关键模块覆盖率 | `platform/`、`domain/` > 90% (target) | 同上按目录拆分 | PR 门禁 |
| 🏷️ 属性维 | 高危漏洞数 | 0 | 镜像扫描 + 依赖扫描 | PR 门禁 + 每日定时扫描 |
| 🏷️ 属性维 | 技术债比例 | < 5% (target) | 静态扫描问题数 / 千行代码 | 迭代结束评审，只降不升 |
| 📝 事件维 | 全链路追踪覆盖 | 跨服务调用覆盖率 = 100% | OpenTelemetry SDK + Collector | 集成测试断言 trace 父子关系完整 |
| 📝 事件维 | 变更记录 | 每次变更可追溯到 commit 与 PR | Git + Conventional Commits | PR 门禁（标题格式检查） |
| 📝 事件维 | 操作审计 | 登录、令牌刷新、发布对账、越权尝试四类必写 | `agent_audit` 库 | 集成测试断言审计行数 = 1 |
| 📝 事件维 | 告警可达性 | P0 告警 5 分钟内触达值班人 | Alertmanager 路由 + 演练记录 | 季度告警演练，未触达即缺陷 |
| 🔗 关联维 | 依赖图谱 | 每次合并主干后自动生成 | `dependency-cruiser` / `go mod graph` | 日报，出现环即阻断 |
| 🔗 关联维 | 分层违规数 | 0（低层不得依赖高层，见 §6.2） | 静态规则断言 | PR 门禁 |
| 🔗 关联维 | 服务拓扑一致性 | 三服务 + 三队列 + 双库，与 DOC-03 一致 | OTel service map | 架构评审比对 |
| 🔗 关联维 | 变更影响评估 | 破坏性变更必须附 ADR 与迁移脚本 | PR 模板必填项 | PR 门禁（模板校验） |

**异步口径**：发布、渲染、评论分析一律「提交即返回 + 状态可查」，禁止把长任务塞进同步请求。**门禁映射要求**：本表每项卡点都必须能在 DOC-12 验收门禁中找到对应勾选项，缺项视为门禁缺口并登记 DOC-B。

---

## 3. 五高架构层落地

| 维度 | 本项目最小实现（V1 必做） | V1 不做（同步 DOC-12 排除项） | 校验方法 |
| --- | --- | --- | --- |
| 高可用 | 无状态多副本；单服务故障 30s 内迁移；令牌刷新失败率 > 10%/5min 告警；任务卡 `processing` > 10min 告警 | 多可用区容灾、跨云双活、AI 成员冗余互备 | 故障演练：随机删 Pod，断言 30s 内流量恢复 |
| 高性能 | CPU Worker（FFmpeg）与 GPU Worker（ComfyUI）分离；Redis + 进程内两级缓存；长文本 SSE 流式返回 | 自研推理加速、模型量化蒸馏 | 压测报告 + 队列消费速率曲线 |
| 高安全 | 网关租户上下文编译 + `/internal/*` 公网拦截；PG RLS（`FORCE`）+ 仓储显式 `tenantID`；令牌 ChaCha20-Poly1305，AAD 绑定 `account_id` 与 `fingerprint_hash` | RBAC + ABAC 混合模型（V1 只做 owner/admin/member/viewer） | 验收 SQL（DOC-08）+ 越权用例全绿 |
| 高扩展 | 四域独立伸缩（网关 HPA、发布 Worker KEDA 队列、GPU Worker KEDA 队列、分析查询 HPA）；`PlatformAdapter` 接口；Outbox 解耦写入 | 微服务拆分、插件市场、服务网格 | 新增平台适配器时编排层零改动（review 断言无平台 if-else） |
| 高智能 | 三阶段漏斗 + 置信度门控 + 衰减评分；拒绝理由反馈回路；`triage_model_ver` 支持版本重放 | 权重周级自调、知识图谱推理 | 抽样 100 条自动草稿的准确率抽查 + 版本对比重放 |

---

## 4. 五标规范层落地

### 4.1 工具链与门禁命令

| 五标 | 工具 | 强制范围 | 校验命令 | 卡点位置 |
| --- | --- | --- | --- | --- |
| 标准化 | OpenAPI 3.1 | `/api/v1/*` 全部对外接口 | `redocly lint openapi.yaml` | PR 门禁 |
| 标准化 | JSON Schema | 适配器载荷、Agent 结构化输出、事件 `payload` | `ajv validate -s schema/*.json` | PR 门禁 + 运行期入队校验 |
| 标准化 | 命名约定 | 目录、文件、字段、事件名（§6.3） | 自定义命名 lint | PR 门禁 |
| 规范化 | ESLint + Prettier | 全部 TS/JS 源码 | `eslint . --max-warnings=0` | PR 门禁 |
| 规范化 | Go 工具链 | Go 服务 | `gofmt -l`、`go vet` | PR 门禁 |
| 规范化 | Conventional Commits | PR 标题与合并提交 | commitlint | PR 门禁 |
| 规范化 | Vitest + Playwright | 单测与 E2E | `vitest run`、`playwright test` | PR 门禁（单测）/ 夜间（E2E） |
| 自动化 | GitHub Actions | 构建、测试、扫描、部署 | workflow 定义即代码 | 全流程 |
| 可视化 | Prometheus + Grafana | 指标与看板（DOC-11） | dashboard JSON 版本化 | 变更评审 |
| 可视化 | Mermaid | 文档内流程图 / 状态图 | GitHub 渲染 | 文档评审 |
| 智能化 | 先行指标告警 | 发布成功率、令牌刷新失败率、拒绝率、采纳率 | 告警规则即代码 | 运行期 |

### 4.2 CI 流水线阶段（顺序固定，禁止跳过）

```text
[1] install     → 依赖锁定安装
[2] lint        → eslint / gofmt / go vet / 命名 lint
[3] typecheck   → tsc --noEmit
[4] unit        → vitest run --coverage（覆盖率门禁）
[5] contract    → OpenAPI lint + 适配器契约测试
[6] integration → 容器内 PG/Redis/ClickHouse 集成（RLS、Outbox、状态机）
[7] security    → 依赖扫描 + 密钥扫描 + 镜像扫描
[8] build       → 镜像构建（体积门禁）
[9] e2e         → 夜间或发布分支触发
```

**校验方法**：任一阶段非零退出即整体失败；阶段 [4] 与 [7] 禁止设置 `continue-on-error`。

### 4.3 智能化阶段的量化触发

发布成功率（分平台）< 85%、令牌刷新失败率 > 10%（5 分钟窗口）、线索人工拒绝率 > 30%、自动草稿采纳率 < 50%、`render_queue` 积压 > 50 且不下降——五个条件任一成立时，必须同时触发「告警 + 对应收敛动作」：暂停该平台批量排期、暂停刷新 Worker 扩容、触发 triage 模型复审、暂停放开自动发送、检查 GPU Worker 扩容与卡死。校验方法：每个条件在告警规则文件中有对应条目，且删除该条目会让规则单元测试失败。

---

### 4.4 CI 阶段与仓库实物的对应

本节把 §4.2 的流水线固定到仓库中的真实命令上，避免出现「规范里一套、CI 里另一套」：

| CI 阶段 | 仓库命令 | 工作流位置 |
| --- | --- | --- |
| lint | `pnpm lint` → `scripts/lint-rules.mjs`（R1–R3） | `.github/workflows/ci.yml` verify 作业 |
| typecheck | `pnpm typecheck` | 同上 |
| unit | `pnpm test:unit` | 同上 |
| contract | `pnpm test:contract`（含 DOC-14 闭环断言） | 同上 |
| build（契约产物） | `pnpm openapi:build` | 同上 |
| verify:tenant | `pnpm verify:tenant`（V1–V3） | 同上 |
| docs | `node scripts/check-docs.mjs` + `check-docs.mjs --refs` | `ci.yml` docs 作业（windows-latest） |

> 尚未接入的是 migrate dry-run、staging e2e 与灰度发布——它们需要真实数据库与集群，V1 第 2 周接 Prisma 后补。

## 5. 五化转型层落地

| 五化 | 本项目做法（V1 可执行） | 排除项 | 校验方法 |
| --- | --- | --- | --- |
| 流程化 | 发布五态状态机 + DB 触发器；线索六态状态机；`WithTx` 事务边界 | 方法论形式化落地 | 非法状态跃迁被 DB 拒绝（验收 SQL 第 3 条） |
| 数字化 | 业务状态存 PG、指标存 ClickHouse、向量存 pgvector、事件走 Outbox | 数据湖、独立血缘平台 | 每类资产有唯一存储归属，无重复真相 |
| 生态化 | `PlatformAdapter` 接口 + 版本化开放路径（`/api/v1/`） | NPM 对外发布、插件市场 | 新平台接入只新增适配器文件 |
| 工具化 | 内部 CLI（迁移、信号回放、日志重跑）+ 仅内网调试端点 | 编辑器插件 | CLI 全部支持 `--dry-run`，且被集成测试覆盖 |
| 服务化 | K8s 四域部署、网关统一入口、配置经环境变量或 KMS | 独立服务发现与配置中心组件 | 配置项无硬编码，代码扫描零命中 |

---

## 6. 代码规范

### 6.1 目录结构

```text
apps/
├── api-gateway/         # 鉴权、租户上下文编译、配额、路由
├── publish-service/     # 发布状态机、平台适配器、账号级限流桶
├── signal-service/      # 评论入库、三阶段漏斗、线索池
├── analytics-service/   # ClickHouse 查询与看板 API
└── workers/{publish,render,token}/  # CPU 发布 / GPU 渲染 / 令牌刷新
packages/
├── contracts/           # OpenAPI、JSON Schema、事件定义
├── platform-adapters/   # tiktok / youtube / instagram 适配器
├── domain/              # 领域模型与状态机（零 IO 依赖）
└── shared/              # 日志、错误、幂等键、加解密
migrations/              # 成对 up/down
infra/                   # K8s、KEDA、告警规则即代码
```

### 6.2 分层依赖方向（单向，禁止逆向）

```mermaid
flowchart TD
    H[handler / 路由层] --> S[service / 编排层]
    S --> D[domain / 领域层]
    S --> R[repository / 仓储层]
    R --> DB[(PostgreSQL / ClickHouse)]
    S --> P[platform-adapters]
    P --> C[contracts]
    D --> C
    X[shared] -. 被所有层引用 .-> H
```

强制规则：

1. `domain/` 禁止 import 任何 IO 库（数据库驱动、HTTP 客户端、Redis SDK）。
2. `handler/` 禁止直接调用 repository，必须经过 service。
3. `platform-adapters/` 禁止 import `service/`。
4. 编排层禁止出现平台名分支（`if platform === 'tiktok'`），一律走适配器方法。

**校验方法**：`dependency-cruiser` 规则文件纳入仓库，CI 阶段 [2] 执行，违规即失败。

### 6.3 命名

| 对象 | 规则 | 示例 | 反例 |
| --- | --- | --- | --- |
| 数据库表 | 复数 snake_case | `publish_tasks` | `PublishTask` |
| 数据库列 | snake_case，时间列以 `_at` 结尾 | `token_expires_at` | `createTime` |
| 加密列 | 后缀 `_enc` | `refresh_token_enc` | `refresh_token`（明文嫌疑） |
| 事件类型 | 点分小写 | `task.published` | `TaskPublished` |
| 队列名 | snake_case，按用途 | `publish_queue:tiktok`、`render_queue` | `queue1` |
| 锁 key | 冒号分段 | `publish_lock:{account_id}` | `lock` |
| 幂等键 | `{aggregate}:{id}:{stage}` | `render:task_123:shot_07` | 随机 UUID |
| 环境变量 | 大写蛇形，前缀 `APP_` | `APP_KMS_KEY_ID` | `key` |

### 6.4 错误处理

1. 适配器必须实现 `classify_error(err) → RETRIABLE | NON_RETRIABLE | RATE_LIMITED`，编排层只消费分类结果。
2. `RATE_LIMITED` 在发布 init 端点禁止自动重试，必须携带平台 `retry_after` 或转人工。
3. `NON_RETRIABLE`（配置缺失、LoRA 文件不存在、`invalid_grant`）必须写 `fail_code` 并告警，禁止进入重试队列。
4. 禁止吞异常：捕获后必须记录结构化日志或转换为领域错误，空 `catch` 视为缺陷。
5. 错误码必须为稳定常量，禁止把平台原始报文直接透给前端。

**校验方法**：单测覆盖三个分类分支；CI 扫描空 `catch` 模式命中即失败。

### 6.5 日志

必带字段（结构化 JSON）：`trace_id`、`tenant_id`、`account_id`、`publish_id` / `platform_post_id`、`idempotency_key`。缺 `trace_id` 则评论→线索链路不可串联；缺 `tenant_id` 则无法按租户排障；缺 `publish_id` 则无法与平台对账。

禁止事项：日志中出现明文令牌、`refresh_token`、代理凭据、完整手机号或邮箱。**校验方法**：脱敏单测（构造含敏感字段的对象，断言输出已掩码）+ 采样日志字段存在率告警。

### 6.6 注释与文档

1. 对外导出函数必须写用途、参数、返回值、可能抛出的领域错误；禁止用注释复述代码。
2. 状态机跃迁、幂等键生成、衰减公式、加解密四处**必须**写「为什么这么做」并链接对应 ADR。
3. 已废弃接口标注废弃原因与替代路径，禁止直接删除以免破坏 V1 存量客户端。

### 6.7 禁止事项清单

| # | 禁止 | 替代做法 | 校验方法 |
| --- | --- | --- | --- |
| 1 | 拼接 SQL 字符串 | 参数化查询 / 查询构造器 | 静态扫描字符串拼接 SELECT |
| 2 | 业务代码直接操作密文 SQL | 统一加解密函数 | review + grep 直接赋值 `*_enc` |
| 3 | 使用超级用户连接数据库 | 非超级用户 + RLS `FORCE` | 验收 SQL 第 1 条 |
| 4 | 编排层写平台 if-else | 适配器方法 | 静态扫描平台名字面量 |
| 5 | `publish_id` 超时后重新 init | 同一 ID 继续查询 + 转人工 | 单测断言 `platform_ref` 不被清空 |
| 6 | 先使用新 token 再持久化 | 先持久化轮换结果再使用 | mock 调用顺序断言 |
| 7 | 硬编码平台配额数值 | 读 DOC-09 配额注册表 | grep 平台限额字面量 |
| 8 | 使用无时区 `TIMESTAMP` | `TIMESTAMPTZ` | 迁移 DDL 扫描 |
| 9 | 使用原生 `ENUM` | `VARCHAR + CHECK` | 迁移 DDL 扫描 |
| 10 | 用 Redis 承载唯一真相 | 数据可从 PG 重建 | 评审：任一 Redis key 的写路径可重放 |
| 11 | 自动发送评论回复 | 草稿待人工批准 | E2E 断言发送动作需人工确认 |
| 12 | 在 `domain/` import IO 库 | 依赖倒置 | dependency-cruiser |
| 13 | 吞异常 / 空 catch | 结构化日志 + 领域错误 | 静态扫描 |
| 14 | 提交密钥、令牌、证书 | KMS 或环境变量 | 密钥扫描（阶段 [7]） |

---

## 7. 测试规范

### 7.1 测试金字塔与覆盖率门禁

| 层级 | 占比目标 | 运行时机 | 最长耗时 |
| --- | --- | --- | --- |
| 单元测试 | 70% | 每次 PR | 3 分钟 |
| 集成测试 | 20% | 每次 PR（容器内） | 10 分钟 |
| E2E 测试 | 10% | 夜间 + 发布分支 | 30 分钟 |

覆盖率门禁：全仓语句覆盖率 > 80% (target)；`platform/`、`domain/` > 90% (target)；变更行覆盖率 > 80% (target)。低于阈值的 PR 阻断合并，需书面说明方可在同一 PR 中补测。**校验方法**：CI 输出三层用例数量比，偏离 ±10 个百分点即登记技术债并跟踪。

### 7.2 必须写单测的模块（缺一即阻断合并）

| 模块 | 必测内容 | 判据 |
| --- | --- | --- |
| `classify_error` | 三分类分支 + 平台特有错误码 | 分支覆盖率 100% |
| 发布状态机 | 五态跃迁矩阵，非法跃迁被拒 | 合法跃迁全通过、非法跃迁全抛错 |
| 令牌单飞刷新 | 锁内重读、先持久化后使用、`invalid_grant` 重试一次 | mock 调用顺序断言 |
| 衰减评分 | `base × ICP × exp(-λΔt)` 与半衰期边界 | 定点数值断言（5 个半衰期后趋零） |
| ICP 门控 | 门控为 0 时总分归零 | 表驱动用例 |
| 幂等键生成 | 提交 / 轮询 / 结果三阶段一致性 | 同输入同输出，不同 stage 不同输出 |
| 加解密 | AAD 不匹配解密失败、密钥版本路由 | 负向用例必测 |

### 7.3 契约测试

1. `packages/contracts` 的 OpenAPI 与 JSON Schema 是唯一真相，服务实现与客户端均以其为基准。
2. 每个 `PlatformAdapter` 必须通过同一套契约测试（validate / initiate / poll_status / classify_error），新增平台不得例外。
3. Agent 结构化输出必须以 JSON Schema 校验；校验失败时降级为「不落池 + 记录日志」，禁止裸解析。

### 7.4 集成测试（容器内真实依赖）

| 场景 | 断言 |
| --- | --- |
| RLS 隔离 | 未设置租户连接返回 0 行；跨租户查询返回 0 行 |
| Outbox 原子性 | 业务回滚时事件不产生；提交后事件必达 |
| 状态机触发器 | 跳过 `processing` 直接 `published` 抛错 |
| 幂等唯一索引 | 重复 `platform_comment_id` 插入被静默忽略 |
| 账号级串行 | 同账号并发任务仅一条进入 `processing` |
| 迁移可执行 | `up` 与 `down` 在快照副本上各执行一次 |

### 7.5 E2E 场景（最小集）

1. OAuth 授权 → 令牌加密落库 → 定时刷新 → 发布任务 → 轮询至终态 → 看板可见。
2. 评论入库 → triage 分流 → 高意向入池 → 生成草稿 → 人工批准 → 状态写回。
3. 视频任务提交 → ②阶段硬审核门拦截 → 审核通过 → 各阶段完成 → 成片可下载。

---

## 8. 提交与评审规范

### 8.1 Conventional Commits

```text
<type>(<scope>): <subject>

type   : feat | fix | perf | refactor | test | docs | build | ci | chore | revert
scope  : gateway | publish | signal | analytics | adapter | token | render | db | doc
subject: 祈使句，≤ 50 字符，不加句号
```

破坏性变更必须在 footer 写 `BREAKING CHANGE:` 并附迁移说明与 ADR 编号。

### 8.2 分支模型

```text
main        ← 保护分支，仅经 PR 合入，始终可部署
feat/*      ← 特性分支，生命周期 ≤ 5 个工作日
fix/*       ← 缺陷修复
release/v*  ← 版本冻结后创建，仅接受修复
```

**校验方法**：`main` 保护规则要求至少 1 名 Reviewer 通过、CI 全绿、无未解决评论、禁止 force push。

### 8.3 PR 检查清单（模板必填）

- [ ] 关联需求 / 缺陷编号，说明变更范围
- [ ] 未触碰与本次变更无关的文件
- [ ] 新增或修改逻辑有对应单测，覆盖率未下降
- [ ] 涉及表结构：成对迁移脚本 + 破坏性变更三步走
- [ ] 涉及接口：OpenAPI 已更新且通过 lint
- [ ] 涉及平台调用：`classify_error` 已覆盖新错误码
- [ ] 涉及租户数据：仓储签名含 `tenantID`，RLS 未被绕过
- [ ] 四条 P0 铁律未受影响，或已说明为何不影响

### 8.4 Code Review 关注点（按优先级）

| 优先级 | 关注点 | 判据 |
| --- | --- | --- |
| P0 | 令牌刷新顺序与临界区 | 先持久化后使用；锁覆盖完整刷新段 |
| P0 | `publish_id` 生命周期 | 任何路径均不得清空 `platform_ref` 后重新 init |
| P0 | 429 处理 | init 端点无自动重试 |
| P0 | 自动回复默认状态 | 草稿待批，非自动发送 |
| P1 | 租户隔离 / 幂等 / 错误分类 | 查询可追溯到 `tenant_id`；副作用有幂等键；无盲目重试 |
| P2 | 命名与分层 | 符合 §6.2、§6.3 |

---

## 9. 可访问性与国际化

### 9.1 编码与文本

1. 全链路 UTF-8：HTTP 响应头声明 charset、数据库 UTF8 编码、文件 UTF-8 无 BOM。
2. 多语言取值使用 BCP 47 标签（`en`、`es`、`ar`、`pt-BR`、`zh-CN`），禁止自造 `en_US` 风格标签。
3. 评论原文与译文分列：`content` 存原文，译文存派生字段并记录 `detected_language`，禁止覆盖原文。
4. 阿拉伯语界面必须设置 `dir="rtl"`，数字与链接使用 `dir="auto"` 包裹。
5. 截断必须按字素簇处理，禁止按字节或 UTF-16 单元截断（避免破坏 emoji 与组合字符）。
6. 界面文案禁止硬编码，键名格式 `{domain}.{component}.{element}`。

### 9.2 时区

1. 数据库一律 `TIMESTAMPTZ`，禁止无时区列（DOC-08 硬约束）。
2. 展示层按租户配置的 IANA 时区渲染，禁止使用服务器本地时区。
3. 「每日发布上限」的滚动窗口按账号所属时区计算，跨时区账号的日界必须显式传入时区参数。
4. 日志时间戳统一 UTC（RFC 3339），仅展示层做转换。**校验方法**：单测覆盖「UTC 23:30 与次日 00:30 的日界判定」；DDL 扫描禁止无时区 `TIMESTAMP`。

### 9.3 货币与数字

1. 金额以最小货币单位整数存储，并单列 `currency`（ISO 4217 三字母码）；禁止用浮点存金额。
2. 比值类指标（置信度、命中率）以定点小数存储，数据库用 `NUMERIC`，禁止 `FLOAT`。
3. 置信度展示保留 2 位小数，与 `NUMERIC(3,2)` 一致；百分比展示保留 1 位小数。

### 9.4 可访问性（前端）

1. 所有交互元素可通过键盘到达且焦点可见；表单控件必须有可关联标签。
2. 图片与视频封面必须有替代文本，装饰性元素显式标记为装饰。
3. 颜色不得作为唯一信息载体：意向等级必须同时有文本标签；对比度达到 WCAG AA。

**校验方法**：CI 运行组件级可访问性扫描，严重级别问题阻断合并；每个迭代人工抽查 ≥ 1 个核心页面。

---

## 10. 安全检查清单

| # | 检查项 | 强制要求 | 校验方法 |
| --- | --- | --- | --- |
| 1 | 依赖漏洞扫描 | 高危 = 0，中危须有处置计划 | CI 阶段 [7]（镜像 + 源码），高危及阻断合并 |
| 2 | 密钥管理 | 来自 KMS 或环境变量，禁止入库、入仓、入日志 | 密钥扫描 + 仓库历史扫描 |
| 3 | 令牌加密 | ChaCha20-Poly1305；AAD 绑定 `account_id` 与 `fingerprint_hash`；密文含 `key_version` 前缀 | 加解密单测 + 密文搬运负向用例 |
| 4 | SQL 注入 | 全部参数化，禁止字符串拼接 | 静态扫描 + 注入用例 |
| 5 | 越权（对象级） | 业务服务执行对象级授权；仓储签名含 `tenantID`；RLS `FORCE` | 租户 A 访问租户 B 资源返回 403/404 |
| 6 | 网关信任边界 | 公网 `X-Tenant-ID` 不被信任；`/internal/*` 公网拦截 | 伪造头被覆盖或拒绝；公网访问 internal 返回 403 |
| 7 | SSRF | 媒体与链接抓取必须域名白名单 + 禁止内网地址段 + 重定向次数上限 | 单测覆盖私网 IP、localhost、`169.254.*`、DNS 重绑定 |
| 8 | 上传校验 | MIME + 魔数双校验；MP4 ≤ 1GB（源文档硬限制）；扩展名不参与判断 | 单测构造伪造扩展名与超限文件 |
| 9 | 速率限制 | 按 `tenant_id` 与 `account_id` 双层限流；发布 init 按账号令牌桶 | 压测：超配额返回 429 且无副作用 |
| 10 | 日志与审计脱敏 | 敏感字段掩码；四类审计事件必写 | 脱敏单测 + 审计断言 |
| 11 | 向量检索隔离 | 检索 SQL 强制 `tenant_id` 过滤且先于向量排序 | review 断言 + 跨租户检索返回空集 |
| 12 | 数据库权限 | 应用使用非超级用户；迁移账号与运行账号分离 | 验收 SQL + 权限清单核对 |
| 13 | 备份与恢复 | 每日全量 + 增量；恢复演练每季度一次 | 演练记录达标记事 |

> 整体校验方法：13 项在发布分支上逐项签字，任一项未通过禁止发布；签字记录归档到该次发布单。

---

## 11. 验收清单

- [ ] 每条理念条目均具备「指标 + 阈值 + 采集方式 + 卡点位置」四要素
- [ ] 所有引自卷五的数值均标注 `(target)`，无伪装为实测值
- [ ] §2 五维共 20 个可采集指标，每维 4 项，均有采集工具与卡点
- [ ] §3 五高每维均有「V1 必做」与「V1 不做」两栏，排除项已同步 DOC-12
- [ ] §4 五标每项工具均有可执行校验命令，并落在固定 CI 阶段
- [ ] §5 五化每项给出本项目做法，与 V1 无关项已显式排除
- [ ] §6.7 禁止事项 14 条，每条有校验方法
- [ ] §7 金字塔比例、必测模块、覆盖率阈值与门禁行为齐全
- [ ] §8 PR 模板与 Review 关注点覆盖四条 P0 铁律
- [ ] §9 时区 / 货币 / 编码规则与 DOC-08 的 DDL 硬约束一致
- [ ] §10 安全清单 13 项均有可执行校验方法
- [ ] 全文无编造的第三方版本号、配额、价格；配额类指向 DOC-09 配额注册表
- [ ] 全文无「应该 / 建议 / 尽量 / 可以考虑」等无法验收的措辞

---

## 12. 关联文档

| 文档 | 关系 | 说明 |
| --- | --- | --- |
| DOC-04 技术栈框架核心 | 上游 | 本文工具链的选择依据与版本边界由 DOC-04 决定 |
| DOC-12 迭代路线图与验收门禁 | 上游 | 本文门禁项是 DOC-12 验收门禁在执行层的落地形式 |
| DOC-11 DevOps 与可观测性 | 下游 | §2、§4 的采集与告警由 DOC-11 实现并回填实测值 |
| DOC-B 架构决策记录 | 下游 | 指标口径争议与不可照搬条目登记为 ADR 或待决策问题 |
| DOC-07 API 路由规范 | 参照 | 命名、版本化、`/internal/*` 语义与 §6.3、§10 一致 |
| DOC-08 数据架构 | 参照 | `TIMESTAMPTZ`、`VARCHAR + CHECK`、RLS 模板与 §9、§10 一致 |
| DOC-09 平台适配与配额治理 | 参照 | 平台配额与 `classify_error` 错误码注册表来源 |
| DOC-A 术语表 | 参照 | 本文工程术语定义以 DOC-A 为准 |

---

> 本文为 L3 实现层文档，变更频率高（周级）、变更代价低。任何对 §6.7、§8.4、§10 的修改必须在同一 PR 中更新对应校验脚本，禁止只改文字不改校验。

---

## 文档追溯信息

| 属性     | 值                                                           |
| -------- | ------------------------------------------------------------ |
| 文档版本 | v1.0.0                                                       |
| 创建日期 | 2026-11-23                                                   |
| 更新日期 | 2026-12-01                                                   |
| 文档状态 | stable                                                       |
| 维护团队 | YanYuCloudCube Team                                          |
| 关联文档 | DOC-04、DOC-07、DOC-08、DOC-09、DOC-11、DOC-12、DOC-A、DOC-B |

---

<div align="center">

> 「**_YanYuCloudCube_**」言启象限 | 语枢未来
> 「**_Words Initiate Quadrants, Language Serves as Core for the Future_**」
> 「**_All things converge in cloud pivot; Deep stacks ignite a new era of intelligence_**」

**© 2025-2026 YYC³ Team. All Rights Reserved.**

</div>
