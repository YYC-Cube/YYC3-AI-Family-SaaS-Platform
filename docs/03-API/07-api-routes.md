---
doc_id: DOC-07
file: 03-API/07-api-routes.md
description: YYC³ API 路由规范与接口契约 — 路由总表、关键接口样例、错误码与幂等细则的唯一真相源
title: API 路由规范与接口契约
author: YanYuCloudCube Team <admin@yanyucloud.com>
version: v1.0.0
created: 2026-11-23
updated: 2026-12-01
status: stable
owner: 后端架构组
upstream: [DOC-03, DOC-04, DOC-06]
downstream: [DOC-09, DOC-10, DOC-11, DOC-13]
tags: [API, REST, 路由, 契约, 幂等, 错误码]
category: reference
language: zh-CN
audience: backend,frontend,open-platform
complexity: intermediate
---

<div align="center">

# API 路由规范与接口契约

> **_YanYuCloudCube_**
> _言启象限 | 语枢未来_
> **_Words Initiate Quadrants, Language Serves as Core for Future_**
> _万象归元于云枢 | 深栈智启新纪元_
> **_All things converge in cloud pivot; Deep stacks ignite a new era of intelligence_**

| 属性         | 值                                                                        |
| ------------ | ------------------------------------------------------------------------- |
| **文档版本** | v1.0.0                                                                    |
| **发布日期** | 2026-12-01                                                                |
| **文档性质** | 参考（Reference）：对外接口的唯一真相源 —— 路由、字段、错误码均以此为准 |
| **适用范围** | 前后端联调、开放平台接入、契约测试与 OpenAPI 生成                         |

</div>

---

> 本文是**唯一的对外接口真相源**。任何路由、字段、错误码的新增或变更，必须同时更新三处：本文、`packages/contracts` 的 Zod schema、DOC-B 的 ADR（若为破坏性变更）。

---

## 📋 目录

- [1. 通用约定](#1-通用约定)
- [2. 路由总表](#2-路由总表)
- [3. 关键接口契约样例](#3-关键接口契约样例)
- [4. 错误码表](#4-错误码表)
- [5. 幂等设计细则](#5-幂等设计细则)
- [6. 契约治理](#6-契约治理)
- [7. 验收清单](#7-验收清单)
- [8. 关联文档](#8-关联文档)
- [文档追溯信息](#文档追溯信息)

---

## 1. 通用约定

### 1.1 基础规范

| 项 | 约定 |
| --- | --- |
| 协议 | HTTPS only，HTTP 请求 301 跳转 |
| 风格 | RESTful；批量操作使用 `POST /{resource}:batch` 子资源动词 |
| 版本 | 路径版本 `/api/v1/...`；破坏性变更升 `v2`，`v1` 保留不少于 6 个月 |
| 租户路由 | 生产使用子域名 `{tenant_slug}.app.example.com`，网关将 slug 解析为 `tenant_id` 后**只下发内部 tenant_id** |
| ID 格式 | UUID v4；对外不暴露自增 ID |
| 时间 | 请求与响应一律 RFC3339 UTC（`2026-06-01T08:00:00Z`），展示层转换时区 |
| 金额 | 整数最小货币单位（分），附 `currency` 字段 |
| 字符集 | UTF-8；多语言文本不做 transliteration |
| 命名 | URL 用 kebab-case，字段用 snake_case（与 DB 一致，减少映射层） |

### 1.2 必带请求头

| Header | 必填 | 说明 |
| --- | --- | --- |
| `Authorization: Bearer <jwt>` | 是（除公开路由） | 访问令牌 |
| `X-Request-Id` | 是 | 客户端生成的 UUID，用于全链路追踪 |
| `Idempotency-Key` | 写操作必填 | 幂等键，服务端持久化 24 小时 |
| `X-Api-Version` | 否 | 显式声明期望的语义版本 |
| `Accept-Language` | 否 | 响应本地化语言 |

> **禁止**客户端传 `X-Tenant-ID` 作为授权依据。若网关保留该头做路由辅助，必须与验证后的映射比对，不一致即拒绝，且**绝不向后端转发两个可能冲突的值**。

### 1.3 统一响应包络

成功：

```json
{
  "code": "OK",
  "data": { },
  "request_id": "0b1f9c1e-...",
  "server_time": "2026-06-01T08:00:00Z"
}
```

失败：

```json
{
  "code": "PUBLISH_RATE_LIMITED_NO_RETRY",
  "message": "平台初始化端点触发限流，本次不可自动重试",
  "retryable": false,
  "details": { "platform": "tiktok", "retry_after_seconds": 600 },
  "request_id": "0b1f9c1e-...",
  "server_time": "2026-06-01T08:00:00Z"
}
```

### 1.4 分页、过滤、排序

| 参数 | 约定 | 默认 |
| --- | --- | --- |
| `page` / `page_size` | 页码分页，`page_size` ≤ 100 | 1 / 20 |
| `cursor` | 大结果集（评论、指标）使用游标分页，与 `page` 互斥 | 无 |
| `sort` | `field:asc\|desc`，白名单字段 | 按资源定义 |
| `fields` | 稀疏字段集，减少载荷 | 全部 |
| 过滤 | 显式命名参数（`platform`、`status`、`from`、`to`），不接受任意表达式 | 无 |

响应必须返回 `meta: { page, page_size, total, next_cursor }`。

### 1.5 限流与配额响应头

| Header | 说明 |
| --- | --- |
| `X-RateLimit-Limit` / `X-RateLimit-Remaining` / `X-RateLimit-Reset` | 租户级限流 |
| `X-Account-Quota-Remaining` | 账号级发布配额（若涉及） |
| `Retry-After` | 429 时必须返回 |

---

## 2. 路由总表

> 列含义：**幂等** = 是否要求 `Idempotency-Key`；**限流** = 租户级档位（L/M/H）；**链路** = 对应 DOC-06 的链路编号。

### 2.1 认证与租户（identity）

| 方法 | 路径 | 权限 | 说明 | 幂等 | 限流 | 链路 |
| --- | --- | --- | --- | --- | --- | --- |
| POST | `/api/v1/auth/login` | 公开 | 账号密码 / OAuth 登录，返回 access + refresh | 否 | L | — |
| POST | `/api/v1/auth/refresh` | 公开（凭 refresh） | 刷新会话令牌 | 否 | L | — |
| POST | `/api/v1/auth/logout` | 用户 | 注销并吊销 refresh | 是 | L | — |
| GET | `/api/v1/auth/me` | 用户 | 当前用户 + 所属租户 + 角色 | — | H | — |
| GET | `/api/v1/tenants/{tenantId}` | 租户管理员 | 租户信息与配置 | — | H | — |
| PATCH | `/api/v1/tenants/{tenantId}` | 租户管理员 | 更新租户配置（时区、语言、默认代理区） | 是 | M | — |
| GET | `/api/v1/tenants/{tenantId}/members` | 租户成员 | 成员列表 | — | M | — |
| POST | `/api/v1/tenants/{tenantId}/members` | 租户管理员 | 邀请成员 | 是 | M | — |
| PATCH | `/api/v1/members/{memberId}` | 租户管理员 | 修改角色 / 停用 | 是 | M | — |

### 2.2 社媒账号（social）

| 方法 | 路径 | 权限 | 说明 | 幂等 | 限流 | 链路 |
| --- | --- | --- | --- | --- | --- | --- |
| POST | `/api/v1/social/oauth/{platform}/start` | 用户 | 生成带 state+PKCE 的授权 URL | 是 | L | L6 |
| POST | `/api/v1/social/oauth/callback` | 公开（验签 state） | 三方授权回调，换取并加密存储令牌 | 是 | L | L6 |
| GET | `/api/v1/social/accounts` | 用户 | 已授权账号列表（支持 `group`/`platform`/`status` 过滤） | — | H | L6 |
| GET | `/api/v1/social/accounts/{accountId}` | 用户 | 账号详情（含环境模板摘要，令牌永不返回） | — | H | L6 |
| PATCH | `/api/v1/social/accounts/{accountId}` | 用户 | 修改分组、备注、代理区（受联动约束） | 是 | M | L6 |
| DELETE | `/api/v1/social/accounts/{accountId}` | 租户管理员 | 解绑并吊销（软删除 + 令牌清除） | 是 | L | L6 |
| GET | `/api/v1/social/accounts/{accountId}/health` | 用户 | 健康度：令牌剩余时长、限流状态、最近失败 | — | H | L6 |
| POST | `/api/v1/social/accounts/{accountId}/reauthorize` | 用户 | 重新发起授权（账号异常时的恢复路径） | 是 | L | L6 |
| GET | `/api/v1/social/groups` | 用户 | 账号分组（核心/增长/矩阵） | — | H | L6 |

### 2.3 内容生成与素材（ai / media）

| 方法 | 路径 | 权限 | 说明 | 幂等 | 限流 | 链路 |
| --- | --- | --- | --- | --- | --- | --- |
| POST | `/api/v1/ai/parse-url` | 用户 | 解析爆款链接，提取脚本/画面/音频结构 | 是 | M | L1 |
| POST | `/api/v1/ai/generate-copy` | 用户 | 批量生成标题/话题标签/脚本文案 | 是 | M | L1 |
| POST | `/api/v1/ai/image-generate` | 用户 | 图片生成（角色图/封面） | 是 | L | L1 |
| POST | `/api/v1/ai/video-recreate` | 用户 | 提交视频二创任务（异步，返回 job_id） | 是 | L | L1 |
| GET | `/api/v1/ai/video-recreate/{jobId}` | 用户 | 任务与五阶段进度 | — | H | L1 |
| POST | `/api/v1/ai/video-recreate/{jobId}/scenes/{sceneId}/review` | 用户 | 角色图人工审核（**硬审核门**） | 是 | M | L1 |
| POST | `/api/v1/ai/video-recreate/{jobId}/cancel` | 用户 | 取消任务（已产生的费用不退还） | 是 | M | L1 |
| POST | `/api/v1/media/upload` | 用户 | 直传凭证（signed URL），不经过业务服务 | 是 | M | L1 |
| GET | `/api/v1/media/{mediaId}` | 用户 | 素材元信息与转码状态 | — | H | L1 |

### 2.4 发布（publish）

| 方法 | 路径 | 权限 | 说明 | 幂等 | 限流 | 链路 |
| --- | --- | --- | --- | --- | --- | --- |
| POST | `/api/v1/publish/tasks` | 用户 | 创建多平台发布任务（支持定时） | **是** | M | L1 |
| GET | `/api/v1/publish/tasks` | 用户 | 任务列表（`status`/`platform`/`account_id`/`from`/`to`） | — | H | L1 |
| GET | `/api/v1/publish/tasks/{taskId}` | 用户 | 任务详情 + 轮询进度 + 失败原因分类 | — | H | L1 |
| POST | `/api/v1/publish/tasks/{taskId}/retry` | 用户 | 人工重试（仅 `FAILED` 且 `retryable=true` 允许） | 是 | M | L1 |
| POST | `/api/v1/publish/tasks/{taskId}/cancel` | 用户 | 取消未开始的任务 | 是 | M | L1 |
| GET | `/api/v1/publish/calendar` | 用户 | 排期日历（账号 × 日期） | — | M | L1 |
| GET | `/api/v1/publish/quota` | 用户 | 各平台剩余配额与下次重置时间 | — | H | L1 |

### 2.5 数据分析（analytics）

| 方法 | 路径 | 权限 | 说明 | 幂等 | 限流 | 链路 |
| --- | --- | --- | --- | --- | --- | --- |
| GET | `/api/v1/analytics/overview` | 用户 | 数据总览卡片 + 趋势 | — | M | L2 |
| GET | `/api/v1/analytics/traffic` | 用户 | 流量结构、来源分布、转化漏斗 | — | M | L2 |
| GET | `/api/v1/analytics/works` | 用户 | 作品维度明细列表 | — | M | L2 |
| GET | `/api/v1/analytics/sources` | 用户 | 来源分布（推荐/搜索/外部） | — | M | L2 |
| GET | `/api/v1/analytics/funnel` | 用户 | 评论→线索→触达→转化漏斗 | — | M | L2 |
| GET | `/api/v1/analytics/best-time` | 用户 | 最佳发布时间热力图 | — | M | L2 |
| GET | `/api/v1/analytics/benchmarks` | 用户 | 行业/竞品大盘对比 | — | L | L2 |

### 2.6 评论与线索（signals）

| 方法 | 路径 | 权限 | 说明 | 幂等 | 限流 | 链路 |
| --- | --- | --- | --- | --- | --- | --- |
| GET | `/api/v1/signals/comments` | 用户 | 聚合评论列表（按意向等级/情感/平台过滤，游标分页） | — | M | L3 |
| POST | `/api/v1/signals/comments/{commentId}/reply` | 用户 | 回复评论（支持 AI 润色；受长度与语气约束） | 是 | M | L4 |
| POST | `/api/v1/signals/comments/{commentId}/translate` | 用户 | 翻译（按需，不落原文） | 是 | M | L3 |
| POST | `/api/v1/signals/comments/{commentId}/reanalyze` | 用户 | 重跑信号管道（用于纠正误判） | 是 | L | L3 |
| GET | `/api/v1/signals/leads` | 用户 | 线索列表（按 `final_score` 与冷却状态排序） | — | M | L3 |
| GET | `/api/v1/signals/leads/{leadId}` | 用户 | 线索详情（评分维度、证据引文、建议动作） | — | M | L3 |
| POST | `/api/v1/signals/leads/{leadId}/claim` | 用户 | 认领线索（进入冷却期，防重复触达） | 是 | M | L3 |
| PATCH | `/api/v1/signals/leads/{leadId}` | 用户 | 更新状态（已触达/转化/忽略） | 是 | M | L3 |
| GET | `/api/v1/signals/keywords` | 租户管理员 | 意图词库（含否定/条件模式） | — | M | L3 |
| PUT | `/api/v1/signals/keywords` | 租户管理员 | 更新意图词库（热生效） | 是 | L | L3 |

### 2.7 知识库（knowledge）

| 方法 | 路径 | 权限 | 说明 | 幂等 | 限流 | 链路 |
| --- | --- | --- | --- | --- | --- | --- |
| GET | `/api/v1/knowledge/bases` | 用户 | 知识库列表 | — | M | L4 |
| POST | `/api/v1/knowledge/bases` | 用户 | 创建知识库 | 是 | L | L4 |
| PATCH | `/api/v1/knowledge/bases/{kbId}` | 用户 | 更新检索参数（分段策略、top_k） | 是 | M | L4 |
| POST | `/api/v1/knowledge/bases/{kbId}/documents` | 用户 | 上传文档并触发分段索引 | 是 | L | L4 |
| GET | `/api/v1/knowledge/bases/{kbId}/documents` | 用户 | 文档与索引状态 | — | M | L4 |
| DELETE | `/api/v1/knowledge/documents/{docId}` | 用户 | 删除文档与其 chunk 向量 | 是 | M | L4 |
| POST | `/api/v1/knowledge/search` | 用户 | 检索调试（**强制租户过滤**，返回命中与分数） | 是 | M | L4 |

### 2.8 Webhook 入站（公开但验签）

| 方法 | 路径 | 权限 | 说明 | 幂等 | 限流 | 链路 |
| --- | --- | --- | --- | --- | --- | --- |
| POST | `/api/v1/webhooks/{platform}/comments` | 公开（HMAC 验签） | 评论推送 | 是（事件 ID 去重） | — | L3 |
| POST | `/api/v1/webhooks/{platform}/publish-status` | 公开（HMAC 验签） | 发布状态回调 | 是 | — | L1 |
| POST | `/api/v1/webhooks/payments/{provider}` | 公开（HMAC 验签） | 订阅计费回调 | 是 | — | — |

Webhook 强制要求：验签（HMAC + 时间窗 ≤ 5 分钟）→ 幂等去重 → **立即 200** → 异步处理。**禁止**在 Webhook 处理线程内做长耗时操作。

### 2.9 内部路由（网关强制拦截公网）

| 方法 | 路径 | 调用方 | 说明 |
| --- | --- | --- | --- |
| POST | `/api/v1/internal/token/refresh-callback` | token-worker | 刷新结果回写 |
| POST | `/api/v1/internal/publish/status` | publish-worker | 发布状态同步 |
| POST | `/api/v1/internal/metrics/ingest` | metrics-collector | 指标写入 ClickHouse |
| POST | `/api/v1/internal/signals/analyze` | ai-services | 信号分析结果回写 |
| POST | `/api/v1/internal/tenants/verify` | gateway | 主体 → 权威租户映射（仅内网 mTLS） |

**红线**：`/internal/*` 必须在网关层返回 404（而非 403），避免探测；不得依赖后端服务的"自觉"。调用方必须 mTLS 或内部签名。

---

## 3. 关键接口契约样例

### 3.1 创建发布任务

`POST /api/v1/publish/tasks`

```json
{
  "idempotency_key": "tenant-7f3a:batch-20260601-01:acct-9c2e:tiktok",
  "content": {
    "title": "Summer Collection 2026",
    "caption": "New arrivals...",
    "hashtags": ["#summer", "#ootd"],
    "media": [{ "media_id": "m_01H...", "type": "video" }]
  },
  "targets": [
    { "account_id": "a_01H...", "platform": "tiktok" },
    { "account_id": "a_01H...", "platform": "youtube" }
  ],
  "schedule": { "mode": "scheduled", "at": "2026-06-02T09:30:00Z", "jitter_seconds": 180 }
}
```

```json
{
  "code": "OK",
  "data": {
    "task_ids": ["t_01H...", "t_01H..."],
    "status": "PENDING",
    "quota_precheck": [
      { "platform": "youtube", "remaining_today": 3, "reset_at": "2026-06-02T00:00:00Z" }
    ]
  },
  "request_id": "..."
}
```

**行为约定**：

- 同一 `idempotency_key` 重复提交返回 **200 + 原 task_ids**（不是 409，也不是新建）。
- `schedule.jitter_seconds` 用于批次抖动，服务端在区间内随机偏移实际执行时刻，避免多账号秒级同步。
- 若账号当日配额不足，任务仍创建但状态为 `PENDING` 且 `scheduled_at` 顺延至次日，响应中体现 `deferred_reason`。

### 3.2 查询发布任务

`GET /api/v1/publish/tasks/{taskId}`

```json
{
  "code": "OK",
  "data": {
    "task_id": "t_01H...",
    "platform": "tiktok",
    "account_id": "a_01H...",
    "status": "PROCESSING",
    "platform_ref": "publish_id_xyz",
    "poll_attempts": 3,
    "next_poll_at": "2026-06-01T08:01:10Z",
    "fail_code": null,
    "retryable": false,
    "created_at": "2026-06-01T08:00:00Z"
  }
}
```

> `platform_ref` 一旦写入**永不因超时被清空**。轮询超上限时返回 `status=failed` + `stage=poll_timeout` + `fail_code=PUBLISH_POLL_TIMEOUT`，该句柄仍保留供人工核查（语义非终态，只能续查不能重新 init）。

### 3.3 线索详情

`GET /api/v1/signals/leads/{leadId}`

```json
{
  "code": "OK",
  "data": {
    "lead_id": "l_01H...",
    "source_comment_id": "c_01H...",
    "signal_type": "price_inquiry",
    "confidence": 0.91,
    "icp_gate": 1,
    "decay_lambda": 0.0144,
    "base_score": 88,
    "final_score": 88,
    "dimensions": [
      { "name": "purchase_signal", "score": 0.95, "evidence": "What is your MOQ for 500 units?" },
      { "name": "fit", "score": 0.9, "evidence": "stainless steel tumbler" },
      { "name": "urgency", "score": 0.7, "evidence": "before Q3" },
      { "name": "role", "score": 0.8, "evidence": "we are a distributor" },
      { "name": "negative_risk", "score": 0.0, "evidence": null }
    ],
    "suggested_action": "Send MOQ + lead time in DM within 24h",
    "cooldown_until": null,
    "model_version": "triage-2026-05"
  }
}
```

### 3.4 视频二创：角色图审核（硬审核门）

`POST /api/v1/ai/video-recreate/{jobId}/scenes/{sceneId}/review`

```json
{ "decision": "approved", "note": "服装与场景一致" }
```

行为：`decision != approved` 时，该 job 的换人阶段**不得执行**；若已提交，服务端对后续换人请求返回 `403 VIDEO_REVIEW_GATE_BLOCKED`，并在 `details` 中给出未过审镜头列表。

---

## 4. 错误码表

### 4.1 命名规则

`{DOMAIN}_{CONDITION}`，全大写下划线。业务错误码一经发布**不得复用含义**，废弃码保留并标注 `deprecated`。

### 4.2 通用错误

| HTTP | code | 说明 | retryable |
| --- | --- | --- | --- |
| 400 | `VALIDATION_FAILED` | 参数校验失败（`details` 给字段级错误） | false |
| 401 | `AUTH_UNAUTHORIZED` | 未认证或令牌失效 | false |
| 403 | `AUTH_FORBIDDEN` | 无权限（含跨租户访问） | false |
| 404 | `RESOURCE_NOT_FOUND` | 资源不存在（跨租户一律 404） | false |
| 409 | `STATE_CONFLICT` | 当前状态不允许该操作 | false |
| 409 | `IDEMPOTENCY_KEY_CONFLICT` | 同一幂等键的请求体与首次请求不一致（`request_hash` 不同） | false |
| 429 | `RATE_LIMITED` | 租户级限流 | true（按 `retry_after`） |
| 500 | `INTERNAL_ERROR` | 未预期异常 | true（有限次） |

### 4.3 业务错误

| HTTP | code | 说明 | retryable |
| --- | --- | --- | --- |
| 403 | `VIDEO_REVIEW_GATE_BLOCKED` | 角色图未过审，禁止换人 | false |
| 409 | `PUBLISH_DUPLICATE_PUBLISH_ID` | 试图对同一 `publish_id` 重复 init | false |
| 422 | `PUBLISH_POLL_TIMEOUT` | 轮询超上限，已转人工 | false |
| 429 | `PUBLISH_RATE_LIMITED_NO_RETRY` | 平台 init 端点限流，**禁止自动重试** | false |
| 429 | `PUBLISH_QUOTA_EXHAUSTED` | 平台配额耗尽 | true（次日重置） |
| 422 | `PUBLISH_CONTENT_REMOVED` | 平台审核移除内容（终态，不可重试） | false |
| 422 | `PUBLISH_CONTAINER_TIMEOUT` | 平台侧容器创建/处理超时（IG 常见），走恢复路径而非重新 init | false |
| 422 | `PUBLISH_PRIVACY_OPTION_UNAVAILABLE` | 所选隐私级别已不在 `creator_info` 返回项中，必须中止并明示 | false |
| 409 | `ACCOUNT_TOKEN_INVALID` | 令牌失效需重新授权 | false |
| 409 | `ACCOUNT_ENV_MISMATCH` | 代理区与时区/语言不匹配 | false |
| 422 | `AI_COST_LIMIT_EXCEEDED` | 任务费用超上限 | false |
| 409 | `LEAD_COOLDOWN_ACTIVE` | 线索冷却期内不可重复触达 | false |
| 403 | `KB_TENANT_SCOPE_VIOLATION` | 检索越权（缺少租户过滤） | false |

---

## 5. 幂等设计细则

| 场景 | 幂等键建议 | 服务端行为 |
| --- | --- | --- |
| 创建发布任务 | `{tenant}:{batch}:{account}:{platform}` | 已存在返回原 task，不新建 |
| 视频二创提交 | `{tenant}:{source_video_hash}:{config_hash}` | 已存在返回原 job |
| 评论回复 | `{comment_id}:{reply_hash}` | 已存在返回原回复 |
| Webhook | 平台事件 ID | 已处理直接 200 |
| 支付回调 | 平台交易号 | 已处理直接 200 |

服务端实现：`IdempotencyGuard` 以 `(tenant_id, key)` 唯一约束存储 `{request_hash, response_snapshot, expires_at}`；命中且 `request_hash` 不一致 → 返回 `409 IDEMPOTENCY_KEY_CONFLICT`。

---

## 6. 契约治理

| 事项 | 规则 |
| --- | --- |
| 真相源 | `packages/contracts` 的 Zod schema；OpenAPI 3.1 由其生成，禁止手写两份 |
| 契约测试 | CI 必须跑 `pnpm test:contract`：请求/响应与 schema 一致，否则阻断合并 |
| 破坏性变更定义 | 删除字段、改字段类型、改状态机跃迁、改错误码含义 |
| 破坏性变更流程 | 新增 `v2` 路由 → 双写期 → 客户端迁移 → `v1` 标记 deprecated → 6 个月后下线 |
| 文档同步 | 本文与 contracts 必须在**同一个 PR** 内更新 |
| 公开 API | 面向开放平台的 API 需单独限流档位与独立 API Key，不与内部会话令牌混用 |

---

## 7. 验收清单

- [ ] §2 全部路由在 `packages/contracts` 中有对应 schema，契约测试通过
- [ ] 所有写操作均要求 `Idempotency-Key`，缺失返回 400
- [ ] 所有跨租户访问返回 404（非 403），无资源存在性泄露
- [ ] `/api/v1/internal/*` 在网关层对公网返回 404，且有测试用例
- [ ] Webhook 路由验签失败返回 401，重放（>5 分钟）返回 401
- [ ] `PUBLISH_RATE_LIMITED_NO_RETRY` 在客户端 SDK 中被标记为不可重试
- [ ] 429 响应一律携带 `Retry-After`
- [ ] 错误码表无重复语义，废弃码已标注
- [ ] OpenAPI 文档可自动生成并发布到内部开发者门户
- [ ] 分页接口均返回 `meta`，大结果集使用游标

---

## 8. 关联文档

| 文档 | 关系 |
| --- | --- |
| DOC-03 系统架构 | 上游：路由分层与信任边界 |
| DOC-04 技术栈 | 上游：网关与契约生成机制 |
| DOC-06 功能链路 | 上游：本文路由是链路的入口与出口 |
| DOC-08 数据架构 | 下游：路由返回的状态来自哪张表 |
| DOC-09 平台适配 | 下游：平台错误如何映射为本文错误码 |
| DOC-10 AI 编排 | 下游：`/ai/*` 与 `/signals/*` 的内部实现 |
| DOC-13 工程规范 | 下游：契约测试与评审检查项 |

---

## 文档追溯信息

| 属性     | 值                                                     |
| -------- | ------------------------------------------------------ |
| 文档版本 | v1.0.0                                                 |
| 创建日期 | 2026-11-23                                             |
| 更新日期 | 2026-12-01                                             |
| 文档状态 | stable                                                 |
| 维护团队 | YanYuCloudCube Team                                    |
| 关联文档 | DOC-03、DOC-04、DOC-06、DOC-08、DOC-09、DOC-10、DOC-13 |

---

<div align="center">

> 「**_YanYuCloudCube_**」言启象限 | 语枢未来
> 「**_Words Initiate Quadrants, Language Serves as Core for the Future_**」
> 「**_All things converge in cloud pivot; Deep stacks ignite a new era of intelligence_**」

**© 2025-2026 YYC³ Team. All Rights Reserved.**

</div>
