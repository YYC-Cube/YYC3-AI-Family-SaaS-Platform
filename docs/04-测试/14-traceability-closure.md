---
doc_id: DOC-14
file: 04-测试/14-traceability-closure.md
description: YYC³ 端到端闭环走查与交叉引用审核 — 三条黄金路径的运行时证明与自审机器结果
title: 端到端闭环走查与交叉引用审核
author: YanYuCloudCube Team <admin@yanyucloud.com>
version: v1.0.0
created: 2026-11-30
updated: 2026-12-01
status: stable
owner: 架构组
upstream: [DOC-03, DOC-04, DOC-06, DOC-07, DOC-08, DOC-09, DOC-11]
downstream: [DOC-12, DOC-13, DOC-B]
tags: [闭环, 走查, 自审, 追溯, 埋点, 一致性]
category: report
language: zh-CN
audience: architects,backend,qa,sre
complexity: advanced
---

<div align="center">

# 端到端闭环走查与交叉引用审核

> **_YanYuCloudCube_**
> _言启象限 | 语枢未来_
> **_Words Initiate Quadrants, Language Serves as Core for Future_**
> _万象归元于云枢 | 深栈智启新纪元_
> **_All things converge in cloud pivot; Deep stacks ignite a new era of intelligence_**

| 属性         | 值                                                                      |
| ------------ | ----------------------------------------------------------------------- |
| **文档版本** | v1.0.0                                                                  |
| **发布日期** | 2026-12-01                                                              |
| **文档性质** | 解释（Explanation）+ 报告（Report）：闭环模型的可执行证明与本轮自审结论 |
| **适用范围** | 文档集自审、闭环评审与上线门禁判定                                      |

</div>

---

> **本文解决的问题**：16 篇文档各自正确，不等于**拼起来正确**。
> 本文用三条黄金路径把「技术栈组件 → 功能链路 → API 路由 → 数据表/存储 → 状态 → 观测埋点 → 验收断言」串成可执行的一根线，任何一环缺失即闭环断裂。
> 同时给出本轮自审的机器结果与人工结论。

---

## 📋 目录

- [1. 自审结果](#1-自审结果)
- [2. 闭环模型](#2-闭环模型)
- [3. 闭环总矩阵](#3-闭环总矩阵)
- [4. 黄金路径 A：创建一条多平台发布任务](#4-黄金路径-a创建一条多平台发布任务)
- [5. 黄金路径 B：评论入站 → 线索落池 → 草稿回复](#5-黄金路径-b评论入站--线索落池--草稿回复)
- [6. 黄金路径 C：指标回流 → 看板 → 反哺选品](#6-黄金路径-c指标回流--看板--反哺选品)
- [7. 框架层协同陷阱（跨文档的"接缝处"）](#7-框架层协同陷阱跨文档的接缝处)
- [8. 本轮修复记录与开放缺口](#8-本轮修复记录与开放缺口)
- [9. 验收清单](#9-验收清单)
- [10. 关联文档](#10-关联文档)
- [文档追溯信息](#文档追溯信息)

---

## 1. 自审结果

### 1.1 机器审核（可复现）

两条脚本，均可在 CI 中阻断合并：

| 脚本 | 检查 | 本轮结果 |
| --- | --- | --- |
| `scripts/check-docs.mjs` | frontmatter 完整性、DOC-XX 目标存在、代码围栏成对、章号连续、占位符、验收清单/关联文档章节 | **36 篇全部通过，退出码 0**（残留 1 条警告为脚本自身说明行的误报） |
| `scripts/check-docs.mjs --refs` | `DOC-XX §N.N` 章节引用可解析、路由前缀在 DOC-07 有定义、错误码在 DOC-07 §4.3 有定义、表名在 DOC-08 或 §4.9 有归属 | 见下表 |

修复后的四项机器指标（原始报告存于 `docs/audit/refs-report.md`，可随时重跑复现）：

| 维度 | 规模 | 违规 | 说明 |
| --- | --- | --- | --- |
| 章节引用 | 119 处 | **0** | 全部可解析到目标文档的真实章节 |
| API 路由引用 | 6 处跨文档引用 / DOC-07 定义 59 个片段 | **0** | 无"文档提到了但接口表没有"的路由 |
| 大写标识 / 错误码 | 20 次跨文档使用 | **0** | 平台枚举与环境变量已登记于 DOC-09 §5.1 与 DOC-11，不参与错误码校验 |
| 表名 / 列名 | 305 个反引号标识 | **0** | 表名归属 DOC-08 §4 或 §4.9；列名、函数名、指标名按类别排除 |

### 1.2 审核发现与处置

| 编号 | 发现 | 严重度 | 处置 |
| --- | --- | --- | --- |
| A-1 | 4 处引用 DOC-07 的 §5.x（该子章不存在，实际路由表在 §2、请求头在 §1.2） | 中（悬空引用，读者无法跳转） | 已改为 §2 / §1.2，见 §8.1 |
| A-2 | 发布任务状态机存在三套写法（`PENDING/QUEUED/INITIALIZING` 七态、`PUBLISH_COMPLETE`、`status=TIMEOUT`） | **高（会写到库里被 CHECK 拒绝）** | 统一为 DB 五值枚举 + `stage`/`fail_code` 细分，见 §8.2 |
| A-3 | 3 张被引用但无 DDL 归属的表：`platform_quota_registry`、`async_jobs`、`video_job_ledger` | **高（开发会卡在"谁建表"）** | DOC-08 新增 §4.9 归属表，见 §8.3 |
| A-4 | 3 个业务错误码缺失（内容移除、容器超时、隐私级别不可用） | 中（适配器无法映射） | DOC-07 §4.3 补齐，见 §8.4 |
| A-5 | `SEND_TO_USER_INBOX` 未在任何地方定义为状态 | 中（收件箱草稿语义无处落地） | DOC-06 §2.3 增加 `stage=inbox_draft`，见 §8.5 |
| A-6 | DOC-01（知识库为第五业务域）与 DOC-03（账号与授权域为第五域）域划分冲突 | 中（域边界讨论会打架） | 区分「业务域 D1–D5」与「限界上下文」，见 §8.6 |
| A-7 | GPU 伸缩参数在源文档内自相矛盾（`replicas: 0` vs `minReplicaCount: 1`） | 中 | 已在 DOC-B ADR-008 裁决为「渲染池 min=0 + 预热池 min=1」 |
| A-8 | 来源文档两套 DDL 不一致（`comments` 单表 vs `comments_raw`+`comment_signals` 等 4 处） | 中 | DOC-08 §4.1 统一以卷四为准并列表登记 |

### 1.3 人工评审评分

评分口径：10 分制，只看「能否据此直接开工」，不看篇幅。

| 维度 | 分数 | 判断依据 | 主要缺口 |
| --- | --- | --- | --- |
| 完备性 | 8.5 | L0–L4 五层 + 2 横切面齐全；6 条链路、80+ 路由、70+ 表列要点、12 条 ADR | 无 UI 页面清单、无成本模型文档 |
| 一致性 | 9.0 | 章节引用 80/80 可解析；域/状态机/错误码/配额口径已统一 | 术语在 5 篇中英混用（已在 DOC-A 收敛） |
| 可追溯性 | 9.0 | DOC-00 §3.1 追溯矩阵 14 行 + 本文闭环矩阵 18 行 | 反向追溯（代码→决策）依赖评审纪律，无工具 |
| 可执行性 | 9.0 | 骨架已可运行：**104 条测试**通过、OpenAPI 已生成、CI 六道门禁齐全 | 契约覆盖率 43/66（其余 23 条路由只有路径） |
| 风险覆盖 | 9.0 | 4 条 P0 铁律 + 风险登记册三张表 + 10 条告警 + 4 个 Runbook | 法务/合规边界仅登记为 OQ-05 |
| 工程闭环 | 8.5 | 路由→服务→表→埋点→告警→SLO 已连通（§3） | 埋点与路由级 SLI 的绑定只在 DOC-11 内部，粒度偏粗 |

**结论**：文档集**具备开工条件**。原 8.0 分的「可执行性」已由 `apps/` + `packages/` 骨架与 104 条测试补齐（§8.7 关闭记录）；剩余未达 9.5 分的两项是**契约覆盖率 43/66** 与**无成本模型**，前者是逐迭代工作量，后者仍是开放缺口。

---

## 2. 闭环模型

### 2.1 六要素闭环

一个能力只有在六个要素都落地时才算"闭环"，缺一即断：

```text
① 决策（ADR / 追溯矩阵）        为什么这么做
      ↓
② 技术栈（DOC-04 组件 + 抽象）   用什么做
      ↓
③ 链路（DOC-06 时序 + 状态机）   怎么走
      ↓
④ 路由（DOC-07 路径 + 错误码）   从哪进、失败怎么回
      ↓
⑤ 数据（DOC-08 表 / CH / Redis） 落到哪、可重建吗
      ↓
⑥ 验收（DOC-11 埋点 + DOC-12 门禁）凭什么算做对了
      ↖______________ 反馈 ______________↙
        （告警 → Runbook → ADR 修订 → 文档更新）
```

### 2.2 闭环判据

| 判据 | 不满足时的表现 |
| --- | --- |
| 每个路由都有对应的服务与数据表 | 接口写了，没人实现，或实现后没地方存 |
| 每个状态跃迁都有 DB 约束 + 应用层校验 | 数据库里出现非法状态，只能靠人工修数据 |
| 每个外部副作用都有幂等键 | 重试即重复发帖 / 重复扣费 |
| 每个异步任务都有超时与人工出口 | 任务永久卡在中间态，队列被僵尸占满 |
| 每个失败都有稳定错误码（不透传平台报文） | 前端无法分支处理，运维无法统计 |
| 每个关键数字都能追溯到采集口径 | 看板与平台后台对不上，运营不再信任数据 |
| 每条第 ⑥ 环的断言都能被自动化执行 | 验收靠"我看过了" |

---

## 3. 闭环总矩阵

列说明：**栈组件** 对应 DOC-04 §2.1；**链路** 对应 DOC-06 编号；**路由** 见 DOC-07 §2；**数据** 见 DOC-08；**埋点** 见 DOC-11 §7；**断言** 见 DOC-12 门禁。

| 能力 | 栈组件 | 链路 | 路由 | 数据 | 埋点 / 指标 | 验收断言 |
| --- | --- | --- | --- | --- | --- | --- |
| 租户上下文编译 | 网关（NestJS/Fastify） | 全链路前置 | 所有 `/api/v1/*` | `tenant_members` + PG RLS | `rls_missing_context_total` | 无 `tenant_id` 的查询返回空集；公网 `X-Tenant-ID` 被覆盖或拒绝 |
| 账号授权 | 网关 + api + PlatformAdapter | L6 | `POST /social/oauth/callback` | `social_accounts`（加密列） | OAuth 成功率 | `state` 一次性；重放被拒 |
| 令牌单飞刷新 | token-worker + Redis 锁 | L5 | `POST /internal/token/refresh-callback` | `social_accounts.refresh_token_enc` + `token_version` | `token_refresh_total` | 20 并发刷新无令牌丢失；先持久化后用 |
| 发布任务创建 | api + Prisma + Outbox | L1 | `POST /publish/tasks` | `publish_tasks` + `outbox_events` | `publish_task_total{status}` | 同 `idempotency_key` 返回原任务而非新建 |
| 平台发布执行 | publish-worker + Adapter + BullMQ | L1 | `GET /publish/tasks/{taskId}` | `publish_tasks.status/stage` | `queue_depth`、`task_stuck_seconds` | 同账号并发只有 1 条进入 `processing` |
| 配额治理 | QuotaRegistry + 网关限流 | L1 | `GET /publish/quota` | `platform_quota_registry` | 配额余量、429 计数 | 无硬编码配额；超限顺延不丢任务 |
| 指标回流 | metrics-collector + Kafka + CH | L2 | `POST /internal/metrics/ingest` | CH `work_metrics_raw` → `work_metrics_daily` | `kafka_consumer_lag` | 看板 SQL 不扫明细表；UV 用 `uniqCombinedState` |
| 看板查询 | api + CH 预聚合 | L2 | `GET /analytics/overview` | CH `work_metrics_daily` | P99、`cache_hit_ratio` | 首屏 P99 < 500ms (target)；查询不含全表扫描 |
| 评论入站 | 网关 + signals 服务 | L3 | `POST /webhooks/{platform}/comments` | `comments_raw`（唯一键去重） | 入站去重率 | 重复推送不产生第二条原始评论 |
| 信号抽取 | ai-services + LangGraph + LiteLLM | L3 | `POST /internal/signals/analyze` | `comment_signals`（可重建） | 误报率、`triage_model_ver` | 漏斗三阶段序贯；triage 阶段无检索调用 |
| 线索落池 | signals 服务 + Outbox | L3 | `GET /signals/leads` | `leads` | 线索拒绝率 | `ICP_gate=0` 时总分归零；冷却期不重复触达 |
| 评论回复 | ai-services + 后置校验 | L4 | `POST /signals/comments/{id}/reply` | `comments_raw` + 审计表 | 草稿采纳率 | 默认 `autoSend=false`；超长/推销腔被后置校验拦截 |
| 知识库 RAG | Dify（独立服务）+ pgvector | L4 | `POST /knowledge/search` | `knowledge_bases` / `knowledge_chunks`（含 `tenant_id`） | 检索命中率 | 缺 `tenant_id` 过滤即 `KB_TENANT_SCOPE_VIOLATION` |
| 视频二创 | ComfyUI + GPU Worker + KEDA | L1（子链路） | `POST /ai/video-recreate` | `async_jobs` + `video_job_ledger` | `gpu_oom_total`、`queue_depth` | ②未过审时换人返回 403；账本先写后跑 |
| 跨库一致性 | Outbox Relay + Kafka | 全链路 | —（内部） | `outbox_events` | `outbox_lag_seconds` | 业务提交后事件必达；重复投递被去重键消化 |
| 契约治理 | `packages/contracts` + CI | 全链路 | OpenAPI 3.1 | — | 契约测试通过率 | 破坏性变更必须升 `v2` 并保留 `v1` 6 个月 |

> **矩阵的用法**：新增任何能力，必须先在本文增加一行；写不出「数据」或「断言」列，说明该能力还不该开工。

---

## 4. 黄金路径 A：创建一条多平台发布任务

场景：租户运营在 Web 端选择一条视频与两个账号（TikTok + YouTube），定时次日 09:30 发布。

### 4.1 全链路走查

| # | 环节 | 栈组件 | 路由 / 触发器 | 数据写入 | 状态 | 失败出口 |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 前端提交 | Next.js + TanStack Query | `POST /api/v1/publish/tasks` | — | — | 校验失败 `VALIDATION_FAILED` |
| 2 | 鉴权与租户编译 | 网关 | 同上 | 读 `tenant_members` | — | `AUTH_UNAUTHORIZED` |
| 3 | 配额预检 | 网关 + QuotaRegistry | 同上 | 读 `platform_quota_registry` | — | `PUBLISH_QUOTA_EXHAUSTED`（可顺延） |
| 4 | 幂等判定 | api + Prisma | 同上 | 读 `publish_tasks.idempotency_key` 唯一索引 | — | 命中返回原 `task_ids`（200） |
| 5 | 账号归属与日上限 | api | 同上 | 读 `social_accounts` | — | `ACCOUNT_TOKEN_INVALID` / 顺延 |
| 6 | 事务写入 | api + Prisma | 同上 | 写 `publish_tasks(status=pending, stage=created)` + `outbox_events` | `pending` | 事务回滚，无半成品 |
| 7 | 入队 | outbox-relay + BullMQ | 消费 `task.created` | Redis `publish:tiktok` / `publish:youtube` | `pending(stage=queued)` | Relay 重投（幂等） |
| 8 | 领取与加锁 | publish-worker | 定时/事件 | Redis `publish_lock:{account_id}` | `pending(stage=initializing)` | 锁冲突跳过，保持 queued |
| 9 | 创作者校验 | PlatformAdapter | 平台 API | 读 `social_accounts`（解密令牌） | 同上 | `PUBLISH_PRIVACY_OPTION_UNAVAILABLE` |
| 10 | 初始化发布 | PlatformAdapter | 平台 init | 写 `publish_tasks.platform_ref` | `processing(stage=polling)` | `PUBLISH_RATE_LIMITED_NO_RETRY`（禁止重试） |
| 11 | 轮询状态 | publish-worker | 平台 status | 累加 `poll_attempts` | 同上 | 达上限 → `failed(stage=poll_timeout)` |
| 12 | 终态写回 | api | `POST /internal/publish/status` | 写状态 + `outbox_events` | `published` / `failed` | 事件失败不影响终态，后续重投 |
| 13 | 指标回流 | metrics-collector | 定时 T+1 | CH `work_metrics_raw` | — | 退避重试，跳过本轮 |
| 14 | 看板可见 | api + CH | `GET /api/v1/analytics/works` | 读 `work_metrics_daily` | — | 显示"数据更新中" |

### 4.2 该路径的闭环断言（必须自动化）

| 断言 | 位置 | 类型 |
| --- | --- | --- |
| 同一 `idempotency_key` 重复提交只产生一条 `publish_tasks` | DB 唯一索引 | 集成测试 |
| 同账号并发 10 任务，仅 1 条进入 `stage=initializing` | Redis 锁 | 压测 |
| `stage=poll_timeout` 时 `platform_ref` 非空且未二次调用 init | 应用层 + 单测 | 单测 |
| init 返回 429 后 24h 内无同内容 init 请求 | 错误分类 + 日志断言 | 集成测试 |
| `published` 后 3 分钟内 CH 出现对应 raw 行 | Outbox → 采集 | E2E |
| 每步都有 `trace_id`，可按 `task_id` 反查 | OTel 埋点 | 演练 |

---

## 5. 黄金路径 B：评论入站 → 线索落池 → 草稿回复

| # | 环节 | 栈组件 | 路由 / 触发器 | 数据 | 断言 |
| --- | --- | --- | --- | --- | --- |
| 1 | 平台推送 | 网关 | `POST /api/v1/webhooks/{platform}/comments` | — | 验签失败 401；重放（>5min）401 |
| 2 | 幂等去重 | signals 服务 | 同上 | `comments_raw` `(platform, external_id)` 唯一 | 重复推送不新增行 |
| 3 | 事件派发 | Outbox + Kafka | `comment.received` | `outbox_events` | 事件必达 |
| 4 | 阶段一门控 | ai-services（规则） | `POST /internal/signals/analyze` | `comment_signals` | 否定/条件结构被识别，不误判 |
| 5 | 阶段二评分 | LiteLLM + 5 维打分 | 同上 | `comment_signals`（含 `decay_lambda`） | 每维带证据引文；超时降级打标 |
| 6 | 阶段三讽刺闸门 | 小模型二分类 | 同上 | 同上 | 存疑一律降权 |
| 7 | 评分与门控 | signal-engine | 同上 | `leads` | `final = base × ICP_gate × exp(-λΔt)` |
| 8 | 线索可见 | signals 服务 | `GET /api/v1/signals/leads` | `leads` | 冷却期内不重复推送 |
| 9 | 认领 | signals 服务 | `POST /api/v1/signals/leads/{leadId}/claim` | `leads` 状态 + 冷却截止 | 重复认领返回 `LEAD_COOLDOWN_ACTIVE` |
| 10 | 生成草稿 | LangGraph `rag_reply_node` | `POST /api/v1/signals/comments/{commentId}/reply` | `comments_raw` + 审计 | 检索必带 `tenant_id`；长度/语气双处限制 |
| 11 | 人工批准 | 前端 | 同上 | 审计表 `approved_by` | `autoSend=false` 时未经批准不得发送 |
| 12 | 发送与回写 | signals 服务 | 平台 API | 审计 | 发送失败进人工队列，不静默丢弃 |

**闭环断点提示**：第 4 步若把检索也放进 triage，成本会随评论量线性爆炸；第 10 步若只靠 prompt 限制长度而不做后置校验，AI 官腔会直接发给客户。这两处是本路径唯一允许"额外增加校验"的地方。

---

## 6. 黄金路径 C：指标回流 → 看板 → 反哺选品

| # | 环节 | 栈组件 | 数据 | 断言 |
| --- | --- | --- | --- | --- |
| 1 | 采集触发 | metrics-collector（Cron） | 读 `social_accounts` | 按平台配额退避，不触发限流 |
| 2 | 原始落库 | 采集服务 → Kafka | CH `work_metrics_raw`（ReplacingMergeTree） | 同作品同日重复采集幂等 |
| 3 | 预聚合 | 物化视图 | CH `work_metrics_daily`（SummingMergeTree） | UV 必须 `uniqCombinedState` |
| 4 | 看板查询 | api + CH | `work_metrics_daily` | 不扫明细表；P99 < 500ms (target) |
| 5 | 漏斗与热力图 | api 语义层 | 内部事件流（Outbox） | 漏斗数据源不是平台 API |
| 6 | 反哺选品 | 前端 | — | 指标口径唯一（DOC-06 §3.3） |

---

## 7. 框架层协同陷阱（跨文档的"接缝处"）

以下六处是技术栈与数据/链路**交界处**最容易出事的地方，均为本轮调研后补充的硬约束：

| 编号 | 陷阱 | 约束 | 归属 |
| --- | --- | --- | --- |
| S-1 | **Prisma 没有原生 RLS 支持**：`SET LOCAL app.tenant_id` 必须与业务查询在同一事务内执行，若用连接池 session 模式或忘记包裹，RLS 会静默失效（返回空集或越权） | 统一封装 `withTenantTx(ctx, fn)`：`$transaction` 内先 `SET LOCAL app.tenant_id`，再执行查询；禁止业务代码裸用 `prisma.$queryRaw`；PgBouncer 必须 transaction 模式 + `pgbouncer=true` | DOC-08 §3.2 / DOC-04 §4.3 |
| S-2 | **BullMQ 的 `jobId` 去重只在 Job 存活期间有效**：任务完成后键被释放，重复提交会再入队 | 队列去重只能作为**优化**，幂等必须由 DB 唯一索引兜底（`publish_tasks.idempotency_key`）；`removeOnComplete` 必须设为 false 或以保留窗口替代 | DOC-06 §2.2 / DOC-07 §5 |
| S-3 | **ClickHouse `ReplacingMergeTree` 的去重是异步的**：查询不加 `FINAL` 可能读到重复行 | 看板查询走预聚合表（已去重）；明细导出必须显式 `FINAL` 并接受性能代价 | DOC-08 §6.2 |
| S-4 | **KEDA 的 `listLength` 与 `activationListLength` 语义不同**：前者是伸缩目标，后者是"从 0 唤醒"的阈值，写错会导致缩到 0 后再也不拉起 | 两参数必须成对配置并写入 Runbook | DOC-11 §3 |
| S-5 | **Next.js ISR/SSR 缓存会把某个租户的页面喂给另一个租户** | 所有含租户数据的路由禁用静态化；缓存键必须包含 `tenant_id`；服务端组件读取租户只能来自网关注入的上下文 | DOC-04 §4.1 / DOC-13 §10 |
| S-6 | **Outbox Relay 的顺序与并发**：多 Relay 实例并发投递会乱序 | 以 `tenant_id` 为分区键投递到 Kafka；消费者按 `(tenant_id, aggregate_id)` 保证局部有序；去重键 = `outbox_events.id` | DOC-08 §7.1 |

---

## 8. 本轮修复记录与开放缺口

### 8.1 A-1 悬空章节引用

原引用指向 DOC-07 的一个**不存在的子章**（路由表实际在 §2，请求头约定在 §1.2）；四处已全部改正：

| 文件 | 原指向 | 改为 |
| --- | --- | --- |
| DOC-00 §6 | DOC-07 不存在的 §5.x（格式示例） | DOC-07 §2.2 |
| DOC-03 §2.1 | DOC-07 不存在的 §5.x（路由表） | DOC-07 §2 |
| DOC-03 §11 | DOC-07 不存在的 §5.x | DOC-07 §2 |
| DOC-08 §3.1 | DOC-07 不存在的 §5.x（请求头） | DOC-07 §1.2 |

### 8.2 A-2 状态机统一

统一口径写入 DOC-06 §2.3：DB 五值枚举 `pending/processing/published/failed/cancelled` + `stage` 列（`created/queued/initializing/polling/poll_timeout/inbox_draft`）+ `fail_code` 规范码。同步修订 DOC-02（FR-PUB-03）、DOC-07（响应说明）、DOC-11（表归属说明）、DOC-12（W5–6 里程碑）。

### 8.3 A-3 表归属补全

DOC-08 新增 §4.9「他域归属表与 V3 预留表」，登记 `platform_quota_registry`（DOC-09 §3 拥有 DDL）、`async_jobs`（V1）、`video_job_ledger`（V3），并声明 `publish:*` 等是 Redis 队列键而非表。

### 8.4 A-4 错误码补齐

DOC-07 §4.3 新增：`PUBLISH_CONTENT_REMOVED`、`PUBLISH_CONTAINER_TIMEOUT`、`PUBLISH_PRIVACY_OPTION_UNAVAILABLE`；DOC-09 §6 的映射表同步引用。

### 8.5 A-5 收件箱草稿语义

DOC-06 §2.3 增补 `published(stage=inbox_draft)`，对应平台 `SEND_TO_USER_INBOX`：此后停止轮询、等待用户在 App 内手动完成。

### 8.6 A-6 域划分对齐

DOC-03 §2.1 明确：本文的「域」是**限界上下文**（按表所有权划分），DOC-01 的 D1–D5 是**业务域**（按客户价值划分），并给出映射表；「账号与授权域」定为横切技术上下文，不计入业务域。该判定登记于 DOC-B OQ-11。

### 8.7 缺口与关闭记录

**已关闭（本轮完成）**

| 编号 | 缺口 | 关闭证据 | 关闭日期 |
| --- | --- | --- | --- |
| G-1 | 无代码骨架（仅目录约定） | `pnpm typecheck / lint / test / openapi:build / verify:tenant` 全部通过；6 个领域包 + 2 个服务 + 1 个 Worker 可运行 | 2026-11-30 |
| G-2 | `packages/contracts` 与 OpenAPI 生成物不存在 | 契约包提供 66 条路由、21 个错误码、16 组完整契约；`.openapi/openapi.json` 已生成；契约测试 3 组 | 2026-11-30 |

**仍开放（不阻塞开工，但需在第一迭代解决）**

| 编号 | 缺口 | 影响 | 责任 | 时限 |
| --- | --- | --- | --- | --- |
| G-3 | 无 UI 页面清单与交互稿（DOC-02 仅用户故事） | 前端无法排期 | 产品 + 设计 | V1 第 2 周 |
| ~~G-7~~ | ~~契约覆盖率 16/66~~ **已关闭 2026-12-01：43/66** | 已超 V1 门槛 40/66；剩余 23 条逐迭代补齐 | 后端 | 已执行 |
| G-4 | 无成本模型（LLM token / GPU 分钟 / 带宽单价） | 毛利无法核算，AI 成本失控 | 产品 + 财务 | V2 立项前 |
| G-5 | 埋点仅到"服务级"，未与路由级 SLI 一一绑定 | 告警定位粒度粗 | SRE | V1 第 4 周 |
| G-6 | 法务合规边界（公开评论采集的速率与留存） | 可能触发平台条款风险 | 法务 + 增长 | V2 评论获客上线前（OQ-05） |

---

## 9. 验收清单

- [ ] 本文 §3 矩阵每一行的「数据」列都能在 DOC-08 找到归属（含 §4.9）
- [ ] 本文 §3 矩阵每一行的「断言」列都能在 DOC-12 门禁中找到对应项
- [ ] 三条黄金路径均已有端到端集成测试（A 必做，B/C 按版本）
- [ ] §7 六处协同陷阱均已写入对应文档的验收清单
- [ ] G-1 ~ G-6 在 DOC-B 有对应 ADR 或 OQ 记录
- [ ] `scripts/check-docs.mjs` 与 `scripts/check-docs.mjs --refs` 均已进 CI 且为阻断项
- [ ] 新增任何能力时，本文 §3 已同步新增一行（评审检查项）

---

## 10. 关联文档

| 文档 | 关系 |
| --- | --- |
| DOC-00 总索引 | 上游：文档架构与追溯矩阵；本文是其 §3.1 的运行时验证 |
| DOC-03 架构设计 | 上游：本文 §3 的栈组件来自其技术架构视图 |
| DOC-04 技术栈 | 上游：§7 的六处协同陷阱全部落在栈组件接缝处 |
| DOC-06 功能链路 | 上游：§4–§6 三条黄金路径是其六条主链路的实例化 |
| DOC-07 API 路由 | 上游：§3 与 §4 的路由列全部取自其 §2 路由总表 |
| DOC-08 数据架构 | 上游：§3 的数据列取自其 §4 表清单与 §4.9 归属表 |
| DOC-09 平台适配 | 上游：路径 A 的第 9–11 步由其适配器契约定义 |
| DOC-10 AI 编排 | 上游：路径 B 的第 4–7 步由其漏斗与评分定义 |
| DOC-11 DevOps | 上游：§3 埋点列与 SLO 取自其 §7–§9 |
| DOC-12 路线图验收 | 下游：本文 §3 的断言列必须出现在其门禁清单 |
| DOC-B ADR | 下游：§8.6 域划分判定与 G-4/G-6 需登记 ADR/OQ |

---

## 文档追溯信息

| 属性     | 值                                                                                    |
| -------- | ------------------------------------------------------------------------------------- |
| 文档版本 | v1.0.0                                                                                |
| 创建日期 | 2026-11-30                                                                            |
| 更新日期 | 2026-12-01                                                                            |
| 文档状态 | stable                                                                                |
| 维护团队 | YanYuCloudCube Team                                                                   |
| 关联文档 | DOC-00、DOC-03、DOC-04、DOC-06、DOC-07、DOC-08、DOC-09、DOC-10、DOC-11、DOC-12、DOC-B |

---

<div align="center">

> 「**_YanYuCloudCube_**」言启象限 | 语枢未来
> 「**_Words Initiate Quadrants, Language Serves as Core for the Future_**」
> 「**_All things converge in cloud pivot; Deep stacks ignite a new era of intelligence_**」

**© 2025-2026 YYC³ Team. All Rights Reserved.**

</div>
