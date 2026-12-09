---
doc_id: DOC-09
file: 01-架构/09-platform-adapter.md
description: 定义适配器统一接口、配额注册表、四层限流、发布状态机、错误分类契约、令牌单飞刷新与多账号防关联约束
title: 多平台适配、配额治理与合规风控
author: YanYuCloudCube Team <admin@yanyucloud.com>
version: v1.0.0
created: 2026-06-01
updated: 2026-12-01
status: stable
owner: 增长平台组
upstream: [DOC-03, DOC-07]
downstream: [DOC-06, DOC-10, DOC-11]
tags: [平台适配器, 配额治理, 速率限制, 发布状态机, 令牌刷新, 防关联, 合规风控]
category: reference
language: zh-CN
audience: backend-developers,growth-operations
complexity: advanced
---

<div align="center">

# 多平台适配、配额治理与合规风控

> **_YanYuCloudCube_**
> _言启象限 | 语枢未来_
> **_Words Initiate Quadrants, Language Serves as Core for Future_**
> _万象归元于云枢 | 深栈智启新纪元_
> **_All things converge in cloud pivot; Deep stacks ignite a new era of intelligence_**

| 属性         | 值 |
| ------------ | --- |
| **文档版本** | v1.0.0 |
| **发布日期** | 2026-12-01 |
| **文档性质** | 参考（Reference）：给出适配器方法签名、错误枚举映射、配额登记来源与合规阻断项的验收口径 |
| **适用范围** | 编排层与三平台之间的全部调用契约、配额数值来源、发布状态映射与平台合规门禁 |

</div>

---

> **定位**：三平台的配额语义、异步语义、错误语义互不可比。本文把"调用三个 API"升级为可编排、可限额、可审计、可风控的平台差异隔离层——适配器只回答"这个平台怎么调"，编排层只回答"现在该不该调"。
>
> **承接** DOC-03（技术视图中的平台接入域）与 DOC-04（`PlatformAdapter` 组件边界），把"接口叫什么"落成"方法签名、返回契约、错误枚举、配额来源、验收用例"。
>
> **数值口径**：本文平台数值来自源文档记载，属**平台外部事实**，非本系统实测。凡数值必须登记于 §3 配额注册表，禁止硬编码；源文档未记载的第三方数值必须标注"以平台官方文档为准，须登记于 DOC-09 配额注册表"。

---

## 📋 目录

- [1. 适配器模式总纲](#1-适配器模式总纲)
- [2. 三平台配额的非对称性](#2-三平台配额的非对称性)
- [3. 配额注册表设计](#3-配额注册表设计)
- [4. 速率限制的四层应对](#4-速率限制的四层应对)
- [5. 发布状态机与 `publish_id` 语义](#5-发布状态机与-publish_id-语义)
- [6. 错误分类契约](#6-错误分类契约)
- [7. 令牌单飞刷新](#7-令牌单飞刷新)
- [8. 多账号防关联的三层隔离](#8-多账号防关联的三层隔离)
- [9. 环境模板与联动约束](#9-环境模板与联动约束)
- [10. 平台合规清单](#10-平台合规清单)
- [11. 验收清单](#11-验收清单)
- [12. 关联文档](#12-关联文档)
- [文档追溯信息](#文档追溯信息)

---

## 1. 适配器模式总纲

### 1.1 职责边界

适配器是被编排层调用的**平台差异封装体**，不是业务服务。越界实现一律评审打回。

| 类别 | 适配器必须做 | 适配器禁止做 |
| --- | --- | --- |
| 平台协议与语义 | 构造签名/请求体/游标/字段映射；判定异步性、句柄语义、终态 | — |
| 错误语义 | 把 HTTP 码 + 平台错误体翻译为统一枚举 | 决定重试次数（归编排层） |
| 配额语义 | 声明本方法消耗的配额单位与限流维度 | 记账与限流（归 §3 / §4） |
| 租户与授权 | — | **禁止**读写 `tenant_id`、解密令牌、调加密服务、发起 OAuth、令牌落库 |
| 持久化与调度 | — | **禁止**DB/Redis 写入；**禁止**定时、重试、排队、并发控制 |

租户授权由 DOC-06 账号域服务与 DOC-07 OAuth 路由负责：解密令牌后**以入参形式**注入适配器，适配器因此可在无租户上下文的单测中运行。

**校验方法**：CI 静态检查——`packages/platform-adapters`（DOC-04 定义的适配器包）下出现 `tenant_id`、`decrypt`、`pg.`、`redis`、`setTimeout` 任一字样即构建失败。

### 1.2 统一接口方法签名

八个方法构成完整契约，签名与返回以本节为准；返回值一律为判别联合，禁止用 `null` 表达失败。命名对照：DOC-04 / DOC-13 / DOC-A 中的 `validate` / `initiate` / `poll_status` / `classify_error` 与本文件的 `validateCreator` / `initPublish` / `pollStatus` / `classifyError` 是同一契约，实现以本节签名为准。

```text
interface PlatformAdapter {
  authorize(input: { phase: 'build_url' | 'exchange_code'; code?: string;
                     state?: string; redirect_uri: string }): Result<AuthOut, AdapterError>;
  // AuthOut = { auth_url?, token_set? }; TokenSet = { access_token, refresh_token,
  //   expires_in, refresh_expires_in, scope[] }
  refreshToken(refresh_token: string): Result<TokenSet, AdapterError>;   // 并发保护在 §7
  validateCreator(account: AccountRef): Result<CreatorProfile, AdapterError>;
  // CreatorProfile = { privacy_level_options[], max_video_post_duration_sec, is_private }
  initPublish(task: PublishTask, opts: PublishOptions): Result<PublishHandle, AdapterError>;
  // PublishHandle = { platform_ref, accepted_at, initial_state }  句柄 ≠ 发布成功
  pollStatus(handle: PublishHandle): Result<PublishStatus, AdapterError>;
  // PublishStatus = { state: 'processing'|'complete'|'failed'; post_id?; fail_code?; fail_reason? }
  classifyError(err: unknown): ErrorClass;                               // 最重要的差异化点
  fetchMetrics(account, window: { since: Date; until: Date }): Result<MetricPoint[], AdapterError>;
  fetchComments(account, cursor: string | null): Result<CommentBatch, AdapterError>;
}
```

| 方法 | 幂等要求 | 失败语义 | 配额维度 |
| --- | --- | --- | --- |
| `authorize` / `validateCreator` | 幂等（code 一次性，重兑返回 `token_invalid`） | 不回跳重试；`retryable` 可重试 | 应用级；TikTok 创作者查询 20 次/分钟 |
| `refreshToken` | **非幂等**（TikTok 单次使用，二次调用即 brick） | 由 §7 唯一序列处置 | 令牌端点独立限流 |
| `initPublish` | **非幂等**（重复调用产生重复帖子） | `rate_limited_no_retry` 禁自动重试 | TikTok 6 次/分钟；YouTube 约 1600 单位/次 |
| `pollStatus` | 幂等（只读） | 超时转人工，不重提 | TikTok 30 次/分钟 |
| `classifyError` | 纯函数，禁抛异常 | — | 无 |
| `fetchMetrics` / `fetchComments` | 幂等（游标可重放） | `retryable` 退避重试；保留游标续拉 | 平台查询配额 |

**编排层禁令**：只允许消费 `classifyError` 枚举，**禁止**平台分支。校验方法——CI 执行 `grep -rn "platform ===" packages/publish-orchestrator/src` 返回 0 行；评审对该目录 `switch` 逐条确认分支条件是错误枚举而非平台名。

## 2. 三平台配额的非对称性

### 2.1 配额对照表

难点不是"调三个 API"，而是三套配额语义：一个**项目级共享**、一个**创作者级日限**、一个**账号级日限 + 小时级速率**。统一重试与排期必然在其中一处撞墙。

| 平台 | 配额语义与权威数值（源文档记载） | 吞吐上界 | 编排含义 | 校验方法 |
| --- | --- | --- | --- | --- |
| YouTube | 项目级 10,000 单位/天/API 项目；单次上传约 1,600 单位 | 约 6 次上传/天/API key | 多账号共享同一 key 时 6 次是**总上限**，禁止按账号数线性规划；定位"精选内容分发渠道" | 预检读注册表 `youtube.quota_units_per_day` 与 `..._per_upload`，以 `(daily-used)/per_upload` 计算可提交数；单测覆盖"3 账号 1 key 只放行 6 次" |
| TikTok | 创作者级约 15 条/24h/创作者，跨所有 API 客户端共享；叠加 init 6 次/分钟 | 约 15 条/24h，三平台最低 | 日限 + 分钟级 init **双层**控制；另需 30 次/分钟状态查询、20 次/分钟创作者查询预算 | 按 `(account_id, 滚动 24h)` 计数，超限顺延不记失败；单测覆盖"第 16 条保持 pending 且 scheduled_at 落在次窗口" |
| Instagram | 账号级 100 条/24h（Reels/Stories/Carousel 共享同一池）；另有 200 次/小时/账号速率 | 日配额宽松，需 App Review | 日配额宽松、**小时级速率才是真实瓶颈**；容器创建超时需独立恢复路径 | 小时桶容量读 `instagram.rate_per_hour`；单测覆盖"第 201 次调用被本地桶拦截且不发网络请求" |

> Instagram 在 2025 年将账号级速率从 5,000 次/小时下调至 200 次/小时且无版本化通知——这是"配额必须外部可配置"的直接证据，也是把数值写死在 Worker 里会当场断裂的原因。编排层另需三条硬结论：①**发布队列按平台拆分**，各建独立队列/Worker 池/限流器，YouTube 队头等配额不得阻塞 TikTok 任务；②**配额记账权威在 Redis**，`social_accounts.daily_publish_count` 仅辅助对账；③**平台定位分级**（YouTube 精选分发、TikTok 主矩阵、Instagram 中等批量），排期器按配额余量降级低优先级任务，禁止 FCFS。

### 2.2 TikTok 四层速率约束

四层**独立**约束，任一层触顶即阻断发布，限流器必须分层实现，禁用单一令牌桶近似。

| 约束层 | 限制值 | 工程应对 | 触顶后的正确动作 |
| --- | --- | --- | --- |
| 发布初始化 | 6 次/分钟/用户令牌 | 本地令牌桶容量 6、每 10 秒补 1 个，**按 account_id 维度** | 排队等桶满，**禁止**并发重试 |
| 状态查询 | 30 次/分钟/用户令牌 | 轮询 2s→5s→10s 退避，60 秒窗口约 8 次 | 退避拉长，**禁止**恒定 1 秒轮询 |
| 创作者信息查询 | 20 次/分钟/用户令牌 | init 之前的前置调用，不可省略（§10.2） | 排队等额度 |
| 每日发布上限 | 约 15 条/24h/创作者（跨客户端共享） | 按 `(account_id, 滚动 24h)` 计数，超限顺延至窗口滑出 | 保持 `pending`，重置 `scheduled_at`，不记失败 |

**校验方法**：对同一 account 投放 20 个待发布任务，断言 ①init 调用间隔 ≥ 10 秒；②第 16 条仍为 `pending` 且 `fail_code` 为空；③无重复 `platform_ref`。

---

## 3. 配额注册表设计

### 3.1 表结构

配额是**外部事实**，必须数据化、走变更流程、靠老化告警守卫。

```text
CREATE TABLE platform_quota_registry (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    platform       VARCHAR(32) NOT NULL CHECK (platform IN ('tiktok','youtube','instagram')),
    quota_key      VARCHAR(64) NOT NULL,   -- daily_publish_limit / init_per_minute / upload_units
    scope          VARCHAR(16) NOT NULL CHECK (scope IN ('project','account','creator','app')),
    quota_value    NUMERIC(12,2) NOT NULL,
    unit           VARCHAR(32) NOT NULL,   -- count / units / request
    window_sec     INTEGER,                -- 滚动窗口；日限=86400，分钟限=60
    source_url     TEXT NOT NULL,          -- 平台官方文档地址，禁止空值
    verified_at    TIMESTAMPTZ NOT NULL,   -- 人工核对官方文档的时间
    effective_from TIMESTAMPTZ NOT NULL DEFAULT now(),
    effective_to   TIMESTAMPTZ,            -- NULL = 当前生效
    UNIQUE (platform, quota_key, effective_from)
);
CREATE INDEX idx_quota_active ON platform_quota_registry (platform, quota_key)
    WHERE effective_to IS NULL;
```

### 3.2 读取纪律与变更流程

| 规则 | 内容 | 校验方法 |
| --- | --- | --- |
| 唯一读取入口 | 只允许调用 `quota.limit(platform, quota_key)`（60s 进程内缓存） | CI 禁止 `packages/**` 出现裸数字配额常量 |
| 版本化不覆盖 | 变更 = 关闭旧行（置 `effective_to`）+ 插入新行，禁止 UPDATE 数值 | 库仅授予 INSERT；对 `quota_value` 的 UPDATE 断言抛错 |
| 缺失即拒绝 | 无对应 key 时编排层**拒绝提交**并告警，禁止回退默认值 | 清空注册表后提交返回 `quota_registry_missing` |
| 变更流程 | 采集（官方文档 + `source_url` + `verified_at`）→ 影响评估（吞吐降 > 30% 必须同步 DOC-12 门禁）→ 单池灰度 24h → 全量 → 归档 | 无 `source_url` 的变更单直接驳回；历史发布可从注册表复原当时配额 |
| 老化与异常告警 | `now() - verified_at > 90 天` 必须复核官方文档；单平台 24h 配额触顶次数环比升 > 50%，或 `quota_exceeded_wait` / `rate_limited_no_retry` 15 分钟内占比 > 5%，冻结该平台入队并按 DOC-11 通知值班 | 告警规则存在且完成触发演练 |

## 4. 速率限制的四层应对

四层不是可选项，而是**依次判定的处理链**：本地桶负责"不发出去"，退避负责"错开重发"，`retry_after` 负责"按对方节奏走"，人工阈值负责"停下来别自伤"。

| 层 | 参数与规则 | 约束 / 校验方法 |
| --- | --- | --- |
| 1 本地令牌桶 | 容量 = 注册表 `init_per_minute`（TikTok 为 6）；补充速率 = 容量/窗口秒数（每 10 秒 1 个）；键 `rl:{platform}:{quota_key}:{account_id}`；Redis + Lua 原子扣减 | 键**必须**含 account_id（按 Worker 分桶在多副本下失效）；调用前扣减、失败不回滚；20 副本并发下 init ≤ 6 次/60s |
| 2 指数退避 + jitter | 序列 1s→2s→4s→8s→16s→32s→64s；每级乘 `uniform(0.5,1.5)`；仅适用 `retryable`；最多 5 次 | 上限 64s，禁止无上限倍增；必须乘性抖动（加性固定偏移会让同批任务同步碰撞）；超限转第 4 层 |
| 3 平台 `retry_after` | 适配器把 `retry_after`（秒数或时间戳）解析进 `AdapterError.retry_after_sec`；编排层 `wait = max(retry_after, 本地退避值)`；`> 3600` 不等待直接转人工 | 优先级高于本地计算；契约测试覆盖两种格式；单测：平台给 120s、本地算 4s 时实际等 120s |
| 4 人工介入阈值 | 同 account 连续 3 次 `rate_limited_no_retry` → 置 `publish_throttled` 并暂停新任务 24h；单平台 15 分钟失败率 > 20% → 冻结入队；`poll_attempts` 达上限 → 转人工且禁止重提；`unknown` 同账号同类累计 3 次 → 转人工 | 连续 429 说明平台已作异常判定，继续尝试会升级处置；未知错误的重试是无依据的配额消耗 |

```mermaid
flowchart TD
    A[发起调用] --> B{本地桶有额度?}
    B -- 否 --> B1[入等待队列, 不发出请求]
    B -- 是 --> C[扣减令牌并调用]
    C --> G{classifyError}
    G -- retryable --> H[退避 + jitter, 取 retry_after 与本地最大值]
    H --> I{尝试 > 5?}
    I -- 否 --> B
    I -- 是 --> J[人工队列]
    G -- rate_limited_no_retry --> K[按 retry_after 等待或转人工, 禁止自动重提]
    G -- quota_exceeded_wait --> L[顺延至配额窗口重置]
    G -- token_invalid --> M[触发单飞刷新 §7]
    G -- content_rejected --> N[终态 failed, retryable=false]
    G -- unknown --> O[告警计次, 3 次转人工]
```

---

## 5. 发布状态机与 `publish_id` 语义

### 5.1 状态映射

写接口立即返回 `publish_id`，但媒体处理与内容审核在后台**异步**进行。停留 `processing` 数十秒是**正常现象**，不是故障；处理慢时重新提交会产生**重复帖子**。应用层五态与 `publish_tasks.status` 库表枚举（DDL 与取值以 DOC-08 为准）为一对多关系，映射必须唯一，禁止各模块自行解释。

| 应用层状态 | 库表 `status` | 判定条件 | 终态 |
| --- | --- | --- | --- |
| `pending` | `pending` | 未发起 init | 否 |
| `init` | `processing` | 已发起 init，`platform_ref IS NULL` | 否 |
| `processing` | `processing` | `platform_ref IS NOT NULL`，轮询中 | 否 |
| `published` | `published` | 返回 complete，写入 `platform_post_id` | 是 |
| `inbox_draft` | `published` + `stage='inbox_draft'` | 平台返回 `SEND_TO_USER_INBOX`：草稿已投递创作者收件箱 | 是（服务端终止）：**必须停止轮询**，实际发布由用户在 App 内手动完成（见 DOC-06 §2.3） |
| `failed` | `failed` | 平台返回失败或内容被拒 | 是 |
| `poll_timeout` | `failed` + `fail_code='PUBLISH_POLL_TIMEOUT'` + `retryable=false` | 轮询达上限仍未终态（对齐 DOC-08 §5.1） | **语义上非终态**：人工可用同一句柄续查 |

库表 `publish_tasks.status` 无 `poll_timeout` 枚举值，必须复用 `failed` 并置 `fail_code` 与 `retryable=false`；该状态在 UI 上展示为"待人工核查"而非"失败"，且 `platform_ref` 必须保留。

**平台枚举登记（避免被误当作内部错误码）**：下列标识符是**平台侧返回值**，本项目只做透传与映射，不得当作自有错误码使用，也不得硬编码为唯一集合：

| 标识符 | 归属平台 | 性质 | 处理方式 |
| --- | --- | --- | --- |
| `PROCESSING` / `PUBLISH_COMPLETE` / `FAILED` | TikTok 等 | 发布状态枚举 | 映射为内部 `status`/`stage`，见上表 |
| `SEND_TO_USER_INBOX` | TikTok | 发布状态枚举 | 映射为 `published(stage=inbox_draft)`，停止轮询 |
| `PUBLIC_TO_EVERYONE` / `FOLLOWER_OF_CREATOR` | TikTok | `privacy_level` 取值 | **从 `creator_info` 返回项读取并校验**，禁止硬编码；取值消失即返回 `PUBLISH_PRIVACY_OPTION_UNAVAILABLE` |

```mermaid
stateDiagram-v2
    [*] --> pending
    pending --> processing: initPublish 成功, 写入 platform_ref
    pending --> failed: 前置校验失败或配额不可满足
    processing --> processing: 仍为 processing, poll_attempts + 1
    processing --> published: complete, 写入 platform_post_id
    processing --> failed: 平台判定失败, 携带 fail_reason
    processing --> failed: poll_attempts 达上限, fail_code=PUBLISH_POLL_TIMEOUT
    Note over failed: 语义上非终态, 人工用同一 publish_id 续查, 禁止重新 init
    published --> [*]
    failed --> [*]
```

### 5.2 `publish_id` 语义规则与轮询上限

1. `platform_ref`（TikTok 为 `publish_id`，YouTube 为 `video_id`）一经写入**只允许读与查询**，禁止清空、覆盖或用于新的 init。
2. 轮询超时后**只允许携带同一 `platform_ref` 续查**，禁止重新 init；系统中不存在"清空句柄以重试"的合法路径。
3. `platform_post_id` 只在 `published` 时写入；此前前端一律展示"发布中"，禁止展示"已发布"。
4. `SEND_TO_USER_INBOX` 表示内容已投递至创作者收件箱、需用户在 App 内手动发布——服务端**停止轮询**，记 complete 并标注 `requires_manual_publish=true`。
5. 幂等键 `idempotency_key` 覆盖"提交—轮询—结果"全链路：重复提交必须返回首次句柄，禁止第二次 init。
6. 轮询节奏 2s → 5s → 10s 固定退避（60 秒窗口约 8 次，与 §2.2 的 30 次/分钟预算相容）；`poll_attempts` 上限 8，达上限置 `fail_code='PUBLISH_POLL_TIMEOUT'` 并**不清空句柄**；运营在控制台"再次查询"复用同一句柄且同样计数。

| 校验项 | 方法 | 通过标准 |
| --- | --- | --- |
| 非法跃迁被拒 | DB 触发器 `check_publish_transition` + 应用层状态机 | `pending → published` 直跳抛异常；终态不可再跃迁 |
| 超时不重提 | 模拟平台连续返回 processing 12 次 | `platform_ref` 全程不变；平台侧 init 计数 = 1 |
| 重复提交幂等 | 同一幂等键并发提交 10 次 | 平台侧 init 计数 = 1，返回同一任务 ID |
| 前端文案 | 契约测试 | `status != 'published'` 时返回 `display_state='publishing'` |

## 6. 错误分类契约

### 6.1 枚举定义

`classifyError` 把平台特有错误翻译为编排层可消费的**六类动作指令**；编排层**禁止**自行判断 HTTP 状态码。

| 枚举 | 语义 | 自动动作 | 人工动作 | 典型来源 |
| --- | --- | --- | --- | --- |
| `retryable` | 瞬时故障，重发安全 | 退避 + jitter，最多 5 次 | 超限转人工 | 网络超时、502/503 |
| `rate_limited_no_retry` | 速率限制，**重发有副作用** | 按 `retry_after` 等待，到点发起**全新**预览/提交流程 | 连续 3 次暂停账号（§4 第 4 层） | TikTok init 端点 429 |
| `quota_exceeded_wait` | 配额耗尽，等窗口重置 | 顺延至窗口滑出，任务保持 `pending` | 无需介入 | YouTube quotaExceeded |
| `token_invalid` | 令牌失效 | 触发单飞刷新（§7）；失败则置 `reauthorization_required` | 通知用户重新授权 | 401、invalid_grant |
| `content_rejected` | 内容被拒 | 终态 `failed`，`retryable=false` | 改内容后**新建**任务 | 审核不通过、possible_duplicate |
| `unknown` | 无法判定 | **不自动重试**，告警计次 | 3 次转人工 | 未收录错误码、响应体解析失败 |

### 6.2 平台映射与实现约束

| 平台 | 平台侧信号 | 映射枚举 | 落库字段 |
| --- | --- | --- | --- |
| TikTok | init 端点 429 | `rate_limited_no_retry` | `fail_code='PUBLISH_RATE_LIMITED_NO_RETRY'`，`retryable=false` |
| TikTok | 审核移除 / 非法 `privacy_level` | `content_rejected` | 映射为 DOC-07 §4.3 的 `PUBLISH_CONTENT_REMOVED` / `PUBLISH_PRIVACY_OPTION_UNAVAILABLE`；隐私级别非法时**必须中止**，不得降级猜测 |
| YouTube | quotaExceeded | `quota_exceeded_wait` | `fail_code='PUBLISH_QUOTA_EXHAUSTED'`，`retryable=true`（次日重置） |
| Instagram | 容器创建超时 | `retryable`（走容器恢复路径） | 新增业务码，须先在 DOC-07 §4.3 登记 |
| 通用 | 401 / invalid_grant | `token_invalid` | `fail_code='ACCOUNT_TOKEN_INVALID'` |

| 约束 | 内容 | 校验方法 |
| --- | --- | --- |
| 纯函数 | 不发网络请求、不抛异常、不依赖时钟外的副作用 | 200 条历史错误样本逐一断言返回合法枚举 |
| 全覆盖 | 返回 `unknown` 必须携带 `raw_code` 与 `raw_body_digest` | 告警日志字段断言 |
| 默认最保守 | 无法归类时**禁止**返回 `retryable` | 单测：`null` / undefined / HTML 错误页均返回 `unknown` |
| 版本可追溯 | 分类结果与 `adapter_version` 一同落日志 | 对账时可区分"平台变了"还是"适配器变了" |
| 契约测试 | 每平台错误样本集 ≥ 30 条（脱敏真实响应），CI 每次构建必跑；`fail_code` 必须取自 DOC-07 §4.3 | 分类准确率必须 100%；分类变化须在 PR 说明原因 |

---

## 7. 令牌单飞刷新

### 7.1 特殊性与临界区

TikTok 的 refresh token **单次使用并轮换**：刷新返回新 refresh token，旧的立即失效。两个进程用同一 refresh token 并发刷新，必有一个被 brick——这不是"丢更新"，而是**不可逆的令牌损毁**，后果是用户必须重新授权。因此顺序恒为：**先持久化轮换后的 refresh token，再使用新的 access token**。

锁 key 为 `token_refresh:{account_id}`，临界区**不能只包写入**，必须覆盖"读当前令牌 → 调刷新端点 → 持久化新令牌"整段：锁外读取拿到的是旧令牌，即使写回时加锁，刷新调用本身已用了可能被轮换掉的令牌。

```mermaid
sequenceDiagram
    participant W as Worker-A
    participant L as Redis 锁
    participant DB as PostgreSQL
    participant P as 平台令牌端点
    W->>L: SETNX token_refresh:account_id TTL 30s
    L-->>W: 获取成功
    W->>DB: 锁内重读双令牌与 token_version(=7)
    W->>W: 与内存副本比对, 不一致则采纳库值且不调网络
    W->>P: refreshToken(refresh_token)
    P-->>W: 新 access + 新 refresh
    W->>DB: UPDATE 双令牌 SET token_version = token_version + 1 WHERE token_version = 7
    DB-->>W: 影响行数 = 1
    W->>W: 持久化成功后才使用新 access token
    W->>L: DEL 释放锁
    Note over W,DB: 影响行数为 0 表示并发, 放弃写入并重读库值
```

### 7.2 执行序列（持锁前提下）

1. **锁内重读**存储中的当前令牌：与内存副本不一致则说明另一进程已完成轮换，直接采纳库值；其 access token 仍在有效期则返回，**不发起网络调用**。
2. 否则调用刷新端点；成功后**先持久化**轮换后的 refresh token，**再使用**新的 access token。
3. 持久化使用 `token_version` 乐观锁（列定义与 UPDATE 语义以 DOC-08 的 `social_accounts` 为准）：影响行数为 0 即并发，放弃写入并重读采纳。
4. 收到 `invalid_grant` 时**再次在锁内重读**：refresh token 已变化则说明竞态中另一进程赢了，采纳并重试一次；只有库值仍与失败值一致时，才置 `status='reauthorization_required'` 并停止重试。

### 7.3 抖动、预刷新与校验

| 参数 / 校验项 | 取值或方法 | 通过标准 |
| --- | --- | --- |
| 预刷新窗口 | `token_expires_at` 前 2 小时扫描（命中 DOC-08 部分索引） | 每分钟扫描任务有执行记录 |
| 过期时间抖动 | 写入有效期时加 ±10% | 1000 账号中同分钟到期数 < 5% |
| 有效期事实 | access ≈ 24h、refresh ≈ 1 年（TikTok，平台事实） | 登记于配额注册表 |
| 失败分类 | 网络超时 = 可重试；invalid_refresh_token = 不可重试 | 后者停止重试并通知用户 |
| 并发无损与锁范围 | 同 account 起 20 Worker 并发刷新；检查覆盖率报告确认读取、调用、写入三步同处一个锁域 | 平台侧刷新 = 1 次，`token_version` 恰好 +1，无账号 brick；锁 TTL ≥ 刷新端点 P99 (target) |
| 顺序正确 | 在"持久化"与"使用"之间杀死进程 | 重启后库中为新 refresh token，刷新可继续 |

> **P0 铁律**（DOC-12 门禁项）：刷新必须先持久化、锁必须覆盖完整临界区。"先发请求后落库"的实现禁止合并。

## 8. 多账号防关联的三层隔离

### 8.1 核心认知

平台风控已从单一特征检测升级为"设备指纹 + IP 纯度 + 行为模式"**联合判断**。即使浏览器指纹完美伪装，若出口 TCP/IP 栈特征与浏览器声称的操作系统不匹配，仍会被识别。隔离必须覆盖网络层、浏览器层、存储层，缺一层即视为未隔离。

### 8.2 网络层与浏览器层

| 层 | 场景 / 方案 | 强制约束或判定 | 校验方法 |
| --- | --- | --- | --- |
| 网络 · 矩阵运营账号 | **静态 ISP 住宅代理** | 同一账号 IP 归属地不可跳变，租约与采购周期绑定；动态住宅 IP 会话漂移会被判"异常登录环境切换"，触发验证乃至封禁 | 以 `proxy_pool_id` 区分 `ops` / `scrape`，DB 约束禁止同一 `proxy_endpoint_enc` 跨池；月度审计两池出口 IP 交集必须为空 |
| 网络 · 公开采集 | 动态轮换 IP | **必须**与运营 IP 池物理隔离，不共享任何出口节点；采集 IP 被封会连带运营 IP 段被标记 | 同上 |
| 浏览器 · 生产账号 | 内核级补丁（Blink / V8 / 网络栈内修改指纹） | **禁止**扩展或 JS 注入：页面脚本可能在注入生效前已读到原始指纹 | 自检脚本断言 main frame、iframe、worker、headless 四处 UA / 平台 / GPU / 时区读数完全相同 |
| 浏览器 · 差异化选项 | Firefox ESR 路线 | TLS 指纹在检测库中样本稀薄，可作差异化 | 同上 |

### 8.3 TCP/IP 栈一致性

声称 Windows 桌面 Chrome 的环境，若出口在 TCP SYN/ACK 上呈现 Linux 服务器特征（窗口大小、TTL、选项顺序），风控侧网络指纹直接暴露矛盾。

| 约束 | 要求 | 校验方法 |
| --- | --- | --- |
| OS 一致性 | 出口 TCP 栈特征必须与 UA 声称的 OS 匹配 | 部署前对出口做 p0f 类采样并与 UA 的 OS 比对，不一致拒绝上架 |
| WebRTC 不泄露 | ICE 候选不得出现宿主 IP，地理须与代理一致 | 自检页采集 ICE 候选，断言无内网/宿主地址 |
| 出口稳定性 | 同账号出口 ASN 与地理在会话间不变 | 连续 7 天定时采样出口 IP 与 ASN，变化即告警 |

### 8.4 IP 生命周期闭环

代理不是"买来即用"，而是持续循环：获取 → 预检 → 部署 → 监控与轮换 → 冷却与退役，每次状态必须落库。

```mermaid
flowchart LR
    A[获取: 采购或池分配] --> B[预检: 欺诈评分 / DNSBL / ASN 声誉]
    B -- 不通过 --> R[退役并记录原因]
    B -- 通过 --> C[部署: 绑定 account 与环境模板]
    C --> D[监控: 登录成功率 / 403 / 429 / CAPTCHA]
    D -- 正常 --> D
    D -- 命中触发条件 --> E[轮换: 换新静态 ISP IP]
    E --> F[触发人工复核, 禁止静默自动切换]
    F --> C
    D -- 退役判定 --> G[冷却期: 标记 IP 不立即回收]
    G --> R
```

| 环节 | 硬性规则 | 校验方法 |
| --- | --- | --- |
| 预检 | 分配前必须通过欺诈评分 API、DNS 黑名单、ASN 声誉三项检查 | 预检记录缺失的 IP 禁止绑定账号（DB 约束） |
| 轮换触发 | 遇 403/429/CAPTCHA 对该账号触发轮换，**禁止**无差别重试 | 同账号同 IP 15 分钟内 ≥ 3 次 403/CAPTCHA 即开单 |
| 轮换方式 | 静态 ISP 被标记后的轮换本身是"环境变更"信号，**必须同时触发人工复核** | 轮换产生人工工单，未确认前新 IP 不生效 |
| 冷却 | 退役 IP 进冷却池，冷却期内不得分配给任何账号 | 冷却池 IP 的账号绑定查询返回空 |

### 8.5 存储层

账号凭据必须加密落独立存储，不与其他账号混存。令牌采用 ChaCha20-Poly1305，每个令牌绑定 `device_fingerprint_hash` 作为附加认证数据（AAD）——密文与指纹绑定后，令牌迁移到另一环境将无法解密，从密码学层面阻断"环境串号"。**校验方法**：单测构造"用环境 A 指纹解密环境 B 密文"必须失败；跨环境迁移唯一合法路径是重新授权。

---

## 9. 环境模板与联动约束

### 9.1 模板实例化与联动约束

规模化环境制备禁止手工逐个配置。必须定义**环境模板**（如"美区静态 ISP + 某型号移动端 UA + 对应字体集 + 匹配时区 + 语言"），批量实例化 Profile，每个实例自动获得**自洽且互不相同**的参数组合。模板化的价值不是"快"，而是"一致且独立"：几百个环境各自自洽，没有两个共享同一套参数。

最常见的低级关联信号是代理 IP 归属地与系统时区 / 语言矛盾（美区 IP 配亚洲时区）。四个字段必须做成**一组联动约束**，禁止独立随机组合。

| 字段 | 来源 | 联动规则 | 校验方法（实例化时强制） |
| --- | --- | --- | --- |
| `proxy_region` | 模板（ISO 3166-1 alpha-2） | 联动主键，其余由它推导 | — |
| `timezone` | 由 `proxy_region` 映射 | 必须属于该地区合法时区集合 | 断言 `timezone ∈ TIMEZONES[proxy_region]`，否则实例化失败 |
| `language` | 由 `proxy_region` 推导 + 组风格 | 必须属于该地区主流语言集合 | 断言 `language ∈ LANGUAGES[proxy_region]` |
| `user_agent` | 组风格 + 模板 | UA 声称 OS 必须与 §8.3 出口 TCP 栈一致 | 部署前采样出口指纹并与 UA 的 OS 比对 |

**验收标准**：批量实例化 500 个环境后跑一致性脚本，违例数必须为 0。

### 9.2 组间差异化与行为层抖动

防关联的反直觉原则：**组内可有"家族相似性"**（业务上确属同一品牌/同一运营主体），组与组之间才需拉开距离。全局随机与全局一致都是错误极端——前者产生不自然指纹组合，后者直接暴露同源。

| 要求 | 内容 | 校验方法 |
| --- | --- | --- |
| 组间差异（组内可相似） | 代理供应商、地区分布、UA 设备族、字体集、发布时段分布 | 组间两两比对差异维度 ≥ 3；组内同 `group_name` 的 `timezone` / `language` 必须一致 |
| 测试与放量分离 | 测试组用**独立数据中心代理池**与独立参数风格；通过后迁移**素材与结构** | `group_name` 由 `test` 改 `scale` 的 UPDATE 必须被 DB 约束拒绝 |
| 批次时间抖动 | 同批次任务在时间轴错开，账号间间隔服从分布 | 单批次 100 任务：相邻间隔标准差 > 0，同秒任务数 ≤ 1 |
| 账号内间隔语义 | "间隔"指**同一账号**两篇之间的等待，而非账号之间 | 按 `(account_id, created_at DESC)` 取上一篇完成时间计算下次可发时间 |
| 内容去重 | 跨账号发布同素材时标题与描述必须变量注入（同义改写、语序调整） | 素材哈希 + 文本语义相似度超阈值即拒绝入队；拦截计数可在看板查询 |

> "禁止测试账号升级为放量账号"的理由：测试账户的受限记录会污染整条代理与环境链路，且污染不可撤销。

---

## 10. 平台合规清单

### 10.1 应用审核门槛（V1 硬性阻断项）

| 门槛 | 限制 | 违反后果 | 校验方式 |
| --- | --- | --- | --- |
| 未审核应用活跃用户上限 | 5 个创作者/24h（TikTok） | 超限后发布被拒，付费用户体验完全不可用 | 审核状态作为 V1 发布前**硬性阻断项**纳入 DOC-12 门禁；未审核期间创作者计数守卫必须生效 |
| 未审核应用隐私级别 | 所有发布锁定 `SELF_ONLY` | 内容仅自己可见，等于没有发布 | 断言 `privacy_level_options` 仅含 `SELF_ONLY` 时前端展示"仅自己可见"并允许拒绝创建任务 |
| Instagram App Review | 账号级配额依赖审核通过 | 生产账号无法调用发布接口 | 账号接入前校验审核状态并落库 |
| 待处理草稿上限 | 5 条（TikTok） | 超限后新发布被拒 | 发布前查询草稿数，先清理再提交 |

### 10.2 前置校验、媒体规格与内容政策

| 校验项 | 规则 | 违反后果 | 校验方式 |
| --- | --- | --- | --- |
| 创作者信息前置 | TikTok 强制要求 init 之前调用 creator_info 查询，取 `privacy_level_options`、`max_video_post_duration_sec` | 跳过则 init 失败或只能传入非法隐私级别 | `validateCreator` 必须在 `initPublish` 之前调用（编排层顺序断言 + 单测断言调用序列） |
| 隐私级别不硬编码 | 存用户选择，**每次发布重新校验**仍在返回的 options 中 | 公开账号返回 `PUBLIC_TO_EVERYONE`、私密账号返回 `FOLLOWER_OF_CREATOR`，传入列表外的值会失败 | 选项已消失时**中止并返回明确错误**，禁止降级为默认值 |
| 视频时长 / 文件大小 | ≤ `max_video_post_duration_sec`；MP4 ≤ 1GB（TikTok） | 平台拒绝处理或上传中断 | 入队前校验；转码阶段即可拒绝（链路见 DOC-06） |
| 重复内容与审核后移除 | 跨账号同素材/同文本；`publish_id` 返回成功后内容仍可能被移除 | 返回 possible_duplicate 或被移除造成信任损失 | 内容指纹 + 语义相似度（§9.2）；状态机含异步审核阶段（§5），对账任务回收移除信号后置 `failed` 并告警 |
| 跨渠道协同上传 | YouTube 滥用检测监控多账号协同上传 | 配额与账号同时受限 | YouTube 定位精选分发（§2.1），批量矩阵禁止在该平台展开 |

### 10.3 数值与指标纪律

| 规则 | 要求 | 校验方法 |
| --- | --- | --- |
| 数值来源 | 本文平台数值来自源文档记载，属平台外部事实 | 使用前核对 `source_url` 与 `verified_at` |
| 未记载数值 | 源文档未记载的配额、价格、版本号禁止自行填写，必须标注"以平台官方文档为准，须登记于 DOC-09 配额注册表" | 评审检查项；代码评审禁止无来源配额常量 |
| 平台变更 | 配额可不通知变更（Instagram 2025 年即例证） | §3.2 的 90 天老化告警为强制复核周期 |
| 性能指标 | 引用卷五指标（P99 < 500ms、缓存命中 > 95% 等）必须标注 (target) 并指向 DOC-11 压测报告 | 评审逐条核对标注 |

---

## 11. 验收清单

- [ ] 八个适配器方法在三平台均实现且签名与 §1.2 一致；适配器包内无 `tenant_id`、无解密、无 DB/Redis 写入（CI 静态检查通过）
- [ ] 编排层 0 处平台分支（`platform ===` grep 返回 0 行）；三平台配额全部来自 `platform_quota_registry`（含 `source_url` / `verified_at`），无裸数字常量；key 缺失时提交被拒绝并告警，未来生效行不被当前请求读取
- [ ] 四层限流按 §4 处理链实现，令牌桶键含 `account_id`；20 副本并发下 init ≤ 6 次/60s
- [ ] 轮询达 8 次上限后 `platform_ref` 不变，平台侧 init 计数 = 1；`SEND_TO_USER_INBOX` 停止轮询并标注需人工发布
- [ ] 非法状态跃迁被 DB 触发器拒绝；同一幂等键并发提交 10 次只产生 1 次 init
- [ ] 六类错误枚举均有生产样本；`classifyError` 对 null 与非法响应体返回 `unknown`；每平台样本 ≥ 30 条、准确率 100%；TikTok init 429 映射为 `rate_limited_no_retry` 且不进退避器
- [ ] 【P0】锁 key 为 `token_refresh:{account_id}`，临界区覆盖读取—刷新—持久化三段，有故障注入佐证；【P0】持久化顺序为"先写 refresh 再使用 access"；`token_version` 乐观锁生效；20 并发下平台刷新调用恰为 1 次
- [ ] `invalid_grant` 后区分"竞态采纳"与"需重新授权"；±10% 抖动使同分钟到期账号 < 5%
- [ ] 运营账号全部绑定静态 ISP 住宅代理；采集池与运营池出口 IP 交集为空；生产账号无 JS 注入型指纹方案；四处上下文指纹一致；出口 TCP 栈 OS 特征与 UA 一致且有采样记录
- [ ] IP 生命周期五环节均落库；预检缺失的 IP 无法绑定；轮换需人工复核工单，确认前新 IP 不生效
- [ ] 环境模板三元组一致性违例数为 0；测试组账号无法 UPDATE 升级为放量组；单批次 100 任务发布间隔标准差 > 0，同秒任务数 ≤ 1；跨账号文案相似度超阈值被拦截
- [ ] 未审核应用状态下创作者守卫与 `SELF_ONLY` 提示同时生效；`validateCreator` 在 `initPublish` 前调用有单测断言
- [ ] 隐私级别每次发布重新校验，选项消失时中止而非降级；媒体规格在入队前校验；配额行 90 天老化告警已演练，文档与代码无未标注来源的第三方数值

---

## 12. 关联文档

| 文档 | 关系 | 依赖 / 供给 |
| --- | --- | --- |
| DOC-03 系统架构设计 | 上游 | 平台接入域在技术视图中的位置、发布与 GPU Worker 分域、队列按平台拆分的架构依据 |
| DOC-07 API 路由规范 | 对角 | 发布相关路由、错误码表（§4）与幂等细则（§5）；本文六类枚举是其业务错误码的上游分类，`fail_code` 取值以 DOC-07 §4.3 为准 |
| DOC-06 功能链路说明 | 下游 | 消费本文状态机与错误枚举实现账号授权与矩阵发布；令牌刷新以 §7 为唯一实现规范 |
| DOC-08 数据架构与存储设计 | 对角 | `publish_tasks` / `social_accounts` 字段语义、`token_version` 乐观锁、RLS 与注册表 DDL 以 DOC-08 为准 |
| DOC-10 AI Agent 编排与 RAG | 下游 | 二创流水线复用本文幂等、状态机与硬审核门约束；评论拉取复用 `fetchComments` 契约 |
| DOC-11 DevOps 与可观测性 | 下游 | 消费本文告警阈值（令牌刷新失败率、发布失败率、轮询超时、配额老化）落地为 Prometheus 规则与 SLO |
| DOC-12 路线图与验收门禁 | 下游 | §7 的 P0 铁律与 §10.1 的应用审核阻断项进入 V1 门禁 |

> **失败模式提醒**：矩阵系统事故几乎不是"代码写错"，而是**顺序写错**（先发请求后落库、超时后重提、非法跃迁直跳终态、限流按 Worker 而非按账号）。每条"禁止"都对应一次可复现的数据损毁路径，评审须逐条对照。

---

## 文档追溯信息

| 属性     | 值 |
| -------- | --- |
| 文档版本 | v1.0.0 |
| 创建日期 | 2026-06-01 |
| 更新日期 | 2026-12-01 |
| 文档状态 | stable |
| 维护团队 | YanYuCloudCube Team |
| 关联文档 | DOC-03、DOC-06、DOC-07、DOC-08、DOC-10、DOC-11、DOC-12 |

---

<div align="center">

> 「**_YanYuCloudCube_**」言启象限 | 语枢未来
> 「**_Words Initiate Quadrants, Language Serves as Core for the Future_**」
> 「**_All things converge in cloud pivot; Deep stacks ignite a new era of intelligence_**」

**© 2025-2026 YYC³ Team. All Rights Reserved.**

</div>
