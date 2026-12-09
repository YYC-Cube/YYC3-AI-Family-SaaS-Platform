---
doc_id: DOC-CHG01
file: 09-变更日志/01-CHANGELOG.md
description: 遵循 Keep a Changelog 与 SemVer 的版本变更记录，含 Unreleased 与 v1.0.0 两个段落及记录纪律
title: 变更日志
author: YanYuCloudCube Team <admin@yanyucloud.com>
version: v1.0.0
created: 2026-12-01
updated: 2026-12-01
status: living
owner: 技术委员会
upstream: [DOC-00, DOC-12]
downstream: []
tags: [变更日志, SemVer, Keep a Changelog, 版本管理]
category: reference
language: zh-CN
audience: developers,managers,users
complexity: beginner
---

<div align="center">

# 变更日志

> **_YanYuCloudCube_**
> _言启象限 | 语枢未来_
> **_Words Initiate Quadrants, Language Serves as Core for Future_**
> _万象归元于云枢 | 深栈智启新纪元_
> **_All things converge in cloud pivot; Deep stacks ignite a new era of intelligence_**

| 属性         | 值                                                                 |
| ------------ | ------------------------------------------------------------------ |
| **文档版本** | v1.0.0                                                             |
| **发布日期** | 2026-12-01                                                         |
| **文档性质** | 参考（Reference）：按版本累积的对外变更记录，持续追加               |
| **适用范围** | 本仓库全部代码、文档与 CI 配置的可感知变更                          |

</div>

---

## 📋 目录

- [1. 格式约定](#1-格式约定)
- [2. 版本语义](#2-版本语义)
- [3. 未发布](#3-未发布)
- [4. v1.0.0](#4-v100)
- [5. 变更记录规则](#5-变更记录规则)
- [6. 验收清单](#6-验收清单)
- [7. 关联文档](#7-关联文档)

---

## 1. 格式约定

本文遵循 [Keep a Changelog 1.1.0](https://keepachangelog.com/zh-CN/1.1.0/) 的结构与 [SemVer 2.0](https://semver.org/lang/zh-CN/) 的版本规则，并按本仓库的章号规范（阿拉伯数字，见 [文档模版](../10-附录/03-文档模版.md) §一）加了数字前缀。

| 约定 | 内容 |
| --- | --- |
| 段落顺序 | 新版本在上；`[Unreleased]` 永远在最上 |
| 版本标题 | `## N. v{MAJOR}.{MINOR}.{PATCH} - YYYY-MM-DD` |
| 分类关键字 | 保留英文原词 `Added` / `Changed` / `Fixed` / `Docs` / `Security`，便于工具解析 |
| 条目写法 | 一条一行，动词开头，写"对外可感知的变化"，每条必须附可核验的文件或命令 |
| 日期格式 | ISO 8601（`YYYY-MM-DD`），取实际发布日而非计划日 |
| 语言 | 简体中文；标识符、命令、路径保留原文 |

分类含义（本文裁定的唯一口径）：

| 分类 | 收录什么 | 不收录什么 |
| --- | --- | --- |
| `Added` | 新增能力、新增包、新增脚本、新增门禁 | 单纯的内部重构 |
| `Changed` | 行为变化、接口语义调整、配置项改名 | 纯格式化 |
| `Fixed` | 缺陷修复、断言修正、文档事实性错误 | 未验证的"可能修复" |
| `Docs` | 文档新增与结构性迁移、引用体系调整 | 错别字级别的微调（可合并为一条） |
| `Security` | 防线新增、漏洞修复、权限与密钥相关变更 | 未落地的安全计划 |

---

## 2. 版本语义

版本号与 [DOC-00](../00-总览/00-INDEX.md) §5.1 的定义一致，并与 `package.json` 的 `version` 字段保持同一值。

| 位 | 递增条件 | 本项目的具体判据 | 示例 |
| --- | --- | --- | --- |
| MAJOR | 破坏性变更 | 改路由语义、改表结构、改状态机跃迁、改错误码含义 | 删除 `/api/v1/publish/tasks` 的字段 |
| MINOR | 向后兼容的新增 | 新增能力、新增路由、新增包、新增门禁 | 新增租户隔离校验 V4 |
| PATCH | 向后兼容的修正 | 缺陷修复、措辞与示例修正、文档事实更正 | 修正 `classify_error` 的一处分类 |

**校验方法**：`package.json` 的 `version` 必须等于本文最新版本段落的版本号；不一致即视为发布流程未闭环。

---

## 3. 未发布

记录已合入 `main` 但尚未形成版本 tag 的变更。

### 3.1 Added

- **治理文档 6 篇**：新增 [DOC-SEC01 安全政策](../07-安全/01-安全政策.md)、[DOC-SEC02 安全基线对接](../07-安全/02-安全基线对接.md)、[DOC-CON01 贡献指南](../08-贡献/01-贡献指南.md)、[DOC-CON02 行为准则](../08-贡献/02-行为准则.md)、[DOC-CON03 许可证说明](../08-贡献/03-许可证说明.md)、[DOC-CHG01 变更日志](./01-CHANGELOG.md)
- **链接与锚点校验脚本**：`scripts/check-links.mjs`，校验全部 Markdown 的相对链接、图片路径与 `#锚点`；当前**未接入** `package.json` 与 CI
- **文档目录分层补齐**：新增 `docs/07-安全/`、`docs/08-贡献/`、`docs/09-变更日志/` 三个层目录

### 3.2 Changed

- **文档入口收敛**：根目录 `SECURITY.md`、`CONTRIBUTING.md`、行为准则入口与 `CHANGELOG.md` 统一改为 GitHub 识别入口，正文指向 `docs/` 下的完整版本
- **许可证事项显式化**：由"未提及"改为在 [DOC-CON03](../08-贡献/03-许可证说明.md) §1 明确登记为待决策事项，并声明决策前"保留所有权利"的默认状态

### 3.3 Fixed

- **安全能力口径**：把"已落地"与"未落地"两态固化到 [DOC-SEC01](../07-安全/01-安全政策.md) §5、§6，修正此前文档中易被读成"已具备 RLS / KMS / 审计"的表述

### 3.4 Docs

- **[文档模版](../10-附录/03-文档模版.md) 落地**：新文档一律采用 12 通用字段 + `doc_id`/`owner`/`upstream`/`downstream` 的 frontmatter、居中标头、`📋 目录`、验收清单与追溯表、居中标尾
- **团队基线对接**：安全合规基线、OWASP ASVS、SLSA、ISO 27001 四套框架首次形成逐条落点表（[DOC-SEC02](../07-安全/02-安全基线对接.md) §2～§5）

### 3.5 Security

- **未落地项集中登记**：14 条未落地安全能力编号为 U-01～U-14，供版本放行条件引用（[DOC-SEC02](../07-安全/02-安全基线对接.md) §6）
- **许可证侧供应链约束**：明确无 copyleft 依赖的现状可复现（`pnpm licenses list`），并把 AGPL/GPL 三条边界写入 [DOC-CON03](../08-贡献/03-许可证说明.md) §2

---

## 4. v1.0.0

**发布日期**：2026-12-01

本版本是方案设计与工程骨架的合并成果，不含生产部署。四批工作如下：

| 批次 | 内容 | 规模 |
| --- | --- | --- |
| 一 | 文档体系 | 17 篇（DOC-00～DOC-14 + DOC-A + DOC-B） |
| 二 | monorepo 骨架与六道门禁 | 6 个领域包 + 2 个服务 + 1 个 Worker；6 道代码门禁 |
| 三 | 测试与闭环断言 | 104 条测试 / 10 个测试文件，含端到端闭环断言 |
| 四 | 文档标规化迁移 | 分层目录 `00-总览`～`10-附录`；标头标尾与追溯体系统一 |

### 4.1 Added

- **文档体系 17 篇**：覆盖 L0 战略层（DOC-01/02）→ L1 架构层（DOC-03/04/05）→ L2 设计层（DOC-06/07/08/09/10）→ L3 实现层（DOC-13）→ L4 交付层（DOC-11/12），另有闭环验证层 DOC-14 与横向切面 DOC-A、DOC-B
- **monorepo 骨架**：`packages/` 六个领域包（`contracts`、`tenant-context`、`publish-core`、`platform-adapters`、`signal-engine`、`observability`）；`apps/` 两个服务（`gateway`、`api`）与一个 Worker（`publish-worker`）
- **契约产物**：66 条路由、21 个错误码、OpenAPI 3.1 生成物 `.openapi/openapi.json`（57 条 path，完整契约 43/66，缺口登记为 DOC-14 §8.7 G-7）
- **六道代码门禁**：`typecheck` / `lint`（R1–R3 架构依赖规则）/ `test:unit` / `test:contract` / `openapi:build` / `verify:tenant`（V1–V3 租户隔离）
- **两道文档门禁**：`scripts/check-docs.mjs`（frontmatter、围栏、章号、验收清单、关联文档、悬空引用）与 `scripts/check-docs.mjs --refs`（章节、路由、错误码、表名交叉引用）
- **CI 双作业**：`.github/workflows/ci.yml` 的 `verify`（ubuntu-latest）与 `docs`（windows-latest）两个作业，覆盖上述八道门禁
- **脚本工具链**：`scripts/lint-rules.mjs`、`scripts/verify-tenant.mjs`、`scripts/gen-openapi.ts`、`scripts/docx-to-md.ps1`、`scripts/restructure-docs.mjs`

### 4.2 Changed

- **文档标规化迁移**：文档从平铺目录迁移为 `docs/00-总览`、`01-架构`、`02-开发`、`03-API`、`04-测试`、`06-运维`、`10-附录` 分层结构，文件名保留 `{两位序号}-{英文 kebab}.md` 以稳定跨平台引用
- **章号口径**：统一为 `## 1.` / `### 1.1` 阿拉伯数字（本仓库对团队标规中文数字的显式例外，理由见 [文档模版](../10-附录/03-文档模版.md) §一）
- **交叉引用口径**：章节引用统一为 `DOC-XX §N` 形式，文件链接统一为相对路径

### 4.3 Fixed

- **悬空章节引用**：修复 4 处指向 DOC-07 不存在子章的引用（详见 DOC-14 §8.1 A-1）
- **状态机口径统一**：DB 五值枚举 + `stage` 列 + `fail_code` 规范码写入 DOC-06 §2.3，并同步 DOC-02/07/11/12（DOC-14 §8.2 A-2）
- **表归属补全**：`platform_quota_registry`、`async_jobs`、`video_job_ledger` 的归属登记到 DOC-08 §4.9（DOC-14 §8.3 A-3）
- **错误码补齐**：新增 `PUBLISH_CONTENT_REMOVED`、`PUBLISH_CONTAINER_TIMEOUT`、`PUBLISH_PRIVACY_OPTION_UNAVAILABLE`（DOC-14 §8.4 A-4）

### 4.4 Docs

- **源文档可复现转换**：`.docx` → Markdown 的转换器 `scripts/docx-to-md.ps1`，产物 `docs/10-附录/01-源文档-开发指导书.md` 标记为 `frozen`
- **交叉引用审核**：v1.0.0 时点报告为章节引用 125 条全部可解析、路由/错误码/表名无未匹配项（可复现命令 `pnpm check:refs`，产物 `docs/10-附录/audit/refs-report.md`）
- **闭环走查**：DOC-14 给出三条黄金路径走查、18 行闭环总矩阵与六处框架协同陷阱（S-1～S-6）
- **文档模版**：新增 `docs/10-附录/03-文档模版.md`，作为全库骨架与锚点规则的唯一权威

### 4.5 Security

- **租户上下文 HMAC 签名**：`packages/tenant-context` 提供 `signTenantContext` / `verifyTenantContext`（HMAC-SHA256 + 常量时间比较）、`assertTenantId`（UUID 强校验）、`buildSetLocalSql`（RLS 会话变量唯一入口）
- **内部路由公网拦截**：`apps/gateway` 对 `/api/v1/internal/*` 一律返回 404（`mustReturn404`），不返回 403
- **租户隔离静态校验进入 CI**：`verify:tenant` 的 V1（原生 SQL 必须设会话变量）、V2（租户表查询必须带租户过滤）、V3（仓储方法签名必须显式携带租户）三道规则阻断合并
- **公开信任边界**：公网 `X-Tenant-ID` 只作路由辅助，不作授权依据；与权威租户不一致即拒绝（`compileTenantContext`）

---

## 5. 变更记录规则

| 规则 | 要求 |
| --- | --- |
| 谁写 | 改动作者在同一个 PR 中追加条目；Reviewer 负责检查分类是否选对 |
| 何时写 | 合入 `main` 时写入 `[Unreleased]`；发版时整段移动到新版本段并补日期 |
| 粒度 | 一条 = 一个对外可感知的变化；同类批量改动可合并为一条并注明数量 |
| 必须可核验 | 每条必须附文件路径、命令或文档章节引用；无法核验的条目禁止写入 |
| 禁止事项 | 禁止写"若干优化""体验提升"这类无信息量条目；禁止把计划写成已完成；禁止记录内部会议与人事变动 |
| 与提交的关系 | 条目内容与 Conventional Commits 的 `type` 对应（[DOC-CON01](../08-贡献/01-贡献指南.md) §4.1），但不复制提交列表 |
| 破坏性变更 | 必须在条目末尾追加 `**BREAKING**` 并给出迁移说明与 ADR 编号 |
| 历史不可改写 | 已发布版本段的条目禁止修改措辞以掩盖问题；更正时新增条目并注明"修正 vX.Y.Z 的表述" |

---

## 6. 验收清单

- [ ] `[Unreleased]` 段存在，且位于本文最上方的版本段
- [ ] `v1.0.0` 段存在且有实际发布日期 2026-12-01
- [ ] 五个分类（`Added` / `Changed` / `Fixed` / `Docs` / `Security`）在每个版本段中有条目或明确省略
- [ ] v1.0.0 的四批工作（文档体系 / 骨架与门禁 / 测试与闭环断言 / 标规化迁移）均有对应条目
- [ ] 每条条目都能追到文件、命令或文档章节，无"若干优化"类空条目
- [ ] §2 的版本位判据与 [DOC-00](../00-总览/00-INDEX.md) §5.1 一致
- [ ] 本文最新版本号与 `package.json` 的 `version` 相同（当前 `1.0.0`）
- [ ] 全文无"应该 / 建议 / 尽量 / 可以考虑"等无法验收的措辞

---

## 7. 关联文档

| 文档 | 关系 | 说明 |
| --- | --- | --- |
| [DOC-00 总索引](../00-总览/00-INDEX.md) | 上游 | §5.1 的语义化版本与状态定义是本文 §2 的依据 |
| [DOC-12 路线图与验收门禁](../00-总览/12-roadmap-acceptance.md) | 上游 | 版本范围与放行条件决定何时从 `[Unreleased]` 切版本 |
| [DOC-CON01 贡献指南](../08-贡献/01-贡献指南.md) | 上游 | §4 的提交类型决定本文条目的分类来源 |
| [DOC-14 闭环走查](../04-测试/14-traceability-closure.md) | 参照 | §8.1～§8.7 的修复与缺口记录是 v1.0.0 条目的证据来源 |
| [DOC-SEC01 安全政策](../07-安全/01-安全政策.md) | 参照 | `Security` 分类的"已落地/未落地"判定以此文为准 |
| [DOC-CON03 许可证说明](../08-贡献/03-许可证说明.md) | 参照 | 许可证待决策事项的现状与关闭路径 |
| 根目录 `CHANGELOG.md` | 下游 | GitHub 识别入口，指向本文 |

---

## 文档追溯信息

| 属性     | 值                                                   |
| -------- | ---------------------------------------------------- |
| 文档版本 | v1.0.0                                               |
| 创建日期 | 2026-12-01                                           |
| 更新日期 | 2026-12-01                                           |
| 文档状态 | living                                               |
| 维护团队 | YanYuCloudCube Team                                  |
| 关联文档 | DOC-00、DOC-12、DOC-CON01、DOC-14、DOC-SEC01          |

---

<div align="center">

> 「**_YanYuCloudCube_**」言启象限 | 语枢未来
> 「**_Words Initiate Quadrants, Language Serves as Core for the Future_**」
> 「**_All things converge in cloud pivot; Deep stacks ignite a new era of intelligence_**」

**© 2025-2026 YYC³ Team. All Rights Reserved.**

</div>
