---
doc_id: DOC-API01
file: 03-API/01-接口契约与OpenAPI.md
description: 以 packages/contracts 为代码真相源，给出 Zod → TS 类型 → OpenAPI 3.1 的派生链、新增路由契约的三步法、契约测试清单与错误码查表机制
title: 接口契约与 OpenAPI 生成
author: YanYuCloudCube Team <admin@yanyucloud.com>
version: v1.0.0
created: 2026-12-01
updated: 2026-12-01
status: stable
owner: 后端架构组
upstream: [DOC-07, DOC-04, DOC-13]
downstream: [DOC-14, DOC-12]
tags: [契约, OpenAPI, Zod, 错误码, 契约测试]
category: reference
language: zh-CN
audience: backend-developers,frontend-developers,qa
complexity: intermediate
---

<div align="center">

# 接口契约与 OpenAPI 生成

> **_YanYuCloudCube_**
> _言启象限 | 语枢未来_
> **_Words Initiate Quadrants, Language Serves as Core for Future_**
> _万象归元于云枢 | 深栈智启新纪元_
> **_All things converge in cloud pivot; Deep stacks ignite a new era of intelligence_**

| 属性         | 值                                                             |
| ------------ | -------------------------------------------------------------- |
| **文档版本** | v1.0.0                                                          |
| **发布日期** | 2026-12-01                                                      |
| **文档性质** | 参考（Reference）：接口契约的代码侧规则与生成流程               |
| **适用范围** | `packages/contracts`、`.openapi/openapi.json`、契约测试三组 |

</div>

---

## 📋 目录

- [1. 契约真相源与派生链](#1-契约真相源与派生链)
- [2. 契约包构成](#2-契约包构成)
- [3. 生成 OpenAPI 3.1 的操作步骤](#3-生成-openapi-31-的操作步骤)
- [4. 新增一条路由契约：三步法与验收](#4-新增一条路由契约三步法与验收)
- [5. 契约测试清单](#5-契约测试清单)
- [6. 错误码与 ERROR_HTTP_STATUS 查表机制](#6-错误码与-error_http_status-查表机制)
- [7. 与 DOC-07 的双向同步](#7-与-doc-07-的双向同步)
- [8. 契约覆盖率台账](#8-契约覆盖率台账)
- [9. 验收清单](#9-验收清单)
- [10. 关联文档](#10-关联文档)
- [文档追溯信息](#文档追溯信息)

---

## 1. 契约真相源与派生链

### 1.1 两个真相源

| 真相源 | 位置 | 回答的问题 | 变更节奏 |
| --- | --- | --- | --- |
| **文档真相源** | [DOC-07](07-api-routes.md) §2 路由总表、§4 错误码表 | 为什么有这条接口、权限与错误语义是什么 | 迭代级（评审驱动） |
| **代码真相源** | `packages/contracts` | 字段名、类型、必填性、状态码是什么 | 提交级（代码驱动） |

两者由**测试强制同步**（§5）：文档改而代码不改，`pnpm test:contract` 失败；代码改而文档不改，同样失败。**禁止**只改一侧后以"下次同步"为由合并。

### 1.2 三层派生链

```text
Zod schema（唯一手写层）
   │ z.infer → TypeScript 类型（前端 / 服务端 / 测试共用，零运行时开销）
   │ zod-to-openapi 注册 → OpenAPI 3.1（.openapi/openapi.json，机器可读）
   ▼
```

规则：手写层只有 Zod，**禁止**再手写一份 interface；OpenAPI 只由生成器产出，**禁止**手改 `.openapi/openapi.json`（被覆盖是正确行为）；生成入口是 `scripts/gen-openapi.ts`，业务 schema **禁止**写在脚本内。

### 1.3 现行产物规模（2026-12-01 实测）

```bash
pnpm openapi:build
# openapi: F:/YYC3-66/YYC3-AI-Family-SaaS-Platform/.openapi/openapi.json
# paths: 57
# contract coverage: 43/66
```

| 指标 | 值 | 校验方法 |
| --- | --- | --- |
| 路由定义（`ROUTES` 数组长度） | 66 | `pnpm test:contract` |
| OpenAPI `paths` 条目 | 57 | `pnpm openapi:build` 输出的 `paths:` 行 |
| OpenAPI operation（method 级） | 66 | 遍历 `paths.*` 方法键求和 |
| 同一路径承载多方法 | 8 条路径 / 9 个额外方法 | 66 − 57 = 9，差额全部来自这 8 条路径 |
| 已具备完整请求/响应契约 | 16（24.2%） | `x-contract-coverage.covered` |
| 错误码 | 21 | `ERROR_HTTP_STATUS` 键数量 |
| OpenAPI 版本 | 3.1.0 | 产物根 `openapi` 字段 |

8 条多方法路径：`/api/v1/knowledge/bases`、`/api/v1/knowledge/bases/{kbId}/documents`、`/api/v1/publish/tasks`、`/api/v1/signals/keywords`、`/api/v1/signals/leads/{leadId}`、`/api/v1/social/accounts/{accountId}`、`/api/v1/tenants/{tenantId}`、`/api/v1/tenants/{tenantId}/members`。**校验方法**：生成后遍历 `paths` 求方法数之和，必须等于 66。

---

## 2. 契约包构成

| 文件 | 职责 | 禁止放入 |
| --- | --- | --- |
| `src/routes.ts` | 66 条路由的 `RouteDef` 数组、`ROUTES_BY_ID`、`isInternalPath` | 任何 schema 定义 |
| `src/errors.ts` | 21 个错误码 → HTTP 状态、retryable 判定、`ApiErrorCode` 联合类型 | 平台原始错误报文 |
| `src/envelope.ts` | 统一响应包络（`okEnvelope` / `errorEnvelope`） | 业务字段 |
| `src/enums.ts` | 平台、状态、stage、fail_code 等枚举 | 具体接口字段 |
| `src/{publish,social,signals,analytics,knowledge,internal}.ts` | 按业务域分组的 Zod schema | 路由登记 |
| `src/openapi.ts` | `ROUTE_IO` 映射表、`CONTRACT_COVERAGE`、`buildOpenApiDocument()` | 新 schema 本体 |
| `src/index.ts` | 对外导出面（唯一 import 入口） | 实现逻辑 |

路由定义字段语义（`RouteDef`）：

| 字段 | 语义 | 违反后果 |
| --- | --- | --- |
| `id` | 点分小写唯一键，同时作为 OpenAPI `operationId` | SDK 生成方法名冲突 |
| `path` | 必须以 `/api/v1/` 开头 | routes.test.ts 失败 |
| `tag` | 9 个域枚举，必须与 DOC-07 §2 小节一致 | 门户分组错乱 |
| `idempotent` | 是否要求 `Idempotency-Key`（DOC-07 §5） | 写操作无幂等键即重复发帖 |
| `authenticated` | 是否需要租户会话；false 仍需验签或验 state | 未授权访问 |
| `internal` | 网关对公网必须 404（DOC-07 §2.9 红线） | 内网端点被探测 |

**硬规则**：`authenticated` 为真且 tag 不属于 internal/webhooks 的写操作，`idempotent` 必须为 `true`，由 routes.test.ts 第 6 条断言。

---

## 3. 生成 OpenAPI 3.1 的操作步骤

命令固定为 `pnpm openapi:build`（内部执行 `tsx scripts/gen-openapi.ts`），产物路径固定为仓库根目录 `.openapi/openapi.json`，`info.title` 为 `YYC³ AI Family Agent · Public API`，`servers` 使用子域名模板 `https://{tenantSlug}.app.example.com`（DOC-07 §1.1）。

产物中的机器可读约定：

| 位置 | 字段 | 消费方 |
| --- | --- | --- |
| 文档根 | `x-contract-coverage: { total, covered, uncovered }` | CI 报告、DOC-14 §8.7 的 G-7 台账 |
| 每个 operation | `x-idempotent` / `x-authenticated` / `x-internal` | 网关与客户端 SDK 生成器 |
| 每个 operation | `responses.4XX` 指向统一 `errorEnvelope` | 前端错误分支处理 |

未覆盖路由**仍会出现**在 `paths` 中（57 条 path 全量在列），区别只在成功响应有没有 schema。**禁止**用"删掉未覆盖路由"的方式提高覆盖率。

生成后自检三条，缺一即回退：① `paths` 增量等于本次新增的**不同路径**数（不是路由数）；② operation 总数等于 `ROUTES.length`（当前 66）；③ `covered + uncovered.length === total`。

---

## 4. 新增一条路由契约：三步法与验收

以给**已存在于路由表但尚无契约**的 `GET /api/v1/publish/calendar` 补齐契约为例（它属 §8.2 未覆盖 50 条之一）。

**第零步（前置）**：先在 [DOC-07](07-api-routes.md) §2.4 补齐该行权限、幂等、限流、链路口径。理由：DOC-07 是文档真相源，反向追溯纪律要求"先补决策再改代码"（DOC-00 §3.3）。**禁止**先写代码再回填文档。

**第一步：登记路由**（仅新增路径时）。在 `packages/contracts/src/routes.ts` 按 DOC-07 §2 的小节顺序插入一条 `RouteDef`：id 为 `publish.calendar`、method 为 `GET`、path 为 `/api/v1/publish/calendar`、tag 为 `publish`、`idempotent` 为 `false`（GET 不要求幂等键）、`authenticated` 为 `true`、`internal` 为 `false`。已存在的路径**只做第二、三步**，重复登记会让 method+path 唯一性断言失败。

**第二步：定义 Zod schema**。写在 `packages/contracts/src/publish.ts`，**禁止**塞进 `openapi.ts`：

```ts
export const PublishCalendarItemSchema = z.object({
  account_id: z.string().uuid(),
  platform: z.enum(["tiktok", "youtube", "instagram"]),
  scheduled_at: z.string().datetime(),
  task_id: z.string().uuid().nullable()
});
export const PublishCalendarResponseSchema = z.array(PublishCalendarItemSchema);
```

字段名必须与 DOC-07 §3 样例逐字一致（snake_case、时间 RFC3339 UTC、金额整数分）。

**第三步：注册 `ROUTE_IO`**。键必须等于 `RouteDef.id`：`"publish.calendar": { responseData: PublishCalendarResponseSchema }`。`RouteIo` 目前只支持 `status`（默认 200）、`requestBody`、`responseData` 三个键；查询参数与响应头尚未建模，属已知限制，**禁止**在 OpenAPI 产物里手写 `parameters`。

**验收（四条全部满足才算完成）**：

| 断言 | 命令 | 期望 |
| --- | --- | --- |
| 覆盖率上升 1 | `pnpm openapi:build` | `contract coverage: 17/66` |
| path 总数不变 | 同上 | `paths: 57` |
| 契约测试全绿 | `pnpm test:contract` | 0 失败 |
| 文档与代码同 PR | 评审 | DOC-07 与 contracts 同一提交 |

---

## 5. 契约测试清单

契约测试分三组放在 `packages/contracts/test/`，解析 DOC-07 的表格后与代码比对；行为级断言另置 `test/contract/`。

| 文件 | 条数 | 断言要点 | 抓的是哪类错误 |
| --- | --- | --- | --- |
| `routes.test.ts` | 6 | 文档可解析出 >50 条路由；代码与文档路由表**逐条相等**（不多不少）；method+path 唯一；路径均以 `/api/v1/` 开头；`isInternalPath` 与 `internal` 一致；需鉴权的写操作必须要求幂等键 | 偷偷加接口、文档漏记、`/internal/*` 被误标公开、重复发帖风险 |
| `codes.test.ts` | 4 | 文档错误码表可解析（>15 条）；代码与文档错误码集合**完全相同**；每码均有 HTTP 状态（≥400）与 retryable 布尔值；P0 四码 retryable 必须为 false | 代码加码未登记、文档写死码、查表缺键导致运行时 500、重试风暴 |
| `openapi.test.ts` | 4 | 版本为 `3.1.0`；66 条路由全部出现在 `paths` 的 method 级；内部发布状态路由带 `x-internal: true`；`CONTRACT_COVERAGE.total === ROUTES.length` 且 `covered ≥ 10` | 生成器漏循环、网关 404 依据丢失、覆盖率口径与路由表脱节 |

另有 `test/contract/` 13 条行为断言：`api.http.test.ts`（4 条）验 HTTP 状态码、统一包络、幂等重放 Header `x-idempotent-replay`、跨租户 404；`closure.test.ts`（9 条）验 DOC-14 §4.2 的幂等、账号串行、轮询超时不重新 init、租户隔离。**禁止**把行为断言写进 `packages/contracts/test/`——那里只放契约一致性。

---

## 6. 错误码与 ERROR_HTTP_STATUS 查表机制

### 6.1 21 个错误码的构成

| 分组 | 数量 | 成员 |
| --- | --- | --- |
| 通用（DOC-07 §4.2） | 8 | `VALIDATION_FAILED` `AUTH_UNAUTHORIZED` `AUTH_FORBIDDEN` `RESOURCE_NOT_FOUND` `STATE_CONFLICT` `IDEMPOTENCY_KEY_CONFLICT` `RATE_LIMITED` `INTERNAL_ERROR` |
| 业务（DOC-07 §4.3） | 13 | `VIDEO_REVIEW_GATE_BLOCKED` `KB_TENANT_SCOPE_VIOLATION` `PUBLISH_DUPLICATE_PUBLISH_ID` `PUBLISH_POLL_TIMEOUT` `PUBLISH_RATE_LIMITED_NO_RETRY` `PUBLISH_QUOTA_EXHAUSTED` `PUBLISH_CONTENT_REMOVED` `PUBLISH_CONTAINER_TIMEOUT` `PUBLISH_PRIVACY_OPTION_UNAVAILABLE` `ACCOUNT_TOKEN_INVALID` `ACCOUNT_ENV_MISMATCH` `AI_COST_LIMIT_EXCEEDED` `LEAD_COOLDOWN_ACTIVE` |

### 6.2 查表机制（三层，单向）

```text
① ERROR_HTTP_STATUS: Record<code, number>    — 唯一状态码表
② ERROR_RETRYABLE:    Record<code, boolean>  — 唯一可重试判定表
③ AppError(code, message, retryable, details?) — 业务代码只抛错误码
   ↓ Fastify 全局 errorHandler：status = ERROR_HTTP_STATUS[err.code]
```

实现位置：`packages/contracts/src/errors.ts`（①②）、`apps/api/src/service.ts`（③）、`apps/api/src/server.ts`（handler 查表）。

### 6.3 硬规则

1. **禁止**业务代码写 `reply.status(409)` 这类字面量；状态只从 `ERROR_HTTP_STATUS` 查，否则文档与实现必然漂移。
2. **禁止**在业务分支内自定义 retryable；判定集中在 `ERROR_RETRYABLE`，客户端 SDK 直接消费该表。
3. 新增错误码必须一次做满三件事：DOC-07 §4 加行、`ERROR_HTTP_STATUS` 加键、`ERROR_RETRYABLE` 加键；漏第三项在编译期即报错（`Record<ApiErrorCode, boolean>` 穷尽检查）。
4. 错误码一经发布**不得复用含义**；废弃码保留并标注 `deprecated`（DOC-07 §4.1）；未预期异常一律落 `INTERNAL_ERROR`，**禁止**把平台原始报文透给前端。

---

## 7. 与 DOC-07 的双向同步

### 7.1 同步由测试强制，不靠纪律

| 变更动作 | 若不改另一侧 | 失败断言 | 现象 |
| --- | --- | --- | --- |
| 只在 DOC-07 加一行路由 | 代码缺定义 | routes.test.ts 第 2 条 | "仅文档中存在"不为空 |
| 只在 `routes.ts` 加路由 | 文档缺行 | routes.test.ts 第 2 条 | "仅代码中存在"不为空 |
| 只在 DOC-07 加错误码 | 代码缺键 | codes.test.ts 第 2 条 | "文档多出" |
| 只在 `errors.ts` 加码 | 文档缺行 | codes.test.ts 第 2 条 | "代码多出" |

因此"文档与代码在同一个 PR 内更新"（DOC-07 §6）是**可执行断言**：不满足即测试失败，不存在凭评审放行的路径。

### 7.2 破坏性变更与唯一允许的差异

删除字段、改字段类型、改错误码含义、改状态机跃迁四类，按 DOC-07 §6 执行：新增 `v2` 路由 → 双写期 → 客户端迁移 → `v1` 标 deprecated → 6 个月后下线；同时在 DOC-B 登记 ADR 并提升 DOC-07 的 MAJOR 版本。**校验方法**：CI 对比基线 OpenAPI 的 diff 分类，破坏性 diff 无 ADR 链接即失败（DOC-11 §6.2）。

唯一允许不一致的边界：DOC-07 §2 的"权限"是人类可读口径（如"租户管理员"），代码侧只表达 `authenticated` 布尔值，不建模角色。角色级授权由服务层实现，**禁止**在 `RouteDef` 增加角色字段——那会诱使路由层做鉴权，破坏分层（DOC-13 §6.2）。

---

## 8. 契约覆盖率台账

### 8.1 已覆盖的 16 条

| 域 | 已覆盖路由 |
| --- | --- |
| publish / social / signals | `publish.tasks.create` `publish.tasks.get` `publish.quota` / `social.oauth.start` `social.accounts.list` / `signals.leads.get` `signals.leads.claim` `signals.comments.reply` |
| analytics / knowledge / internal | `analytics.overview` `analytics.traffic` `analytics.works` / `knowledge.bases.create` `knowledge.search` / `internal.publish.status` `internal.token.refreshCallback` `internal.metrics.ingest` |

### 8.2 未覆盖 50 条的分布

| 域 | 路由数 | 已覆盖 | 覆盖率 | 补齐优先级 |
| --- | --- | --- | --- | --- |
| identity | 9 | 0 | 0% | 中（登录与租户配置影响前端首屏） |
| social | 9 | 2 | 22% | 高（账号健康度与重授权是 V1 阻塞） |
| ai | 9 | 0 | 0% | 高（提交/查询手感属 V1） |
| publish | 7 | 3 | 43% | 高（列表与重试直接影响发布闭环） |
| analytics | 7 | 3 | 43% | 中（三张响应 schema 已覆盖主路径） |
| signals | 10 | 3 | 30% | 高（V2 获客主链） |
| knowledge | 7 | 2 | 29% | 中（V2） |
| webhooks | 3 | 0 | 0% | 高（入站验签与去重是安全边界） |
| internal | 5 | 3 | 60% | 低（仅内网消费） |
| **合计** | **66** | **16** | **24.2%** | — |

覆盖率**只统计"有请求或响应 schema"**，不统计"有 path 没有 schema"的占位。改进目标是 DOC-14 §8.7 登记的 G-7：V1 前达到 40/66，每迭代至少净增 6 条。**校验方法**：每迭代结束运行 `pnpm openapi:build`，把 `contract coverage` 行抄进迭代报告，低于计划即登记技术债。

---

## 9. 验收清单

- [ ] `pnpm openapi:build` 输出的 `paths: 57` 与 `contract coverage: 43/66` 与 §1.3 一致
- [ ] `pnpm test:contract` 全绿，routes/codes/openapi 三组共 14 条断言全部存在
- [ ] 每条新增路由都能在 DOC-07 §2 与 `ROUTES` 中双向找到
- [ ] 每个错误码都有 HTTP 状态与 retryable 判定，P0 四码为不可重试
- [ ] 业务代码中不存在字面量状态码（`reply.status(<数字>)`）
- [ ] `.openapi/openapi.json` 无人工修改痕迹（每次由生成器覆盖）
- [ ] 破坏性变更已附 DOC-B 的 ADR 与 DOC-07 的 MAJOR 版本提升
- [ ] §8 台账与实际覆盖率一致，缺口已排进迭代计划

---

## 10. 关联文档

| 文档 | 关系 |
| --- | --- |
| [DOC-07](07-api-routes.md) API 路由规范与接口契约 | 上游：文档真相源；本文 §7 描述双向同步机制 |
| DOC-04 技术栈框架核心 | 上游：契约生成机制与 Zod 选型依据 |
| DOC-13 工程规范 | 上游：§7.3 契约测试要求、§4.2 CI 阶段 |
| DOC-14 端到端闭环走查 | 下游：§3 的契约治理行与 §8.7 的 G-7 缺口 |
| DOC-12 迭代路线图与验收门禁 | 下游：§6.3 代码门要求契约测试通过 |
| DOC-09 平台适配 | 交叉：§6 错误分类需映射为本文 §6.1 的业务码 |
| DOC-TEST01 测试指南 | 下游：§5 契约测试的编写与执行口径 |

---

## 文档追溯信息

| 属性     | 值                                                   |
| -------- | ---------------------------------------------------- |
| 文档版本 | v1.0.0                                               |
| 创建日期 | 2026-12-01                                           |
| 更新日期 | 2026-12-01                                           |
| 文档状态 | stable                                               |
| 维护团队 | YanYuCloudCube Team                                  |
| 关联文档 | DOC-07、DOC-04、DOC-13、DOC-14、DOC-12、DOC-TEST01   |

---

<div align="center">

> 「**_YanYuCloudCube_**」言启象限 | 语枢未来
> 「**_Words Initiate Quadrants, Language Serves as Core for the Future_**」
> 「**_All things converge in cloud pivot; Deep stacks ignite a new era of intelligence_**」

**© 2025-2026 YYC³ Team. All Rights Reserved.**

</div>
