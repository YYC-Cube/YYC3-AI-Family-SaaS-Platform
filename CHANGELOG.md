<div align="center">

# 变更日志 · YYC³ AI Family Agent

> **_YanYuCloudCube_** · _言启象限 | 语枢未来_
> _Words Initiate Quadrants, Language Serves as Core for Future_

</div>

---

本文件是 GitHub 识别入口，**完整记录见 [docs/09-变更日志/01-CHANGELOG.md](docs/09-变更日志/01-CHANGELOG.md)**。

格式遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循 [SemVer 2.0](https://semver.org/lang/zh-CN/)。

## [Frozen] - 2026-12-01

本机（yyc3-66 测试设备）职责范围内的开发闭环完成并冻结，详见 [DOC-FREEZE](docs/10-附录/07-本机职责完成度审核与冻结.md)。

- 十维度评估：**8 项完成 / 2 项部分**（部分项均依赖外部条件，非开发遗漏）
- 冻结基线：104 测试 · 契约 43/66 · 章节引用 247/247 · 链接有效率 100% · 镜像 437 文件
- 审核期修正 4 处：doc_id 逐条登记、安全文档状态准确性、部署边界状态、全库陈旧数字
- 移交清单 8 项（封装 app / 部署实测 / 平台凭据 / KMS / 告警 / K8s / 队列 / Webhook 验签）

## [Unreleased]

### Added
- 文档标规化迁移：11 层目录结构（总览/架构/开发/API/测试/部署/运维/安全/贡献/变更日志/附录）
- 文档中心导航（`docs/README.md`）与文档模版规范（DOC-TPL）
- 开发者指南 8 篇（DOC-DEV01–08）、API/测试/部署 3 篇、安全/贡献/变更日志 6 篇
- 链接与锚点校验脚本 `scripts/check-links.mjs`，接入 `pnpm verify:docs` 与 CI

### Added（T0 真实后端 · 2026-12-01）
- `prisma/schema.prisma` + `db/migrations/0001_init.sql`（`ENABLE/FORCE ROW LEVEL SECURITY`、`chk_poll_timeout_has_ref`、非超级用户 `yyc3_app`）
- `withTenantTx`：`SET LOCAL app.tenant_id` 与业务查询锁在同一事务
- `PrismaPublishRepository`：仓储接口改为 `withTx(tenantId, fn)`，显式租户 + RLS 双防线
- `RedisAccountLock`：`SET NX PX` + Lua 比对删除
- `scripts/db-migrate.mjs` · `scripts/db-seed.mjs` · `docker-compose.dev.yml`
- 集成测试：RLS 7 条 + Redis 4 条 + 网关端到端 6 条；全量 `88 passed`

### Added（T1 收口 · 2026-12-01）
- 闭环断言 **3/6 → 6/6**：`test/contract/closure-extra.test.ts` 覆盖「429 不重试」「outbox→采集器 raw 行」「trace_id 反查」，同账号并发升级到 20
- 指标最小面：`packages/observability/src/metrics.ts` + `/metrics`（Prometheus 文本格式）
- 决策轨迹：`packages/observability/src/trace.ts`（按 `trace_id` / `task_id` 反查）
- 指标采集器：`apps/workers/metrics-collector/src/collector.ts`
- 协议闸门：`packages/publish-core/src/protocol-policy.ts`（V1 调用 A2A 抛 `A2A_POLICY_VIOLATION`，ADR-014 T1）
- 文档门禁**迁到 Node**：`scripts/check-docs.mjs`（`--struct` / `--refs`），删除两个 `.ps1`；CI 收敛为单 runner + 集成作业（PG/Redis service）
- 容器化：`docker/Dockerfile`（三入口共用）+ `docker-compose.yml`（pg/redis/migrate/api/gateway）；api 镜像实测 healthz 200 / metrics 200
- **契约覆盖 16/66 → 43/66**（T1-1）：`packages/contracts/src/contracts-batch2.ts` 补齐 27 条路由的请求/响应 schema；`openapi.test.ts` 断言 `covered ≥ 40` 防回退

### Fixed
- 网关缺失/非法凭证由 500 改为 401、租户声明不一致改为 403（缺陷 B-5），新增 9 条回归测试
- **网关不透传上游响应头**（吞掉 `x-idempotent-replay` 与限流余量），已改为透传非逐跳头
- API 层伪造内部租户上下文由 500 改为 401

### Docs
- 全部 36 篇文档套用团队标规信封（标头/目录/追溯信息/标尾）
- 交叉引用审核：章节引用 233/233 可解析，错误码与表名未匹配 0
- **新增 DOC-15**：业务线 8 角色拟人化多 Agent 体系的分析与纳入评估（195 文件 / 1988.6 KB 资产）
- **新增 DOC-DEFER**：缓办事项登记册（12 项推迟事项 + 解锁条件）
- **新增 ADR-013**（技术栈主推 TypeScript，消除 DOC-04 的悬空引用）、**ADR-014**（多 Agent 三层分级纳入）
- **新增 OQ-14 / OQ-15**：多 Agent 并行解冻条件、人格配置是否对租户可配
- **新增 DOC-SRC**：上游权威源与节点定位（七节点台账、`ssh yyc3-22` 权威路径、两条命名线）
- **采用上游 YFPL-1.0 三轨许可**：同步 `LICENSE`/`NOTICE`/`TRADEMARK.md`/`LICENSES/MIT.txt`/`LICENSE-FAQ.md`，关闭 OQ-13 与缓办 D-01
- **新增 ADR-015**：YFPL-1.0 三轨继承；DOC-15 补充 C-7 人格资产许可边界
- **新增 DOC-HANDOFF**：会话压缩与交接手册（15 项未达项 + T0/T1/T2 衔接任务 + 同步协议）
- **新增同步能力**：`scripts/sync-to-primary.ps1` 单向同步到 `yyc3-22` 主控节点，并在 README/DOC-SRC 标注源项目路径

## [v1.0.0] - 2026-12-01

### Added

- **文档体系**：17 篇核心设计文档（DOC-00 ~ DOC-14 + 附录 A/B），覆盖 L0 战略 → L4 交付
- **代码骨架**：6 个领域包（contracts / tenant-context / publish-core / platform-adapters / signal-engine / observability）+ 2 个服务（gateway / api）+ 1 个 Worker
- **契约产物**：66 条路由、21 个错误码、OpenAPI 3.1 文档（57 条 path，契约覆盖 43/66）
- **测试**：104 条测试，含 DOC-14 §4.2 的 6 条端到端闭环断言
- **工程门禁**：typecheck / lint(R1–R3) / unit / contract / openapi / verify-tenant(V1–V3) 六道
- **CI**：GitHub Actions 双作业（ubuntu verify + windows docs）

### Docs

- 源文档 `.docx` → Markdown 可复现转换（`scripts/docx-to-md.ps1`）
- 交叉引用审核：章节引用 123/123 可解析
- 新增开发者指南 8 篇、API/测试/部署 3 篇、安全/贡献/变更日志 6 篇

### Security

- 租户上下文 HMAC 验签与 `/internal/*` 网关 404 落地
- 租户隔离静态校验 V1–V3 进入 CI

---

<div align="center">

> 「**_YanYuCloudCube_**」言启象限 | 语枢未来
> 「**_Words Initiate Quadrants, Language Serves as Core for the Future_**」
> 「**_All things converge in cloud pivot; Deep stacks ignite a new era of intelligence_**」

**© 2025-2026 YYC³ Team. All Rights Reserved.** · <a href="mailto:admin@yanyucloud.com">admin@yanyucloud.com</a>

</div>
