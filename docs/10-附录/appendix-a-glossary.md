---
doc_id: DOC-A
file: 10-附录/appendix-a-glossary.md
description: YYC³ 术语表 — 全方案术语、量纲与易混淆写法的唯一定义来源
title: 术语表
author: YanYuCloudCube Team <admin@yanyucloud.com>
version: v1.0.0
created: 2026-11-23
updated: 2026-12-01
status: living
owner: 架构组
upstream: [DOC-00]
downstream: []
tags: [术语, 词汇表, 附录, 一致性]
category: reference
language: zh-CN
audience: developers,qa,architects,sre
complexity: beginner
---

<div align="center">

# 术语表

> **_YanYuCloudCube_**
> _言启象限 | 语枢未来_
> **_Words Initiate Quadrants, Language Serves as Core for Future_**
> _万象归元于云枢 | 深栈智启新纪元_
> **_All things converge in cloud pivot; Deep stacks ignite a new era of intelligence_**

| 属性         | 值                                                            |
| ------------ | ------------------------------------------------------------- |
| **文档版本** | v1.0.0                                                        |
| **发布日期** | 2026-12-01                                                    |
| **文档性质** | 参考（Reference）：全方案术语定义的唯一来源，只允许追加与勘误 |
| **适用范围** | 全部 YYC³ 文档、接口命名、表字段名与评审意见                  |

</div>

---

> **本文职责**：为全方案提供唯一的术语定义来源。所有文档、接口命名、表字段名与评审意见，必须使用本文的术语；同一概念禁止出现两个名字，同一名字禁止指两个概念。本文为 `living` 状态，只允许追加与勘误，不允许静默改写已定术语。

---

## 📋 目录

- [1. 使用规则](#1-使用规则)
- [2. 业务概念（Business Concepts）](#2-业务概念business-concepts)
- [3. 平台与合规（Platform & Compliance）](#3-平台与合规platform--compliance)
- [4. 数据与存储（Data & Storage）](#4-数据与存储data--storage)
- [5. AI 与 Agent](#5-ai-与-agent)
- [6. 工程与运维（Engineering & Operations）](#6-工程与运维engineering--operations)
- [7. 易混淆术语辨析](#7-易混淆术语辨析)
- [8. 量纲与取值约定](#8-量纲与取值约定)
- [9. 术语责任表](#9-术语责任表)
- [10. 验收清单](#10-验收清单)
- [11. 关联文档](#11-关联文档)
- [文档追溯信息](#文档追溯信息)

---

## 1. 使用规则

### 1.1 收录范围

只收录满足以下任一条件的术语：① 在源文档中被赋予特定工程含义的；② 在本方案中被用作决策依据的；③ 属于易混淆、误用会导致缺陷的。通用编程词汇（如"函数""接口"）不收录。

### 1.2 登记与变更流程

1. 新增术语必须先在该术语的**定义责任文档**中定稿，再追加到本文（§7 给出责任表）。
2. 追加时必须同时给出：中文名、英文名（或代码标识）、一句话定义、本项目具体含义与出处文档。
3. 术语冲突时以定义责任文档为准；本文与责任文档不一致时，必须在同一 PR 中修正本文。
4. 术语废弃不删除条目，改标「已废弃 + 替代术语」，否则历史文档引用会断链。
5. **校验方法**：CI 执行术语一致性扫描——`docs/` 中出现本文未收录但形如专有名词的加粗词时给出警告；核心术语（§7 标注为关键）出现在正文而无文档出处时阻断构建。

### 1.3 命名与书写

| 规则 | 要求 | 示例 |
| --- | --- | --- |
| 正文首现 | 中文名（英文名），之后只写中文名 | 行级安全（Row Level Security） |
| 代码标识 | 一律使用反引号包裹的原文，不改写大小写 | `tenant_id`、`publish_id` |
| 表字段 | 与 DOC-08 的 DDL 完全一致 | `token_expires_at` |
| 平台原语 | 保留平台原文，不意译 | `SELF_ONLY`、`creator_info/query` |
| 状态值 | 保留数据库枚举原文 | `processing`、`reauthorization_required` |

### 1.4 核心术语关系总览

下图给出本方案最高频的 12 个术语之间的依托关系：上层术语的工程实现由下层术语支撑，任一环缺失则上层承诺失效。

```mermaid
flowchart TD
    A[双闭环] --> B[内容闭环]
    A --> C[获客闭环]
    B --> D[账号矩阵]
    D --> E[防关联三层隔离]
    D --> F[发布状态机]
    F --> G[publish_id 不重提]
    C --> H[三阶段漏斗]
    H --> I[置信度门控]
    I --> J[ICP 门控与指数衰减]
    D --> K[租户 tenant_id]
    K --> L[RLS 行级安全]
    C --> M[租户隔离检索]
    F --> N[单飞刷新]
    F --> O[幂等键]
    O --> P[Outbox]
```

---

## 2. 业务概念（Business Concepts）

| 术语（中英） | 定义 | 在本项目中的具体含义 / 出处 |
| --- | --- | --- |
| 双闭环 Dual Closed Loop | 两条业务链路各自完成「输入 → 处理 → 产出 → 回流」的循环，并共享同一底座 | 内容闭环与获客闭环共享账号矩阵与数据底座；DOC-01 |
| 内容闭环 Content Closed Loop | 以内容生产与分发为轴的闭环 | 爆款解析 → AI 二创 → 矩阵发布 → 数据回流；DOC-01 / DOC-06 |
| 获客闭环 Lead-Gen Closed Loop | 以意图识别与线索转化为轴的闭环 | 评论信号 → 线索 → 触达 → 转化；DOC-06 / DOC-10 |
| 账号矩阵 Account Matrix | 同一租户下按平台与分组组织的大量社媒账号集合 | `social_accounts.group_name` 区分核心账号 / 增长实验组 / 内容矩阵组；DOC-08 |
| 矩阵化发布 Matrix Publishing | 一次素材向多账号、多平台批量分发 | 受各平台配额与账号级串行双重约束；DOC-06 / DOC-09 |
| 爆款解析 Viral Content Parsing | 对高传播作品做结构化拆解以提取可复用模式 | 拆镜头、节奏、文案结构；V3 能力；DOC-12 |
| 爆款复刻 Viral Remake | 以原片为底片重画主角或替换人物后重新合成 | 五阶段流水线的业务名称；DOC-06 |
| 内容二创 Content Re-creation | AI 对既有素材做改写式再生产 | V1 仅文本改写，视频重制在 V3；DOC-12 |
| 出海营销 Cross-border Marketing | 面向海外市场、跨语言跨时区跨平台的营销形态 | 多语言评论、多时区日界、多平台配额均由此派生；DOC-01 |
| 品牌类账号 Brand Account | 需长期登录态、绑定静态 ISP 住宅代理的账号 | 与跑量测试账号做环境族隔离；DOC-09 |
| 跑量测试账号 Volume-test Account | 用于验证选品与素材的小规模账号 | 使用独立代理池；通过后迁移素材结构而非升级账号本身；DOC-09 |
| 内容指纹 Content Fingerprint | 素材哈希与文本语义相似度的组合标识 | 用于矩阵内判重，防止自我关联；DOC-06 / DOC-09 |
| 发布节奏控制 Publishing Cadence Control | 同一账号两篇内容之间的间隔约束 | 「间隔」指账号内而非账号间；DOC-09 |
| 线索池 Lead Pool | 经漏斗与门控筛选后可跟进的线索集合 | `leads` 表；进入即带分数、状态与冷却窗口；DOC-08 / DOC-10 |
| 线索冷却 Lead Cooldown | 线索被触达后的一段时间内不再被重复命中的约束 | `leads.cooldown_until`，入队前先行过滤；DOC-08 / DOC-10 |
| 商业化闭环 Commercial Closure | 从内容曝光到订单转化的完整可度量路径 | 由先行指标（采纳率、拒绝率）度量；DOC-12 |

---

## 3. 平台与合规（Platform & Compliance）

| 术语（中英） | 定义 | 在本项目中的具体含义 / 出处 |
| --- | --- | --- |
| 租户 Tenant / `tenant_id` | 多租户系统中最小的数据与配额隔离单元 | 所有业务表 `tenant_id NOT NULL` + RLS；网关编译可信上下文；DOC-07 / DOC-08 |
| 多租户 Multi-tenancy | 单套实例同时服务多个租户的架构形态 | 采用共享 Schema + 行级安全；DOC-03 |
| 可信租户上下文 Verified Tenant Context | 由网关生成、上游只可信任不可绕过的租户标识 | 内部头 `X-Internal-Tenant`；公网 `X-Tenant-ID` 不被信任；DOC-07 |
| 租户 slug Tenant Slug | 用于子域名路由的租户短标识 | 网关验证后映射为 `tenant_id`，业务服务不感知 slug；DOC-07 |
| 应用审核 App Review | 平台对第三方应用的资质审核，未通过时功能受限 | TikTok 未审核应用仅服务 5 个创作者/24h；DOC-09 |
| `SELF_ONLY` 自见模式 | 发布内容仅自己可见的受限隐私级别 | 未审核应用的强制状态，不可面向真实付费用户；DOC-09 |
| `creator_info/query` 创作者信息查询 | 发布初始化前必须调用的创作者能力查询接口 | 返回隐私级别与时长上限，禁止硬编码；DOC-09 |
| `privacy_level_options` 隐私级别选项 | 平台按账号当前状态返回的可选隐私级别列表 | 每次发布重新校验，不在列表内即中止并报错；DOC-09 |
| `publish_id` 发布引用 | 平台写接口返回的异步处理标识 | 不等于发布成功；只用于状态轮询，超时后禁止重新 init；DOC-06 / DOC-09 |
| `platform_post_id` 平台帖子 ID | 内容通过审核后才生成的最终帖子标识 | 用于对账与指标回采，缺失说明尚未发布成功；DOC-08 |
| 平台配额 Platform Quota | 平台对调用量与发布量的上限约束 | 三平台语义不同（项目级 / 账号级 / 小时级）；数值只登记于 DOC-09 配额注册表 |
| 合规门控 Compliance Gating | 在关键动作前强制校验平台合规条件的机制 | 未审核应用不得进入真实用户发布路径；DOC-09 |
| 防关联 Anti-correlation | 使多个账号在平台视角下不呈现同源特征的工程措施 | 三层隔离 + 行为层差异化；DOC-09 |
| 三层隔离 Three-Layer Isolation | 网络层、浏览器上下文层、存储层各自独立的隔离模型 | 缺任一层即形成关联信号；DOC-09 |
| 静态 ISP 住宅代理 Static ISP Residential Proxy | 租约固定、IP 长期不变的住宅类型代理 | 矩阵账号值守的唯一选择；DOC-09 |
| 动态住宅代理 Rotating Residential Proxy | 会话之间出口 IP 漂移的代理 | 仅用于热榜等公开数据采集，且与运营账号 IP 池物理隔离；DOC-09 |
| 指纹伪装 Fingerprint Spoofing | 使 UA、时区、语言、GPU、TLS/TCP 特征自洽且唯一的技术手段 | 生产级方案须内核级补丁，JS 注入存在时序窗口；DOC-09 |
| TCP/IP 栈一致性 TCP/IP Stack Consistency | 代理出口的操作系统特征与浏览器声称的 OS 一致 | 最易被忽略的一层关联信号；DOC-09 |
| 环境模板 Environment Template | 一组联动约束（代理地区、时区、语言、UA）的批量实例化定义 | V1 预留字段 `proxy_region`、`timezone`、`fingerprint_hash`；DOC-08 / DOC-09 |
| 行为层差异化 Behavioral Differentiation | 在发布时序与内容结构上制造组间差异 | 时间抖动 + 文案变量注入；DOC-09 |
| IP 生命周期管理 IP Lifecycle Management | 代理的获取、预检、部署、监控轮换、冷却退役闭环 | 轮换需触发人工复核而非静默切换；DOC-09 |
| 令牌轮换 Token Rotation | 平台每次刷新即签发新 refresh token 并作废旧值 | 单次使用；并发刷新导致不可逆失效；DOC-06 / DOC-09 |
| 令牌 brick Token Brick | refresh token 被并发刷新后永久失效的状态 | 账号不可恢复，只能重新授权；DOC-06 |
| `reauthorization_required` 需重新授权 | 账号状态值，表示令牌不可再自动刷新 | 停止重试并通知用户；DOC-08 / DOC-09 |

---

## 4. 数据与存储（Data & Storage）

| 术语（中英） | 定义 | 在本项目中的具体含义 / 出处 |
| --- | --- | --- |
| 双库分工 Dual-Database Division | PG 存业务状态真相、ClickHouse 存分析指标，职责不重叠 | PG 不做时序聚合，CH 不做事务写入；DOC-08 |
| 行级安全 RLS Row Level Security | 数据库按行过滤的策略机制 | 共享 Schema 的结构性防线；须 `FORCE` 且应用使用非超级用户；DOC-08 |
| 租户隔离策略 Tenant Isolation Policy | 以 `tenant_id = current_setting('app.tenant_id')` 为条件的 RLS 策略模板 | 连接池 transaction 模式下 `SET LOCAL` 随事务失效；DOC-08 |
| 物化视图 Materialized View | 在数据插入时触发、把结果写入目标表的视图 | ClickHouse 看板加速层；区别于按调度运行的 ETL；DOC-08 |
| 预聚合 Pre-aggregation | 按时间粒度与维度前缀预先计算并持久化的结果表 | `work_metrics_daily`；看板查询不扫明细表；DOC-08 |
| 事务性发件箱 Outbox | 业务表与事件表同事务写入、由独立 Relay 投递的模式 | 替代分布式事务；`outbox_events` + `published_at`；DOC-08 |
| 幂等 Idempotency | 同一逻辑请求重复执行与执行一次的结果相同 | 重复 `platform_comment_id` 插入被静默忽略；DOC-08 |
| 幂等键 Idempotency Key | 用于识别「同一逻辑操作」的稳定标识 | 覆盖提交—轮询—结果全链路；格式 `{aggregate}:{id}:{stage}`；DOC-06 / DOC-13 |
| 原始表 Raw Table | 不可变、仅追加的明细表 | `comments_raw` 保留 `raw_payload` 以支持回放；DOC-08 |
| 派生表 Derived Table | 可从原始数据重建、不作为唯一真相的表 | `comment_signals`；删除后必须可完整重建；DOC-08 |
| `ReplacingMergeTree` | ClickHouse 引擎，后台合并时保留最后写入的行 | 处理同一作品同日重复采集；DOC-08 |
| `SummingMergeTree` | ClickHouse 引擎，按 `ORDER BY` 前缀自动求和非主键数值列 | 去重用户数须用 `uniqCombinedState`；DOC-08 |
| 冷热数据分层 Hot/Cold Tiering | 按访问频度与数据年龄分配存储、分区与保留策略 | 分区 + TTL；`comments_raw` 保留 24 个月；DOC-08 |
| 乐观锁版本列 `token_version` | 记录令牌代次的整数列 | 更新影响行数为 0 说明并发刷新，必须放弃写入并重读；DOC-08 |
| 附加认证数据 AAD | 加密时绑定但不参与加密的关联数据 | AAD 为 `account_id` 与 `fingerprint_hash`，防密文搬运；DOC-08 |
| 密钥版本 Key Version | 密文前缀标识的密钥代次 | 格式 `v{n}:{nonce}:{ciphertext}`，解密按版本路由；DOC-08 |
| 部分索引 Partial Index | 只对满足条件的行建立的索引 | `idx_publish_tasks_account_active` 等；DOC-08 |
| 迁移 Migration | 成对出现的 up / down 结构变更脚本 | 破坏性变更三步走：加列 → 双写回填 → 删旧列；DOC-08 |
| 数据血缘 Data Lineage | 数据从来源到产物的可追溯关系 | 归入关联维；V1 只做关键链路（原始表 → 派生表 → 看板）；DOC-13 |
| 归档校验和 Archive Checksum | 归档前导出的行数与关键列哈希 | 归档后与源库比对，防静默丢数；DOC-08 |

---

## 5. AI 与 Agent

| 术语（中英） | 定义 | 在本项目中的具体含义 / 出处 |
| --- | --- | --- |
| 五阶段流水线 Five-Stage Pipeline | 视频复刻拆分为原片、角色图、换人、质检、成片的阶段化执行链 | 每阶段标注是否花钱、是否可跳过；DOC-06 |
| 硬审核门 Hard Review Gate | 服务端强制的阶段准入校验，而非界面提示 | 角色图未通过则换人接口返回 403；DOC-06 |
| 三阶段漏斗 Three-Stage Funnel | 关键词门控 → 多因素语义评分 → 讽刺/否定闸门的意图判定链 | 阶段一高召回、阶段二中等精度、阶段三守精度；DOC-10 |
| 关键词门控 Keyword Gating | 用意图词库做第一层高召回过滤 | 必须处理否定词与条件连词组合；DOC-10 |
| 多因素语义评分 Multi-factor Scoring | 按维度输出分值与证据引文，而非单一黑盒总分 | 购买信号、匹配度、紧迫性、决策角色、负面风险；DOC-10 |
| 讽刺闸门 Sarcasm Gate | 识别「正面情感词 + 负面事件描述」共现的精度守门机制 | 规则加情感对比，或小模型二分类；DOC-10 |
| 否定/条件标记 Negation Flag | 标注评论含否定或条件结构的布尔标记 | `comment_signals.negation_flag`；DOC-08 / DOC-10 |
| 置信度门控 Confidence Gate | 按置信度阈值决定自动处理或转人工的路由机制 | ≥0.85 自动草稿；0.60–0.85 仅线索；<0.60 不落池；DOC-10 |
| 指数衰减 Exponential Decay | 以 `exp(-λΔt)` 乘性因子体现意图的时效性 | `final_score = base × ICP × exp(-λΔt)`；DOC-10 |
| 半衰期 Half-life | 信号价值衰减到一半所需的时长 | 价格/MOQ 询问 48 小时，竞品切换 7–14 天，一般兴趣 14–30 天；DOC-10 |
| ICP 门控 ICP Hard Gate | 不符合目标客户画像时总分归零的 0/1 乘数 | 门控为 0 时不得进入优先跟进队列；DOC-10 |
| ICP 理想客户画像 Ideal Customer Profile | 目标客户的可判定特征集合 | V1 默认 B2B 批发与私标定制；DOC-02 / DOC-10 |
| Planner-Executor | 轻量规划器先分流、仅对需深度处理的输入执行完整链路的模式 | 避免每条评论都走完整 RAG 链；DOC-10 |
| Planner 规划器 | 负责路由判断与步骤编排的轻量组件 | `triage` 是其最小实现；DOC-10 |
| Executor 执行器 | 按 Planner 决策执行具体处理（检索、生成、写回）的组件 | `rag_reply`、`assignment`、`lead_creation` 节点；DOC-10 |
| triage 分流 | 轻量分类以决定后续路径的节点 | 并行执行情感分类与意图抽取，结果写 `metadata`；DOC-10 |
| RAG 检索增强生成 | 生成前先检索外部知识并注入上下文的范式 | `knowledge_chunks` + pgvector 向量索引；DOC-10 |
| 租户隔离检索 Tenant-Scoped Retrieval | 检索必须按租户过滤且早于向量排序的强制约束 | 缺失即灾难性漏洞；`WHERE tenant_id` 先于 `ORDER BY embedding`；DOC-10 |
| 信号合成 Signal Synthesis | 把碎片信号归一化为带衰减与置信度的统一信号层 | 与「信号覆盖」相对；DOC-10 |
| 六字段信号模式 Six-Field Signal | 可行动线索的最小结构化字段集合 | 信号类型、来源、时间戳、置信度、衰减率、建议动作；DOC-10 |
| 法官群 Judge Ensemble | 多角色独立评审、分歧时转人工的机制 | Skeptic / Analyst / Optimist 三角色；DOC-10 |
| 模型版本重放 Model Version Replay | 用同一原始数据以不同模型版本重跑并对比结果 | `triage_model_ver` 列支撑；DOC-08 / DOC-10 |
| `unknown` 任务态 | 已提交但未取回结果的中间态 | 绝不自动重提，须查询同一幂等键的历史状态；DOC-06 |
| 提示词硬约束 Prompt Hard Constraint | 在提示词层面强制限定输出长度与语气的做法 | 评论回复不超过 50 字且不推销；DOC-10 |
| 幻觉抑制 Hallucination Guard | 通过检索与证据引用减少模型编造的手段 | 质检结论必须引用具体帧号，无证据结论丢弃；DOC-06 |

---

## 6. 工程与运维（Engineering & Operations）

| 术语（中英） | 定义 | 在本项目中的具体含义 / 出处 |
| --- | --- | --- |
| 单飞刷新 Single-Flight Refresh | 同一账号的令牌刷新在全局只允许一个执行者 | 锁 `token_refresh:{account_id}`，覆盖读—刷新—持久化整段；DOC-06 / DOC-09 |
| 分布式锁 Distributed Lock | 跨进程互斥的原语 | 发布用 `publish_lock:{account_id}`，令牌用 `token_refresh:{account_id}`；DOC-07 |
| 发布状态机 Publish State Machine | 发布任务的显式状态集合与合法跃迁关系 | `pending` → `processing` → `published` / `failed`，另有 `cancelled`；DB 触发器兜底；DOC-06 |
| 账号级串行 Account-level Serialization | 同账号任务串行、跨账号并行的调度约束 | 锁加部分索引共同保证；DOC-07 |
| 配额注册表 Quota Registry | 平台限额数值的唯一登记处，运行期读取而非硬编码 | DOC-09；DOC-13 §6.7 第 7 条禁止硬编码 |
| 适配器模式 Adapter Pattern | 以统一接口封装平台差异的设计模式 | `PlatformAdapter`：`validate` / `initiate` / `poll_status` / `classify_error`；DOC-09 |
| `classify_error` 错误分类 | 把平台错误归为可重试、不可重试、被限流的方法 | TikTok init 端点 429 不可自动重试；DOC-09 |
| 令牌桶 Token Bucket | 按固定速率补充配额令牌的限流算法 | 发布初始化桶容量 6、每 10 秒补 1；DOC-09 |
| 抖动 Jitter | 在时间轴上引入随机偏移以打散并发 | 令牌过期时间 ±10%；同批任务时间轴错开；DOC-09 |
| KEDA | 依据外部指标（如队列长度）驱动伸缩的 K8s 组件 | GPU Worker 以 `render_queue` 长度为伸缩信号；DOC-11 |
| 冷启动 Cold Start | 从零拉起实例到可服务所需的时间与代价 | GPU 节点 1–3 分钟；模型权重须预置 PVC；DOC-11 |
| 前沿 Worker Frontier Worker | 常驻的低配 Worker，承担队列监听、预处理与健康探测 | `minReplicaCount: 1` 的实现载体；DOC-11 |
| 僵尸任务 Zombie Task | 停留在运行态但已无实际进展的任务 | 超阈值标 `TIMEOUT`、释放槽位并替换 Worker；DOC-06 |
| 优先级反转 Priority Inversion | 高优先级任务被低优先级任务间接阻塞的现象 | 混队列所致，须按平台拆队列；DOC-07 / DOC-11 |
| OOM 雪崩 OOM Avalanche | 显存或内存超限引发连续任务失败的连锁故障 | 调度前读取实时显存水位；DOC-06 |
| 幂等重试 Idempotent Retry | 重试不产生重复副作用的约束 | 副作用必须有幂等键或唯一约束；DOC-06 / DOC-13 |
| 优雅缩容 Graceful Shutdown | 缩容前完成在途任务的终止流程 | `preStop` + `terminationGracePeriodSeconds`；DOC-11 |
| 熔断降级 Circuit Breaking | 依赖故障时快速失败并走兜底路径 | 平台不可用时排队而非丢任务；DOC-11 |
| 契约测试 Contract Test | 以接口契约为基准验证实现与客户端一致性的测试 | OpenAPI 与适配器契约；DOC-13 §7.3 |
| 测试金字塔 Test Pyramid | 单元、集成、E2E 按 70/20/10 分层的测试结构 | DOC-13 §7.1 |
| ADR 架构决策记录 | 记录一条决策的背景、选项、后果与校验方法的短文 | 见 DOC-B，编号 ADR-001 起 |
| DoD 完成定义 Definition of Done | 一项工作被视为完成所需满足的全部条件 | 文档 DoD 6 条（DOC-00 §5.2）；代码 DoD 见 DOC-12 |
| SLO 服务水平目标 Service Level Objective | 对某项可测指标的内部目标阈值 | 与 SLI 成对使用；DOC-11 |
| SLI 服务水平指标 Service Level Indicator | 用于衡量服务表现的实测度量 | 发布成功率、令牌刷新失败率等；DOC-11 |
| 错误预算 Error Budget | 允许的失败额度，等于 1 减 SLO | 预算耗尽即冻结非修复类发布；DOC-11 |
| 可观测性三支柱 Three Pillars | 指标、追踪、日志三类信号的组合 | Prometheus、OpenTelemetry、Loki/ELK；DOC-11 |
| 门禁 Gate | 不满足条件即阻断流程的自动检查点 | PR 门禁、发布门禁；DOC-12 / DOC-13 |

---

## 7. 易混淆术语辨析

| 容易混淆的两项 | 区别 | 误用后果 |
| --- | --- | --- |
| 幂等键 vs 唯一索引 | 幂等键是业务语义标识，跨阶段稳定；唯一索引是存储层兜底约束 | 只用唯一索引会在「提交但未返回」阶段重复提交 |
| 置信度 vs 准确率 | 置信度是单条样本的模型自评；准确率是一批样本的统计结果 | 用置信度当准确率，会误判自动放开的时机 |
| ICP 门控 vs ICP 画像 | 门控是 0/1 乘数；画像是特征集合 | 把画像当门控，会让高信号低匹配线索占据队列头 |
| 预聚合 vs 物化视图 | 物化视图是触发机制；预聚合表是持久化产物 | 只建视图不建目标表，看板仍扫明细 |
| triage vs 三阶段漏斗 | triage 是工作流节点；漏斗是判定算法链 | 把 triage 当漏斗，会漏掉讽刺闸门 |
| 冷启动 vs 前沿 Worker | 冷启动是需要规避的延迟；前沿 Worker 是规避手段 | 把 `minReplicaCount` 设为 0，冷启动回到分钟级 |
| `publish_id` vs `platform_post_id` | 前者是异步处理标识；后者是审核通过后的最终帖子标识 | 混用会在未完成审核时就宣告发布成功 |
| 双库分工 vs 冷热分层 | 前者按职责分库；后者按访问频度分层 | 在 PG 中建指标表，破坏双库边界 |
| 令牌轮换 vs 单飞刷新 | 轮换是平台机制；单飞刷新是本项目的并发控制手段 | 只做轮换不做单飞，并发刷新导致 brick |

---

## 8. 量纲与取值约定

| 量 | 取值域与单位 | 存储或表示 | 说明 |
| --- | --- | --- | --- |
| 置信度 `confidence` | 0.00–1.00 | `NUMERIC(3,2)` | 展示保留 2 位小数；阈值 0.85 与 0.60 |
| 衰减率 `decay_lambda` | 每小时，大于 0 | `NUMERIC(4,3)`，默认 0.150 | 按 `signal_type` 差异化 |
| 半衰期 | 小时 | 由 λ 推导：`t½ = ln2 / λ` | 与衰减率互为换算，禁止两处独立配置 |
| 线索分数 `score` | 非负定点 | `NUMERIC(5,2)` | 衰减后的有效分，非基础分 |
| 金额 | 最小货币单位整数 | 整数列 + `currency`（ISO 4217） | 禁止浮点 |
| 时间 | UTC（RFC 3339） | `TIMESTAMPTZ` | 展示层按租户 IANA 时区渲染 |
| 平台配额 | 平台原始单位 | 外部配置（DOC-09 配额注册表） | 禁止硬编码 |
| 性能指标 | 毫秒、QPS、百分位 | 监控系统 | 一律标注 `(target)` 或 `(current)` |

---

## 9. 术语责任表

| 类别 | 定义责任文档 | 关键术语（缺失即阻断构建） |
| --- | --- | --- |
| 业务概念 | DOC-01 / DOC-02 | 双闭环、账号矩阵、爆款复刻 |
| 平台与合规 | DOC-09 | `publish_id`、平台配额、静态 ISP 住宅代理 |
| 数据与存储 | DOC-08 | RLS、双库分工、Outbox、幂等键 |
| AI 与 Agent | DOC-10 | 三阶段漏斗、置信度门控、租户隔离检索 |
| 工程与运维 | DOC-13 / DOC-11 | 单飞刷新、KEDA、前沿 Worker、门禁 |
| 决策与治理 | DOC-B / DOC-00 | ADR、DoD、SLO、错误预算 |

---

## 10. 验收清单

- [ ] 收录术语 ≥ 60 条，五个类别各有覆盖
- [ ] 每条术语具备中文名、英文名或代码标识、一句话定义、本项目含义与出处
- [ ] 代码标识与 DOC-08 DDL 字段名完全一致
- [ ] 平台原语（`SELF_ONLY`、`publish_id` 等）保留原文未意译
- [ ] 全部必备术语已收录：双闭环、账号矩阵、爆款复刻、五阶段流水线、硬审核门、幂等键、`publish_id`、单飞刷新、`token_version`、ICP 门控、指数衰减、半衰期、置信度门控、三阶段漏斗、讽刺闸门、Planner-Executor、Outbox、RLS、物化视图、预聚合、双库分工、静态 ISP 住宅代理、指纹伪装、KEDA、冷启动、前沿 Worker、僵尸任务、优先级反转、OOM 雪崩、配额注册表、适配器模式、`classify_error`、triage、RAG、租户隔离检索、Planner、Executor、ADR、DoD、SLO/SLI、错误预算
- [ ] §7 辨析表覆盖本次评审中出现过的全部混淆点
- [ ] §8 量纲与 DOC-08 的列类型一致
- [ ] 无同义词并存：同一概念只有一个主词条，别名在定义列中标注
- [ ] 未收录的术语已在 DOC-B 待决策问题中登记

---

## 11. 关联文档

| 文档 | 关系 | 说明 |
| --- | --- | --- |
| DOC-00 总索引 | 上游 | 术语表的层级定位与治理规则来自 DOC-00 |
| DOC-01 项目概述 / DOC-02 PRD | 参照 | 业务概念的定义责任文档 |
| DOC-06 功能链路 | 参照 | 状态机、五阶段流水线等流程术语的出处 |
| DOC-07 API 路由 | 参照 | 路由与信任边界相关术语的出处 |
| DOC-08 数据架构 | 参照 | 表名、字段名、存储引擎术语的唯一真相 |
| DOC-09 平台适配与配额治理 | 参照 | 平台原语、配额、防关联术语的出处 |
| DOC-10 AI 编排 | 参照 | 漏斗、门控、衰减、RAG 术语的出处 |
| DOC-11 DevOps | 参照 | KEDA、冷启动、SLO 术语的出处 |
| DOC-13 工程规范 | 参照 | 门禁、测试、命名术语的出处 |
| DOC-B ADR | 参照 | ADR、待决策问题的定义与编号规则 |

---

> 本文为 `living` 文档。新增术语按 §1.2 流程追加；已发布术语的措辞修正走勘误，语义变更必须升级 DOC-A 的 MINOR 版本并在 DOC-00 变更记录中登记。

---

## 文档追溯信息

| 属性     | 值                                                                                    |
| -------- | ------------------------------------------------------------------------------------- |
| 文档版本 | v1.0.0                                                                                |
| 创建日期 | 2026-11-23                                                                            |
| 更新日期 | 2026-12-01                                                                            |
| 文档状态 | living                                                                                |
| 维护团队 | YanYuCloudCube Team                                                                   |
| 关联文档 | DOC-00、DOC-01、DOC-02、DOC-06、DOC-07、DOC-08、DOC-09、DOC-10、DOC-11、DOC-13、DOC-B |

---

<div align="center">

> 「**_YanYuCloudCube_**」言启象限 | 语枢未来
> 「**_Words Initiate Quadrants, Language Serves as Core for the Future_**」
> 「**_All things converge in cloud pivot; Deep stacks ignite a new era of intelligence_**」

**© 2025-2026 YYC³ Team. All Rights Reserved.**

</div>
