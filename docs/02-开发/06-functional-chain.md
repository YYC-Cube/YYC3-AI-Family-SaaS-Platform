---
doc_id: DOC-06
file: 02-开发/06-functional-chain.md
description: YYC³ 功能链路逻辑说明 — 六条主链路的触发、步骤、状态机、失败点与降级
title: 功能链路逻辑说明
author: YanYuCloudCube Team <admin@yanyucloud.com>
version: v1.0.0
created: 2026-11-23
updated: 2026-12-01
status: stable
owner: 后端架构组
upstream: [DOC-02, DOC-03, DOC-04]
downstream: [DOC-07, DOC-08, DOC-09, DOC-10]
tags: [链路, 时序, 状态机, 幂等, 降级]
category: design
language: zh-CN
audience: backend,frontend,qa
complexity: intermediate
---

<div align="center">

# 功能链路逻辑说明

> **_YanYuCloudCube_**
> _言启象限 | 语枢未来_
> **_Words Initiate Quadrants, Language Serves as Core for Future_**
> _万象归元于云枢 | 深栈智启新纪元_
> **_All things converge in cloud pivot; Deep stacks ignite a new era of intelligence_**

| 属性         | 值                                                                      |
| ------------ | ----------------------------------------------------------------------- |
| **文档版本** | v1.0.0                                                                  |
| **发布日期** | 2026-12-01                                                              |
| **文档性质** | 解释（Explanation）：说明系统内部一次业务动作从触发到落库的完整行走路径 |
| **适用范围** | 六条主链路的开发、联调与验收（V1–V3 分版本适用）                       |

</div>

---

> 本文描述**系统内部一次业务动作的完整行走路径**：从用户操作到最终落库、从外部回调到内部状态跃迁。
> 阅读约定：每条链路必须写清 **触发 → 步骤 → 状态 → 失败点 → 降级**。任何"然后系统处理一下"这类描述在本文件中视为不合格。

---

## 📋 目录

- [1. 链路总览](#1-链路总览)
- [2. L1 内容生产与分发链路](#2-l1-内容生产与分发链路)
- [3. L2 数据采集与分析链路](#3-l2-数据采集与分析链路)
- [4. L3 评论获客链路](#4-l3-评论获客链路)
- [5. L4 AI 客服回复链路](#5-l4-ai-客服回复链路)
- [6. L5 令牌刷新链路（P0）](#6-l5-令牌刷新链路p0)
- [7. L6 账号授权与健康度链路](#7-l6-账号授权与健康度链路)
- [8. 跨链路横切机制](#8-跨链路横切机制)
- [9. 失败模式与降级矩阵](#9-失败模式与降级矩阵)
- [10. 验收清单](#10-验收清单)
- [11. 关联文档](#11-关联文档)
- [文档追溯信息](#文档追溯信息)

---

## 1. 链路总览

### 1.1 六条主链路

| 编号 | 链路 | 触发源 | 终点 | 关键风险 |
| --- | --- | --- | --- | --- |
| L1 | 内容生产与分发 | 用户提交链接/素材 | 平台发布成功并回流状态 | 重复帖子、GPU 烧钱 |
| L2 | 数据采集与分析 | 定时任务 / 前端埋点 / 平台 Webhook | 看板可查 | 指标滞后、重复计数 |
| L3 | 评论获客 | 评论入站 | 线索池 + 触达记录 | 误报、漏报 |
| L4 | AI 客服回复 | 评论/私信进入待回复队列 | 回复发出或转人工 | 官腔回复、跨租户知识串号 |
| L5 | 令牌刷新 | 到期前窗口 / 401 触发 | 新令牌持久化 | 令牌损毁导致账号 brick |
| L6 | 账号授权与健康度 | 用户 OAuth / 健康巡检 | 账号可用状态 | 环境不一致触发风控 |

### 1.2 链路依赖顺序（落地顺序）

```text
L6 账号授权 ──▶ L5 令牌刷新 ──▶ L1 发布链路 ──▶ L2 数据回流 ──▶ L3 评论获客 ──▶ L4 AI 回复
   (V1)          (V1, P0)          (V1)            (V1)            (V2)           (V2)
                                     │
                                     └──▶ 视频二创子链路（V3，依赖 L1 的调度与幂等）
```

**硬规则**：L5 必须在 L1 之前完成（否则发布随时因令牌失效而失败）；L1 的调度与幂等必须先于视频二创落地（否则每加一个异步功能就重复踩坑）。

---

## 2. L1 内容生产与分发链路

### 2.1 全链路时序

```mermaid
sequenceDiagram
    autonumber
    participant U as 用户(Web)
    participant G as 边缘网关
    participant API as publish 服务
    participant Q as 队列(publish:{platform})
    participant W as 发布 Worker
    participant A as PlatformAdapter
    participant P as 社媒平台
    participant O as Outbox/Kafka

    U->>G: POST /api/v1/publish/tasks
    G->>G: 验凭证 → 编译 TenantContext → 配额预检
    G->>API: 转发(带内部签名的 TenantContext)
    API->>API: 校验账号归属 + 幂等键 + 日发帖上限
    API->>API: 事务内写 publish_tasks(status=pending, stage=created) + outbox_events
    API-->>U: 202 { task_id, status: pending, stage: queued }
    O->>Q: Relay 投递 task.created
    Q->>W: 领取(先取 publish_lock:{account_id})
    W->>A: validateCreator() → initPublish()
    A->>P: 平台初始化发布
    P-->>A: publish_id
    W->>API: stage → initializing，拿到 publish_id 后 status → processing、持久化 platform_ref
    loop 轮询（退避）
        W->>A: pollStatus(publish_id)
        A->>P: 查询状态
        P-->>A: processing / published / failed
    end
    W->>API: status → published / failed（或 failed + stage=poll_timeout），累加 poll_attempts
    API->>O: outbox: publish.succeeded / publish.failed
    O->>API: 触发指标采集任务(user 可见的"已发布")
```

### 2.2 步骤级说明

| # | 步骤 | 输入 | 输出 | 承载 | 失败处理 |
| --- | --- | --- | --- | --- | --- |
| 1 | 请求鉴权与租户编译 | JWT / API Key | `TenantContext` | 网关 | 401 / 403，不进入业务层 |
| 2 | 配额与限流预检 | tenant_id, platform | 放行 / 429 | 网关 + QuotaRegistry | 429 返回 `retry_after` |
| 3 | 账号归属校验 | account_id, tenant_id | 通过 / 拒绝 | publish 服务 | 404（不泄露存在性） |
| 4 | 幂等键检查 | `idempotency_key` | 已存在则直接返回原 task | publish 服务 | 返回 200 + 原 task（不是新建） |
| 5 | 日发帖上限检查 | account_id, 滚动 24h | 放行 / 顺延 | publish 服务 | 超限则落 `scheduled_at` 顺延至次日 |
| 6 | 事务写入 | task + outbox | task_id | PG | 同事务，任一步失败全回滚 |
| 7 | 入队 | task_id, platform | Job | BullMQ | 入队失败由 Relay 重投（幂等键去重） |
| 8 | 领取与加锁 | account_id | 锁 | Worker | 锁失败则本次跳过，任务保持 `pending(stage=queued)` |
| 9 | 创作者校验 | access_token | 校验结果 | Adapter | 未审核应用 → 直接失败并提示人工 |
| 10 | 初始化发布 | 媒体 + 文案 | `publish_id` | Adapter | 429 按 `rate_limited` 处理，**禁止自动重试** |
| 11 | 状态持久化 | publish_id | `platform_ref` | PG | 必须先持久化再轮询 |
| 12 | 轮询状态 | publish_id | 终态 | Worker | 见 §2.3 超时规则 |
| 13 | 终态写回 + 事件 | 终态 | Outbox 事件 | PG + Outbox | 事件失败不影响终态（后续重投） |

### 2.3 发布任务状态机

```mermaid
stateDiagram-v2
    [*] --> pending: 创建(幂等键)
    pending --> processing: Worker 取锁成功并提交 init
    pending --> failed: 入队重试耗尽 / 前置校验失败(不可重试)
    pending --> cancelled: 用户在开始前取消
    processing --> published: 平台返回终态成功
    processing --> failed: 平台返回终态失败
    processing --> failed: poll_attempts 超上限(stage=poll_timeout)
    failed --> processing: 仅 retryable=true 且未超重试上限
    failed --> cancelled: 人工放弃
    published --> [*]
    cancelled --> [*]
```

**状态口径以源文档卷四 DDL 为准**：`publish_tasks.status` 只有五个合法值 `pending / processing / published / failed / cancelled`（DB `CHECK` 约束），与 [DOC-08 §5.1](../01-架构/08-data-architecture.md) 完全一致。运行时的细分阶段**不占用状态值**，而由两个附加列表达：

| 运行时阶段 | status | stage | 判据 |
| --- | --- | --- | --- |
| 已创建待入队 | `pending` | `created` | `platform_ref IS NULL` 且未入队 |
| 已入队待领取 | `pending` | `queued` | 队列中存在 Job |
| 已取锁、正在 init | `pending` | `initializing` | 持有 `publish_lock:{account_id}` |
| 已拿到 `publish_id`、轮询中 | `processing` | `polling` | `platform_ref IS NOT NULL` 且未终态 |
| 轮询超上限 | `failed` | `poll_timeout` | `poll_attempts` 达上限，`fail_code='PUBLISH_POLL_TIMEOUT'`（错误码见 [DOC-07 §4.3](../03-API/07-api-routes.md)） |
| 草稿已投递创作者收件箱 | `published` | `inbox_draft` | 平台返回 `SEND_TO_USER_INBOX`，此后**停止轮询**，等待用户在 App 内手动完成 |

> **三个必须记住的推论**：①「TIMEOUT」不是状态值，而是 `failed` 上的 `stage=poll_timeout` 标记；②`processing → pending` 是**非法**跃迁，重试只能回到 `processing`；③进入 `failed` 且 `stage=poll_timeout` 时，`platform_ref` 必须保留，转人工队列，**禁止重新 init**。

### 2.4 超时铁律（P0）

| 规则 | 违反后果 | 校验方法 |
| --- | --- | --- |
| 轮询超时（`poll_attempts` 达上限）只能携带**同一** `publish_id` 继续查询，绝不重新 init | 产生重复帖子 → 品牌事故 + 平台风控 | 单测：模拟超时后断言未调用 init；线上断言 `platform_ref` 未被清空 |
| init 端点返回 `rate_limited`(429) **禁止自动重试** | 触发更严格限流，甚至应用级封禁 | 错误分类单测；告警：init 429 计数 > 0 立即通知 |
| 状态未知（`unknown`）标记后**不得自动重提** | 重复渲染/重复发布，成本翻倍 | 幂等键唯一约束 + 状态机禁止 `unknown → initializing`（GPU 任务由 `async_jobs` 状态机的 `UNKNOWN` 承载） |
| 同账号发布必须串行 | 并发发布触发平台风控 + 重复帖子 | 压测：同账号并发 10 任务，只有 1 个进入 `stage=initializing` |

### 2.5 视频二创子链路（V3）

```mermaid
flowchart LR
    A[① 原片切分<br/>FFmpeg · 免费] --> B[② 角色图<br/>图像模型 · 付费]
    B -->|硬审核门<br/>未过审返回 403| B
    B --> C[③ 换人<br/>GPU · 付费]
    C --> D[④ 质检<br/>视觉模型 · 付费]
    D -->|FAIL 镜头| C
    D --> E[⑤ 成片拼接<br/>免费 / 可选超分 · 付费]
```

- **② 的审核门是服务端强校验**：`role_image_review_status != approved` 时，换人接口必须返回 403，而不是靠前端置灰。
- 每个镜头最多重试 2 次；已提交未返回标记 `UNKNOWN`，绝不自动重提；每条任务有总费用上限，触顶即停并告警。
- 成本账本**先写后跑**：提交前写 `video_job_ledger`，无账本不执行。

---

## 3. L2 数据采集与分析链路

### 3.1 双链路（Lambda 架构）

```mermaid
flowchart TB
    subgraph 离线 T+1
      C1[Cron 采集器] --> C2[平台 API 拉取]
      C2 --> C3[清洗/校验]
      C3 --> C4[(ClickHouse raw)]
      C4 --> C5[物化视图预聚合]
      C5 --> C6[看板 API]
    end
    subgraph 实时
      R1[前端埋点] --> R2[Kafka]
      R3[平台 Webhook] --> R2
      R2 --> R4[实时计算]
      R4 --> R5[(Redis 短周期指标)]
      R5 --> C6
    end
```

### 3.2 关键约束

| 约束 | 说明 | 校验 |
| --- | --- | --- |
| 明细与聚合分离 | 看板查询禁止扫明细表 | 慢查询日志中看板 SQL 不得出现 `work_metrics_raw` 全表扫描 |
| 重复采集去重 | 同一作品同一天多次采集 | `ReplacingMergeTree` 保留最后写入；精确查询加 `FINAL` |
| UV 不可用普通计数 | `SummingMergeTree` 只对非 ORDER BY 列求和 | UV 必须 `uniqCombinedState` 中间态 + `uniqCombinedMerge` |
| 指标滞后可接受 | 今日播放量比发布状态晚几秒 | 但"线索是否被领取"必须在 PG 强一致 |
| 语义层独立 | 转化漏斗来自内部事件流（Outbox），不是平台 API | 数据源区分写入路径 |

### 3.3 指标口径（必须唯一）

| 指标 | 口径 | 数据源 | 归属 |
| --- | --- | --- | --- |
| 播放量 | 平台返回的 view/play 去重后累计 | CH raw | 作品 × 平台 × 日 |
| 曝光量 | impressions / reach | CH raw | 作品 × 平台 × 日 |
| 互动率 | (赞+评+藏+转) / 曝光 | CH 预聚合 | 作品 × 平台 × 日 |
| 发布成功率 | `published` / (`published`+`failed`+`cancelled`) | PG | 租户 × 平台 × 日 |
| 评论→线索转化率 | 进入线索池评论数 / 高意向评论数 | PG | 租户 × 日 |

---

## 4. L3 评论获客链路

### 4.1 时序

```mermaid
sequenceDiagram
    autonumber
    participant P as 平台
    participant W as 评论入站
    participant DB as comments_raw
    participant SP as 信号管道
    participant LLM as LLM/分类器
    participant LD as leads

    P->>W: Webhook / 轮询发现新评论
    W->>W: 幂等去重(platform+external_id)
    W->>DB: 写入原始评论(不可变)
    DB->>SP: 事件 comment.received
    SP->>SP: 阶段一 关键词门控(高召回)
    SP->>LLM: 阶段二 多因素语义评分
    LLM-->>SP: 维度分 + 证据引文
    SP->>LLM: 阶段三 讽刺/否定闸门
    alt confidence ≥ 0.85 且 ICP=1
        SP->>LD: 创建线索(带 suggested_action)
    else 0.6 ≤ confidence < 0.85
        SP->>LD: 仅建线索 + 下一步问题建议
    else confidence < 0.6
        SP->>SP: 不落线索池，仅留分析日志
    end
```

### 4.2 步骤级说明

| # | 步骤 | 关键判断 | 失败/降级 |
| --- | --- | --- | --- |
| 1 | 入站归一化 | 各平台评论字段映射到统一 `Comment` | 字段缺失记录 `raw_payload` 保留，解析失败不丢数据 |
| 2 | 幂等去重 | `(platform, external_id)` 唯一 | 重复入站返回 200 但不重复处理 |
| 3 | 原始留存 | `comments_raw` 不可变 | 任何派生结果删除后可重建 |
| 4 | 关键词门控 | 意图词库 + **否定词/条件连词模式识别** | 词库可热更新；未命中直接结束（省算力） |
| 5 | 语义评分 | 5 维打分（购买信号 30% / 匹配度 25% / 紧迫性 20% / 决策角色 15% / 负面风险 10%） | 模型超时 → 降级为规则分数并打标 `degraded` |
| 6 | 讽刺闸门 | 正面词 + 负面事件共现；或小模型二分类 | 存疑一律降权，不得直接判为高意向 |
| 7 | 评分与衰减 | `final = base × ICP_gate × exp(-λΔt)` | Δt 取评论时间与当前时间之差，时区统一 UTC |
| 8 | 落池与通知 | 按置信区间分流；高意向触发通知 | 通知失败不影响落池（Outbox 重投） |
| 9 | 状态回写 | 领取/触达/转化/忽略均写回 | 冷却期内不得被另一规则重复触达 |

### 4.3 半衰期与冷却

| 信号类型 | 半衰期 | 到期动作 |
| --- | --- | --- |
| 价格 / MOQ / 交期询问 | 48 小时 | 当天私信回复，过期降到低优先级 |
| 竞品切换意图 | 7–14 天 | 对比话术触达 |
| 一般产品兴趣 | 14–30 天 | 内容培育序列 |

冷却规则：线索被触达后进入冷却期（默认 72 小时），期间任何 Agent 或规则不得再次触达同一条线索，防止"多 Agent 抢发"。

---

## 5. L4 AI 客服回复链路

### 5.1 Planner-Executor 分流

```mermaid
flowchart TB
    A[新评论/私信] --> B{轻量 triage<br/>情感 + 意图}
    B -->|低价值: 表情/闲聊/纯赞美| Z[仅记录, 不生成回复]
    B -->|需回复| C{confidence ≥ 0.85 且 ICP=1}
    B -->|高意向| D[进入 L3 线索链路]
    C -->|是| E[检索租户知识库]
    C -->|否| F[人工审核队列]
    E --> G[生成回复草稿<br/>≤50字, 不推销]
    G --> H[语气守卫<br/>负面情感需安抚策略]
    H --> I{自动发送开关}
    I -->|默认: 关| F
    I -->|已放开| J[发送并记录]
```

### 5.2 硬约束

| 约束 | 违反后果 | 校验 |
| --- | --- | --- |
| triage 阶段**不得**触发 RAG 检索 | 每条评论一次检索 → 成本与延迟失控 | trace 中 triage span 不得有向量检索调用 |
| 回复长度与语气在 prompt 与后置校验**双处**限制 | AI 官腔/推销腔损伤品牌 | 单测：超长或含推销模板的草稿必须被后置校验拦截 |
| 知识检索必须带 `tenant_id` 过滤 | 跨租户话术泄露（灾难级） | 验收 SQL + 代码审查；缺过滤即阻断合并 |
| 默认状态为"草稿待人工批准" | 误发造成不可逆品牌损失 | 配置项默认 `autoSend=false`，且不可被租户自行开启（需审批） |

---

## 6. L5 令牌刷新链路（P0）

### 6.1 单飞刷新时序

```mermaid
sequenceDiagram
    autonumber
    participant S as 调度器
    participant L as Redis 锁
    participant DB as social_accounts
    participant P as 平台

    S->>S: 扫描 token_expires_at < now()+2h 的账号
    S->>L: SET lock:token:{account_id} NX PX 30s
    alt 未获得锁
        S->>S: 跳过本轮（另一 Worker 正在刷新）
    else 获得锁
        S->>DB: 读取 refresh_token_enc + token_version
        S->>P: 刷新令牌
        P-->>S: 新 access + 新 refresh
        S->>DB: 先持久化新 refresh_token_enc, token_version+1（乐观锁）
        alt 影响行数为 0
            S->>DB: 有并发刷新 → 放弃写入并重读
        else 写入成功
            S->>S: 再使用新 access token
        end
    end
```

### 6.2 铁律

1. **先持久化，后使用**。顺序颠倒会在进程崩溃时丢失轮换后的 refresh token → 账号不可恢复。
2. **锁必须覆盖完整临界区**（读取 → 刷新 → 持久化），不能只锁刷新调用。
3. 令牌刷新是**同步写 PG** 的路径，**不走 Outbox**（其正确性依赖写入顺序，异步投递无法保证）。
4. 刷新调度必须**注入抖动**，避免同批注册账号集中到期造成刷新风暴。

---

## 7. L6 账号授权与健康度链路

```mermaid
flowchart LR
    A[用户点击授权] --> B[生成 state + PKCE]
    B --> C[跳转平台 OAuth]
    C --> D[回调 /social/oauth/callback]
    D --> E{校验 state<br/>+ 租户归属}
    E -->|失败| X[拒绝, 记录审计]
    E -->|成功| F[换取 token, 加密落库]
    F --> G[拉取创作者信息<br/>与权限 Scope 快照]
    G --> H{应用已审核?}
    H -->|否| I[账号标记 limited, 仅沙箱可用]
    H -->|是| J[账号 active]
    J --> K[创建环境模板<br/>proxy_region/timezone 联动]
    K --> L[健康巡检定时任务]
```

关键规则：

- OAuth `state` 必须绑定 `tenant_id + user_id + nonce` 并一次性使用，防止授权劫持。
- 环境模板的 `proxy_region` 必须与 `timezone`/`language` **联动约束**，禁止独立随机组合。
- 健康巡检发现 401 → 触发 L5 刷新；发现 403/429/CAPTCHA → 触发 IP 轮换 + **人工复核**（不静默切换）。
- 账号分组（核心/增长/矩阵）在 V1 建模时即预留 `group_name` 字段。

---

## 8. 跨链路横切机制

| 机制 | 作用范围 | 实现要点 |
| --- | --- | --- |
| 租户上下文 | 全部 | 网关编译、内部签名传播；业务服务不解析公网表头 |
| 幂等键 | L1 / L3 / 视频 | 提交前写入，键覆盖"提交—轮询—结果"全链路 |
| Transactional Outbox | L1 / L3 / L4 | 业务写入与事件写入同事务；Relay 幂等投递 |
| 成本账本 | 视频 / LLM | 先写账本再执行；超上限即停并告警 |
| 账号级串行 | L1 / L6 | `publish_lock:{account_id}` |
| 可观测埋点 | 全部 | 每条链路一个 trace，`task_id` 与 `trace_id` 双向可查 |
| 人工介入点 | L1 超时 / L4 低置信 / L6 风控 | 统一进入"人工队列"，不得静默丢弃 |

---

## 9. 失败模式与降级矩阵

| 链路 | 失败点 | 用户可见行为 | 系统动作 | 运维动作 |
| --- | --- | --- | --- | --- |
| L1 | init 429 | 任务显示"排队中" | 停止自动重试，按 retry_after 延后 | 检查是否触发平台限流 |
| L1 | 轮询超时 | 任务显示"已失败(超时待核查)" | `failed` + `stage=poll_timeout`，保留 `platform_ref`，转人工队列 | 人工核实平台侧是否已发，绝不重复 init |
| L1 | 账号令牌失效 | 任务失败，提示重新授权 | 触发 L5 刷新；失败则标账号异常 | 通知租户重新授权 |
| L2 | 采集 API 限流 | 看板显示"数据更新中" | 退避重试，跳过本轮 | 检查采集配额余量 |
| L2 | ClickHouse 写入延迟 | 看板数值滞后 | 无（最终一致） | 检查 Kafka 消费滞后 |
| L3 | LLM 超时 | 线索延迟出现 | 降级规则打分并打标 | 检查模型服务与配额 |
| L4 | 知识库检索为空 | 生成"转人工"话术 | 转人工队列 | 检查知识库是否为空/未索引 |
| L5 | 刷新并发冲突 | 无感 | 影响行数为 0 时重读重试一次 | 监控刷新失败率 |
| L6 | OAuth state 校验失败 | 授权失败提示重试 | 记录审计日志 | 排查是否有重放攻击 |

---

## 10. 验收清单

- [ ] §1.2 依赖顺序在项目计划中体现（L5 先于 L1，L1 幂等先于视频二创）
- [ ] 每条链路均有端到端集成测试用例（至少覆盖正常路径 + 一个失败点）
- [ ] L1 状态机的每个跃迁均有单测，非法跃迁被拒绝
- [ ] 幂等键唯一约束已在 DB 层建立
- [ ] L5 顺序铁律有并发压测报告作为证据
- [ ] L3 漏斗有负样本集（含讽刺/否定/多语言）且误报率达标
- [ ] L4 的 `autoSend` 默认关闭且不可租户自开
- [ ] 每条链路的 trace 均可在 Langfuse/Tempo 中按 `task_id` 检索

---

## 11. 关联文档

| 文档 | 关系 |
| --- | --- |
| DOC-02 PRD | 上游：功能需求编号对应本文链路 |
| DOC-03 系统架构 | 上游：链路承载在架构分层内 |
| DOC-04 技术栈 | 上游：链路步骤由具体组件实现 |
| DOC-07 API 路由 | 下游：链路的入口/出口即路由 |
| DOC-08 数据架构 | 下游：状态机与表结构落地 |
| DOC-09 平台适配 | 下游：L1/L5/L6 的平台差异细节 |
| DOC-10 AI 编排 | 下游：L3/L4 的 Agent 图与评分细节 |
| DOC-11 DevOps | 下游：链路的告警与 Runbook |

---

## 文档追溯信息

| 属性     | 值                                                             |
| -------- | -------------------------------------------------------------- |
| 文档版本 | v1.0.0                                                         |
| 创建日期 | 2026-11-23                                                     |
| 更新日期 | 2026-12-01                                                     |
| 文档状态 | stable                                                         |
| 维护团队 | YanYuCloudCube Team                                            |
| 关联文档 | DOC-02、DOC-03、DOC-04、DOC-07、DOC-08、DOC-09、DOC-10、DOC-11 |

---

<div align="center">

> 「**_YanYuCloudCube_**」言启象限 | 语枢未来
> 「**_Words Initiate Quadrants, Language Serves as Core for the Future_**」
> 「**_All things converge in cloud pivot; Deep stacks ignite a new era of intelligence_**」

**© 2025-2026 YYC³ Team. All Rights Reserved.**

</div>
