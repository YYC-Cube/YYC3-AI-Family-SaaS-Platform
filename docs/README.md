---
doc_id: DOC-HOME
file: README.md
description: 文档中心导航 · 按角色找路径、按层找文档的唯一定向入口
title: YYC³ AI Family Agent · 文档中心
author: YanYuCloudCube Team <admin@yanyucloud.com>
version: v1.0.0
created: 2026-12-01
updated: 2026-12-01
status: stable
owner: 架构组
upstream: [DOC-00]
downstream: [DOC-01, DOC-02, DOC-03, DOC-04, DOC-05, DOC-06, DOC-07, DOC-08, DOC-09, DOC-10, DOC-11, DOC-12, DOC-13, DOC-14]
tags: [导航, 文档中心, 索引]
category: reference
language: zh-CN
audience: developers,architects,documentation-owners
complexity: beginner
---

<div align="center">

# YYC³ AI Family Agent · 文档中心

> **_YanYuCloudCube_**
> _言启象限 | 语枢未来_
> **_Words Initiate Quadrants, Language Serves as Core for Future_**
> _万象归元于云枢 | 深栈智启新纪元_
> **_All things converge in cloud pivot; Deep stacks ignite a new era of intelligence_**

| 属性         | 值                                                   |
| ------------ | ---------------------------------------------------- |
| **文档版本** | v1.0.0                                               |
| **发布日期** | 2026-12-01                                           |
| **文档性质** | 参考（Reference）：全部项目文档的定向入口            |
| **适用范围** | `docs/` 下全部项目文档                              |

**这里是全部项目文档的唯一入口。按「角色」找路径，或按「层」找文档。**

</div>

---

## 📋 目录

- [一、文档分层架构](#一文档分层架构)
- [二、按角色的阅读路径](#二按角色的阅读路径)
- [三、全量文档清单](#三全量文档清单)
- [四、文档编号规则](#四文档编号规则)
- [五、文档门禁与质量](#五文档门禁与质量)
- [六、如何新增一篇文档](#六如何新增一篇文档)

---

## 一、文档分层架构

```text
L0 总览    00-总览/   定位 · 需求 · 路线图
L1 架构    01-架构/   三视图 · 技术栈 · 数据 · 平台 · AI 编排
L2 开发    02-开发/   快速开始 · 环境 · 结构 · 规范 · 构建测试 · 调试 · 发布 · FAQ
           02-开发/   功能链路 · 工程规范
L2 API     03-API/    路由规范 · 契约与 OpenAPI
L2 测试    04-测试/   测试指南 · 闭环走查
L4 部署    05-部署/   部署指南
L4 运维    06-运维/   DevOps · 弹性 · 可观测
L3 安全    07-安全/   安全政策 · 安全基线
L3 贡献    08-贡献/   贡献指南 · 行为准则 · 许可证
L4 交付    09-变更日志/  CHANGELOG
📎 附录    10-附录/   术语 · ADR · 文档模版 · 源文档 · 审核报告
📐 标规    YYC3-团队通用-标准规范/  团队通用底座（跨项目复用，只读）
```

> 分层与 Diátaxis 的对应关系、编号例外约定，见 [文档模版与落地规范](10-附录/03-文档模版.md)。

---

## 二、按角色的阅读路径

| 角色 | 必读（按顺序） | 产出 |
| --- | --- | --- |
| **新成员** | [快速开始](02-开发/01-快速开始.md) → [项目结构](02-开发/03-项目结构.md) → [功能链路](02-开发/06-functional-chain.md) | 本地跑通六道门禁 |
| **产品 / 业务** | [项目概述](00-总览/01-overview.md) → [需求规格](00-总览/02-prd.md) → [路线图](00-总览/12-roadmap-acceptance.md) | PRD 评审、验收标准 |
| **架构师** | [系统架构](01-架构/03-architecture.md) → [技术栈](01-架构/04-tech-stack.md) → [开源借鉴](01-架构/05-oss-benchmark.md) → [ADR](10-附录/appendix-b-adr.md) | 架构评审、ADR |
| **后端开发** | [功能链路](02-开发/06-functional-chain.md) → [API 路由](03-API/07-api-routes.md) → [数据架构](01-架构/08-data-architecture.md) → [开发规范](02-开发/04-开发规范.md) | 可运行服务 + 单测 |
| **前端开发** | [项目概述](00-总览/01-overview.md) → [API 契约](03-API/01-接口契约与OpenAPI.md) → [功能链路](02-开发/06-functional-chain.md) | 页面 + 联调通过 |
| **AI / 算法** | [技术栈](01-架构/04-tech-stack.md) → [AI 编排](01-架构/10-ai-orchestration.md) → [平台适配](01-架构/09-platform-adapter.md) | Agent 图 + 评测集 |
| **SRE / 运维** | [架构](01-架构/03-architecture.md) → [可观测性](06-运维/11-devops-observability.md) → [部署指南](05-部署/01-部署指南.md) | 部署清单、告警规则 |
| **QA** | [需求规格](00-总览/02-prd.md) → [测试指南](04-测试/01-测试指南.md) → [闭环走查](04-测试/14-traceability-closure.md) | 用例集、门禁报告 |
| **安全 / 合规** | [安全政策](07-安全/01-安全政策.md) → [安全基线对接](07-安全/02-安全基线对接.md) → [数据架构](01-架构/08-data-architecture.md) | 安全评审结论 |
| **文档维护者** | [文档模版](10-附录/03-文档模版.md) → [工程规范](02-开发/13-engineering-standards.md) → 团队标规《文档质量度量》 | 文档体检报告 |

---

## 三、全量文档清单

### 00 总览

| 编号 | 文档 | Diátaxis | 状态 |
| --- | --- | --- | --- |
| DOC-00 | [开发指导方案总索引](00-总览/00-INDEX.md) | 参考 | stable |
| DOC-01 | [项目概述与业务蓝图](00-总览/01-overview.md) | 解释 | stable |
| DOC-02 | [需求规格说明书 PRD](00-总览/02-prd.md) | 参考 | stable |
| DOC-12 | [迭代路线图与验收门禁](00-总览/12-roadmap-acceptance.md) | 操作指南 | stable |

### 01 架构

| 编号 | 文档 | Diátaxis | 状态 |
| --- | --- | --- | --- |
| DOC-03 | [系统架构设计](01-架构/03-architecture.md) | 解释 | stable |
| DOC-04 | [技术栈框架核心](01-架构/04-tech-stack.md) | 参考 | stable |
| DOC-05 | [开源借鉴矩阵](01-架构/05-oss-benchmark.md) | 解释 | stable |
| DOC-08 | [数据架构与存储设计](01-架构/08-data-architecture.md) | 参考 | stable |
| DOC-09 | [多平台适配与配额治理](01-架构/09-platform-adapter.md) | 参考 | stable |
| DOC-10 | [AI Agent 编排与 RAG](01-架构/10-ai-orchestration.md) | 解释 | stable |
| DOC-15 | [拟人化多 Agent 架构与角色设计](01-架构/15-agent-persona-architecture.md) | 解释 + 评估 | stable |

### 02 开发

| 编号 | 文档 | Diátaxis | 状态 |
| --- | --- | --- | --- |
| DOC-DEV01 | [快速开始](02-开发/01-快速开始.md) | 教程 | stable |
| DOC-DEV02 | [环境配置](02-开发/02-环境配置.md) | 操作指南 | stable |
| DOC-DEV03 | [项目结构](02-开发/03-项目结构.md) | 参考 | stable |
| DOC-DEV04 | [开发规范](02-开发/04-开发规范.md) | 参考 | stable |
| DOC-DEV05 | [构建与测试](02-开发/05-构建与测试.md) | 操作指南 | stable |
| DOC-DEV06 | [调试指南](02-开发/06-调试指南.md) | 操作指南 | stable |
| DOC-DEV07 | [发布流程](02-开发/07-发布流程.md) | 操作指南 | stable |
| DOC-DEV08 | [常见问题](02-开发/08-常见问题.md) | 参考 | stable |
| DOC-06 | [功能链路逻辑说明](02-开发/06-functional-chain.md) | 解释 | stable |
| DOC-13 | [工程规范](02-开发/13-engineering-standards.md) | 参考 | stable |

### 03 API · 04 测试 · 05 部署 · 06 运维

| 编号 | 文档 | Diátaxis | 状态 |
| --- | --- | --- | --- |
| DOC-API01 | [接口契约与 OpenAPI](03-API/01-接口契约与OpenAPI.md) | 参考 | stable |
| DOC-07 | [API 路由规范与接口契约](03-API/07-api-routes.md) | 参考 | stable |
| DOC-TEST01 | [测试指南](04-测试/01-测试指南.md) | 操作指南 | stable |
| DOC-14 | [端到端闭环走查](04-测试/14-traceability-closure.md) | 解释 | stable |
| DOC-DEP01 | [部署指南](05-部署/01-部署指南.md) | 操作指南 | stable |
| DOC-11 | [DevOps 与可观测性](06-运维/11-devops-observability.md) | 操作指南 | stable |

### 07 安全 · 08 贡献 · 09 变更日志

| 编号 | 文档 | Diátaxis | 状态 |
| --- | --- | --- | --- |
| DOC-SEC01 | [安全政策](07-安全/01-安全政策.md) | 参考 | stable |
| DOC-SEC02 | [安全基线对接](07-安全/02-安全基线对接.md) | 参考 | stable |
| DOC-CON01 | [贡献指南](08-贡献/01-贡献指南.md) | 操作指南 | stable |
| DOC-CON02 | [行为准则](08-贡献/02-行为准则.md) | 参考 | stable |
| DOC-CON03 | [许可证说明](08-贡献/03-许可证说明.md) | 参考 | stable |
| DOC-CHG01 | [CHANGELOG](09-变更日志/01-CHANGELOG.md) | 参考 | living |

### 10 附录

| 编号 | 文档 | 说明 |
| --- | --- | --- |
| DOC-A | [术语表](10-附录/appendix-a-glossary.md) | 112 条术语，跨文档引用以此为准 |
| DOC-B | [架构决策记录](10-附录/appendix-b-adr.md) | ADR-001~012 + Open Questions |
| DOC-TPL | [文档模版与落地规范](10-附录/03-文档模版.md) | 标头标尾、锚点、编号例外 |
| DOC-DEFER | [缓办事项登记册](10-附录/04-缓办事项.md) | 12 项推迟事项与解锁条件 |
| DOC-SRC | [上游权威源与节点定位](10-附录/05-上游权威源与节点定位.md) | 七节点台账、权威源指针、许可证三轨 |
| DOC-HANDOFF | [会话压缩与交接手册](10-附录/06-会话压缩与交接.md) | 一页纸压缩、未达项、衔接任务、同步协议 |
| DOC-FREEZE | [本机职责完成度审核与冻结](10-附录/07-本机职责完成度审核与冻结.md) | **十维度审核 + 冻结基线 + 移交清单** |
| SRC | [源文档（开发指导书）](10-附录/01-源文档-开发指导书.md) | .docx 转换件，frozen |
| — | [交叉引用审核报告](10-附录/audit/refs-report.md) | 机器生成的引用健康度快照 |

---

## 四、文档编号规则

| 前缀 | 含义 | 示例 |
| --- | --- | --- |
| `DOC-XX` | 核心设计文档（两位数，永不复用） | DOC-07 |
| `DOC-DEVxx` | 开发者指南 | DOC-DEV01 |
| `DOC-APIxx` / `DOC-TESTxx` / `DOC-DEPxx` | 接口 / 测试 / 部署 | DOC-API01 |
| `DOC-SECxx` / `DOC-CONxx` / `DOC-CHGxx` | 安全 / 贡献 / 变更 | DOC-SEC01 |
| `DOC-A` / `DOC-B` / `DOC-TPL` | 附录与模版 | DOC-A |

交叉引用一律写 `DOC-07 §2.3`（文档 ID + 章节号），禁止"见上文"。编号例外与锚点规则见 [文档模版](10-附录/03-文档模版.md)。

---

## 五、文档门禁与质量

```bash
pnpm check:docs     # frontmatter 完整性 / 代码围栏 / 章号 / 验收清单 / 关联文档
pnpm check:refs     # DOC-XX §N 章节引用 / 路由 / 错误码 / 表名归属
pnpm check:links    # 相对链接与 #锚点可达性
```

| 指标 | 阈值 | 当前 |
| --- | --- | --- |
| 元数据完整率 | 100% | 由 `check-docs` 强制 |
| 章节引用可解析率 | 100% | 123/123 |
| 链接有效率 | ≥ 98% | 由 `check-links` 强制 |
| 代码块闭合率 | 100% | 由 `check-docs` 强制 |

---

## 六、如何新增一篇文档

1. 复制 [文档模版](10-附录/03-文档模版.md) 的骨架（frontmatter + 标头 + 目录 + 正文 + 验收清单 + 关联文档 + 追溯信息 + 标尾）。
2. 分配一个未被使用的 `doc_id`，并在 [DOC-00](00-总览/00-INDEX.md) 与本文件的清单中登记。
3. 放入对应层目录，文件名 `{两位序号}-{英文kebab}.md`。
4. 本地跑三条门禁命令，全绿再提 PR。
5. 破坏性变更（改路由语义、改表结构、改状态机跃迁）必须同时在 [DOC-B](10-附录/appendix-b-adr.md) 登记 ADR。

---

## 七、验收清单

- [ ] 本文列出的每一篇文档都真实存在（由 `scripts/check-links.mjs` 强制）
- [ ] 每个 `doc_id` 在全库唯一且未被复用
- [ ] 新增文档已在本文 §三 与 [DOC-00 §2.2](00-总览/00-INDEX.md) 双处登记
- [ ] 三条文档门禁（check-docs / check-refs / check-links）本地全绿

---

## 八、关联文档

| 文档 | 关系 |
| --- | --- |
| [DOC-00 总索引](00-总览/00-INDEX.md) | 上游：文档架构与追溯矩阵的权威定义 |
| [DOC-TPL 文档模版](10-附录/03-文档模版.md) | 并置：新增文档直接套用其骨架 |
| [DOC-13 工程规范](02-开发/13-engineering-standards.md) | 并在：文档质量指标与 CI 卡点 |
| 团队标规《文档质量度量》 | 上游：Diátaxis 与质量阈值来源 |

---

<div align="center">

> 「**_YanYuCloudCube_**」言启象限 | 语枢未来
> 「**_Words Initiate Quadrants, Language Serves as Core for the Future_**」
> 「**_All things converge in cloud pivot; Deep stacks ignite a new era of intelligence_**」

**© 2025-2026 YYC³ Team. All Rights Reserved.**

</div>
