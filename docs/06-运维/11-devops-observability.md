---
doc_id: DOC-11
file: 06-运维/11-devops-observability.md
description: YYC³ DevOps、弹性伸缩与可观测性 — 部署拓扑、伸缩参数、告警规则、SLO 与 Runbook
title: DevOps、弹性伸缩与可观测性
author: YanYuCloudCube Team <admin@yanyucloud.com>
version: v1.0.0
created: 2026-11-23
updated: 2026-12-01
status: stable
owner: SRE 组
upstream: [DOC-03, DOC-08]
downstream: [DOC-12, DOC-13]
tags: [DevOps, Kubernetes, KEDA, 弹性伸缩, 可观测性, SLO, 告警, Runbook]
category: guide
language: zh-CN
audience: sre,devops,backend
complexity: advanced
---

<div align="center">

# DevOps、弹性伸缩与可观测性

> **_YanYuCloudCube_**
> _言启象限 | 语枢未来_
> **_Words Initiate Quadrants, Language Serves as Core for Future_**
> _万象归元于云枢 | 深栈智启新纪元_
> **_All things converge in cloud pivot; Deep stacks ignite a new era of intelligence_**

| 属性         | 值                                                                          |
| ------------ | --------------------------------------------------------------------------- |
| **文档版本** | v1.0.0                                                                      |
| **发布日期** | 2026-12-01                                                                  |
| **文档性质** | 操作指南（Guide）：把弹性调度与可观测性结论落成可执行的部署、告警与 Runbook |
| **适用范围** | 四环境部署、值班运维、容量压测与故障演练                                    |

</div>

---

> **定位与产出**：把源文档「十一、性能、弹性与可观测性」「专项四 GPU Worker 弹性调度」「分类四 调度系统韧性」的结论落成可执行的部署拓扑、伸缩参数、告警规则、SLO 与 Runbook。SRE / 值班后端读毕必须产出五件物：四域部署清单、HPA 与 ScaledObject 配置、告警规则文件、SLO 看板、压测报告。
>
> **数值口径**：标注 (target) 者为卷五设定的目标值，非实测；上线后由 §10 压测报告替换为 current 值。平台配额与价格以平台官方文档为准，须登记于 DOC-09 配额注册表，禁止硬编码。

---

## 📋 目录

- [1. 环境矩阵](#1-环境矩阵)
- [2. 部署拓扑与资源规格](#2-部署拓扑与资源规格)
- [3. 弹性伸缩](#3-弹性伸缩)
- [4. 缩容安全](#4-缩容安全)
- [5. 任务队列与状态机运维](#5-任务队列与状态机运维)
- [6. CI/CD 流水线](#6-cicd-流水线)
- [7. 可观测性三层](#7-可观测性三层)
- [8. 告警规则](#8-告警规则)
- [9. SLO 与错误预算](#9-slo-与错误预算)
- [10. 容量与压测计划](#10-容量与压测计划)
- [11. 故障演练与 Runbook](#11-故障演练与-runbook)
- [12. 验收清单](#12-验收清单)
- [13. 关联文档](#13-关联文档)
- [文档追溯信息](#文档追溯信息)

---

## 1. 环境矩阵

### 1.1 四环境职责

| 环境 | 用途 | 数据 | 平台账号 | 放行条件 |
| --- | --- | --- | --- | --- |
| local | 单人开发、单测、适配器打桩 | 本地容器，可随时销毁 | 无，全用 FakeAdapter | 无 |
| dev | 主干集成，每日自动部署 | 合成数据，禁含真实 PII | 官方沙箱应用 | 单测 + 契约测试通过 |
| staging | e2e、迁移 dry-run、压测、灰度预演 | prod 脱敏副本 | **必须**未审核应用或沙箱环境 | 全量 e2e 通过 |
| prod | 真实租户 | 真实数据，加密与审计全开 | 已审核应用 | 门禁全绿 + 值班在线 |

### 1.2 平台账号策略（硬约束）

- **staging 禁止连接生产账号**。未审核应用的发布被锁定为 `SELF_ONLY` 且最多服务 5 个发布用户 / 24 小时（源文档 专项一），误连生产账号会向真实创作者发布私密作品、污染审核记录并耗尽额度。**校验方法**：`PlatformAdapter` 启动时校验自身 `client_id` 属于 ConfigMap `platform-sandbox-allowlist`，不属于则 fail-fast 退出；CI 对 staging manifest 做 grep 断言。
- **禁止跨环境复用 refresh token**。refresh token 单次使用且轮换（源文档 专项二），跨环境复制等于让两个环境互相 brick 账号。**校验方法**：staging 迁移脚本末尾断言所有 `status='active'` 账号的 client_id 均在沙箱清单内，否则事务回滚。
- **禁止跨环境共用 KMS 密钥**。密钥材料与 `fingerprint_hash` 绑定（源文档 §10.4），共享会使附加认证数据失效。

### 1.3 环境差异与一致性校验

环境差异只允许存在于 `values-{env}.yaml` 的六个白名单键（副本数、域名、外部依赖地址、feature flag、日志级别、资源规格），**禁止**在业务代码出现环境分支。**校验方法**：CI 用 `yq` 提取各环境键路径集合断言白名单外无差异，并 grep `APP_ENV`/`NODE_ENV` 的业务分支用法，命中即构建失败。

## 2. 部署拓扑与资源规格

### 2.1 四类扩缩容域（源文档 §11.1）

| 域 | 典型负载 | 伸缩策略 | 资源特征 | 副本区间 | 关键约束 |
| --- | --- | --- | --- | --- | --- |
| API Gateway | 稳态高并发 | HPA（CPU / RPS） | 无状态、低成本、多副本 | 2–20 | P99 < 500ms (target) |
| 发布 Worker | 波峰波谷明显 | KEDA（队列长度） | CPU 密集（FFmpeg muxing / IO） | 2–10 | 账号级串行，见 §5.2 |
| GPU Worker | 突发批量任务 | KEDA（`render_queue` 长度） | GPU 昂贵、冷启动需预热模型 | 1–6 | `minReplicaCount: 1`，见 §3.3 |
| 分析查询服务 | 早高峰报表 | HPA（CPU） | 读多写少、可缓存 | 2–8 | 缓存命中 > 95% (target) |

### 2.2 部署拓扑

```text
         公网 ──▶ Ingress / WAF ──▶ API Gateway（HPA 2–20，无状态）
                                   验证凭证 → 编译可信租户上下文 → 拦截 /internal/*
               ┌──────────────────────┼──────────────────────┐
               ▼                      ▼                      ▼
       发布服务 /publish/*      信号服务 /signals/*     分析查询服务（HPA 2–8）
               │                      │                      │
       PG（RLS + Outbox）      PG（RLS）+ Kafka        ClickHouse 预聚合 ▲
               └──────────┬───────────┘                      │
                          ▼                                  │
  Redis：锁 DB0 / 队列 DB1 / 缓存 DB2 ── publish_lock:{account_id} ──┘
         publish_queue:{platform} · render_queue · token_refresh_queue
               │
   ┌───────────┴────────────┐
   ▼                        ▼
 发布 Worker（KEDA，账号锁串行）   GPU Worker（KEDA，min=1 前沿 + N 渲染）
```

### 2.3 资源规格与布局硬约束

| 域 | requests | limits | 说明 |
| --- | --- | --- | --- |
| API Gateway | 500m / 256Mi | 2000m / 512Mi | 单实例内存上限按卷五空间维 512MB (target) 设限 |
| 发布 Worker | 1000m / 512Mi | 2000m / 1Gi | FFmpeg 转封装为 CPU 峰值来源 |
| GPU Worker（渲染） | 2000m / 4Gi + 1 GPU | 4000m / 8Gi + 1 GPU | 一 Pod 独占一卡，禁止共享 |
| GPU Worker（前沿） | 200m / 256Mi | 500m / 512Mi | 只做队列监听、路由、健康探测 |
| 分析查询服务 | 500m / 512Mi | 2000m / 1Gi | ClickHouse 结果集必须分页与缓存 |

- **发布 Worker 与 GPU Worker 必须分域部署，禁止混部**：FFmpeg 的 CPU 开销与 ComfyUI 的 GPU 开销性质不同，混部导致资源争抢与伸缩失灵。**校验方法**：断言两类 Deployment 的 `nodeSelector`/`taints` 不重叠，集群调度事件中无同节点记录。**单 GPU Pod 禁止承载两个大显存任务**：调度器必须读取实时显存水位再下发（源文档 分类二）。**校验方法**：压测注入两个并发大显存任务，第二个必须被延后而非 OOM。

## 3. 弹性伸缩

### 3.1 伸缩信号选择与 HPA

| 负载性质 | 正确信号 | 禁止的信号 | 依据 |
| --- | --- | --- | --- |
| 无状态请求驱动 | CPU / RPS | 队列长度 | 源文档 §11.1 |
| 队列驱动异步消费 | 队列长度 | CPU（消费者空闲时 CPU 低） | 源文档 专项四 |
| GPU 渲染 | `render_queue` 长度 | **GPU 利用率**：任务排队时 GPU 空闲、利用率为 0，HPA 不扩容而队列持续积压 | 源文档 专项四 |

- API Gateway：主信号 `http_requests_per_second`，副信号 CPU 70%；扩容每 30 秒最多 +4 副本，缩容稳定窗口 300 秒。**验收标准**：RPS 10 分钟内翻倍时副本数单调上升，P99 劣化不超过 20%。
- 分析查询服务：主信号 CPU 70%；早高峰前由定时伸缩预置到 4 副本，避免冷扩容导致看板首屏超时。**校验方法**：`kubectl get hpa -A` 中不得存在以 GPU 指标为伸缩信号的 HPA；CI 对 manifest 目录断言，出现 `nvidia.com/gpu` 指标即失败。

### 3.2 KEDA ScaledObject 配置

```yaml
kind: ScaledObject
metadata: { name: render-worker }
spec:
  scaleTargetRef: { name: render-worker }
  minReplicaCount: 1          # 保留 1 个低配前沿 Worker，理由见 §3.3
  maxReplicaCount: 6
  cooldownPeriod: 300         # 队列清空后 5 分钟再缩容
  pollingInterval: 15
  triggers:
    - type: redis
      metadata:
        listName: render_queue
        listLength: "2"             # 每 2 个积压拉起 1 个 Worker
        activationListLength: "1"   # 队列为空时不拉起 GPU 节点
```

发布 Worker 结构相同，`listName` 为 `publish_queue:{platform}`，`minReplicaCount` 取 2（保证平台间并行不互斥），`listLength` 取 `"5"`（IO 等待主导，单 Worker 吞吐高于渲染）。

### 3.3 GPU Worker 的 `minReplicaCount: 1`：理由与代价

源文档 §11.1 写「`replicas` 初始设为 0、闲时零成本」，专项四修正为 `minReplicaCount: 1`，**以专项四为准**——这不是笔误，是冷启动与成本之间的折中结论。保留 1 个前沿 Worker 的三条理由：① 集群从零拉起 GPU 节点需 1–3 分钟，准实时任务不可等待，无卡前沿 Worker 把队列感知延迟从分钟级降到秒级；② GPU Worker OOM 或卡死时前沿 Worker 仍在线，可把任务重路由到健康 Worker，而非整队列不可用（源文档 分类四）；③ 显存水位探测、任务预处理、幂等键查重与分发都不需要 GPU。

| 代价 | 对冲措施 | 校验方法 |
| --- | --- | --- |
| 常驻 Pod 固定成本 | 前沿 Worker 限 200m / 256Mi，无 GPU request | 月度对账，前沿占比 < 5% |
| ComfyUI 显存泄漏（空闲不释放权重） | 连续 `GPU_IDLE_EVICT_MINUTES`（默认 10）无任务调用 `torch.cuda.empty_cache()`，仍不回落则重启 ComfyUI 进程 | 空闲期满后 `nvidia-smi` 显存回落至基线 ±5% |
| 代码分叉风险 | 前沿与渲染 Worker 共用镜像 | 镜像 digest 一致性断言 |

### 3.4 ScaledObject 参数与伸缩护栏

| 参数 | 取值 | 作用 | 调小的后果 | 调大的后果 |
| --- | --- | --- | --- | --- |
| `listLength` | 2 | 每 2 个积压拉起 1 Worker | 单 Worker 承载过多任务，显存冲突与 OOM 上升 | 拉满副本仍无法消化队列，积压告警持续 |
| `activationListLength` | 1 | 队列空时不拉起 GPU 节点 | 空队列也拉节点，成本失控 | 首个任务无人消费，冷启动延迟暴露给用户 |
| `cooldownPeriod` | 300 | 清空后等 5 分钟再缩容 | 任务抖动导致反复冷启动 | 算力空转，成本上升 |
| `pollingInterval` | 15 | 队列探测频率 | Redis 探测压力上升 | 突发任务感知延迟，扩容滞后 |
| `minReplicaCount` | 1 | 前沿常驻 | 0 = 冷启动 1–3 分钟 | >1 无收益，纯成本 |
| `maxReplicaCount` | 6 | 成本上限 | 无法消化批量任务 | 单日 GPU 支出不可控 |
| `terminationGracePeriodSeconds` | 120 | 缩容前完成当前分镜 | 分镜被截断，重跑烧钱 | 节点回收滞后 |

护栏：`maxReplicaCount × 单卡小时成本 × 24 ≤ 单日 GPU 预算`，成本参数登记于 DOC-09 配额注册表，禁止代码字面量。**校验方法**：月度成本对账，偏离预算 ±20% 触发复核。

## 4. 缩容安全

### 4.1 `preStop` 与执行序列

Worker 收到 `SIGTERM` 后**禁止立即退出**——当前分镜可能正在渲染。执行序列必须严格按序：置 `draining=true` → 停止领取新任务 → 等待在途任务归零 → 写回任务状态 → 释放 `publish_lock` → 退出。

```yaml
lifecycle:
  preStop:
    exec: { command: ["/bin/sh", "-c", "curl -s -X POST localhost:8080/internal/worker/drain"] }
terminationGracePeriodSeconds: 120
```

**校验方法**：staging 执行 `kubectl delete pod`，断言在途任务不出现 `FAILED`，同一幂等键的渲染次数不增加。

### 4.2 任务重入队

- 任务真相只存 PG，**禁止**把 PVC 上的 SQLite 当唯一真相（Pod 迁移后 PVC 可能不可达）。
- Pod 重启后扫描 `status='RUNNING'` 且 `owner_worker` 心跳超时的任务重入队。重入队**之前**必须查幂等键：已有 `SUCCEEDED` 结果直接复用；处于「已提交未返回」窗口则标 `UNKNOWN` 并等平台查询结果，**禁止**重提（源文档 分类二）。**校验方法**：强杀 Pod，任务最终为 `SUCCEEDED` 且同幂等键算力消耗次数为 1。

### 4.3 僵尸任务、Worker 替换与缩容演练

- `RUNNING` 停留超阈值即视为僵尸：视频渲染 10 分钟，单个发布任务的平台轮询窗口约 60 秒。
- 处置：标 `TIMEOUT` → 释放队列槽位 → 将 `owner_worker` 标记不健康 → Deployment 滚动替换。
- **禁止**对 `TIMEOUT` 任务自动重提：发布类会重复发帖，渲染类会重复烧算力。**校验方法**：注入超阈值任务，5 分钟内状态转 `TIMEOUT`、队列深度不增长、原 Worker 被替换。
- 每周在 staging 演练三件事：渲染 Worker 6→1 缩容（在途任务全完成，零丢失零重复）；中断持有 `publish_lock` 的 Worker（锁在 TTL 到期后由新 Worker 接管，无双发）；驱逐前沿 Worker（队列监听 30 秒内恢复）。

## 5. 任务队列与状态机运维

### 5.1 队列物理拓扑（源文档 卷三 §四）

```text
render_queue              全局单队列，GPU Worker 消费，按任务优先级排序
publish_queue:{platform}  按平台拆分（tiktok_ / youtube_ / instagram_）
token_refresh_queue       低优先级，由定时调度触发
comment_ingest_queue      V2 引入，评论抓取与去重
```

- **禁止三平台共用发布队列**：YouTube 配额是项目级共享、TikTok 是账号级且最紧、Instagram 账号级另有小时级速率约束，混队列无法做平台特定前置检查，且一个 YouTube 任务不应阻塞队头的 TikTok 任务。**校验方法**：队列清单与 Worker 订阅关系逐条对齐，任一发布 Worker 订阅多于一个平台队列即违规。**禁止**在承载队列与锁的 Redis 实例执行 `FLUSHALL`/`FLUSHDB`/`KEYS`；生产账号无该命令权限，运维脚本仓库 grep 命中即拒绝合入。

### 5.2 账号级发布串行

- 锁 key `publish_lock:{account_id}`，TTL 与任务超时对齐（发布 90 秒，渲染按阶段上限）。
- 取锁失败必须**延迟重新入队**，禁止丢弃、禁止改为并行执行。
- 释放顺序：**先写回任务状态，再释放锁**。顺序颠倒会让另一 Worker 在状态未落库时领取同账号下一条任务，可能重复发布。
- **校验方法**：同账号并发投递 20 个任务，任意时刻 `SELECT count(*) FROM publish_tasks WHERE account_id = :id AND status = 'RUNNING'` ≤ 1，且该账号下 `platform_post_id` 无重复值。

### 5.3 显式状态机

调度层禁止使用 for 循环或 FIFO 队列，必须使用显式状态机（源文档 分类四）。

```mermaid
stateDiagram-v2
    [*] --> PENDING
    PENDING --> QUEUED: 前置校验通过并入队
    PENDING --> FAILED: 前置校验失败（不可重试）
    QUEUED --> RUNNING: 取到 publish_lock 开始执行
    RUNNING --> SUCCEEDED: 任务成功完成
    RUNNING --> FAILED: 命中不可重试错误类
    RUNNING --> TIMEOUT: 超过停留阈值（僵尸清理）
    RUNNING --> UNKNOWN: 已提交但结果未返回
    TIMEOUT --> QUEUED: 人工确认后重新排期
    UNKNOWN --> SUCCEEDED: 以幂等键查回成功结果
    UNKNOWN --> FAILED: 平台确认失败
```

| 状态 | 语义 | 禁止行为 |
| --- | --- | --- |
| PENDING | 已受理未入队 | 禁止占用队列槽位 |
| QUEUED | 等待账号锁 | 禁止跳过锁执行 |
| RUNNING | 持锁执行中 | 禁止并发第二条同账号任务 |
| SUCCEEDED | 平台确认完成；`SEND_TO_USER_INBOX`（草稿已投递创作者收件箱）亦记该终态并标 `delivery_mode=INBOX_DRAFT` | INBOX_DRAFT **禁止**继续轮询 |
| FAILED | 终态，携带 `error_class` | 禁止自动重生 |
| TIMEOUT | 僵尸清理态，释放槽位并替换 Worker | 禁止自动重提 |
| UNKNOWN | 已提交但结果未知 | 禁止重提，只能以幂等键/平台引用查回 |

> **表归属说明（避免与发布任务混淆）**：本状态机服务于**通用异步任务表**（`async_jobs`，含 GPU 渲染、批量采集、批量发布编排）。`publish_tasks` 使用源文档卷四 DDL 的五值枚举 `pending/processing/published/failed/cancelled`（[DOC-08 §5.1](../01-架构/08-data-architecture.md)），其"超时"语义由 `stage=poll_timeout` + `fail_code` 承载，不占用 `status` 值。**两套状态机不得混用**：把 `TIMEOUT`/`UNKNOWN` 写进 `publish_tasks.status` 会被 `CHECK` 约束拒绝，属正确行为。

**校验方法**：状态机守卫 + DB 约束双重拦截；单测覆盖全部合法跃迁与 ≥ 8 条非法跃迁（如 `SUCCEEDED → RUNNING`、`FAILED → QUEUED`），非法跃迁必须抛错而非静默改写。

### 5.4 异常分类与重试策略

`classify_error` 是适配器最重要的差异化点，编排层只消费分类结果（源文档 卷三 §五）。

| 错误类 | 典型来源 | 可自动重试 | 上限 | 退避 | 终态 |
| --- | --- | --- | --- | --- | --- |
| `RETRIABLE` | 网络超时、5xx、连接重置 | 是 | 3 次 | 指数 1s→64s + jitter | 超限转 FAILED |
| `RATE_LIMITED` | TikTok init 端点 429 | **否** | 0 | 按平台 `retry_after` | 挂起，到点后走全新 preview/apply 或人工介入 |
| `QUOTA_EXHAUSTED` | YouTube `quotaExceeded`、TikTok 每日上限 | 否 | 0 | 顺延至配额重置窗口 | 顺延，不计入 SLO-1 失败 |
| `NON_RETRIABLE` | 节点缺失、LoRA 不存在、媒体超 1GB | **否** | 0 | — | FAILED + 告警 |
| `INVALID_GRANT` | 刷新令牌被撤销 | 否 | 0 | — | 账号置 `reauthorization_required` 并通知用户 |
| 结果未知 | 提交成功但轮询超时 | 否 | 0 | 以平台引用继续查询 | UNKNOWN → 查回 |

**禁止**对 `RATE_LIMITED` 与轮询超时做指数重试——盲目重试会产生重复帖子或加剧封控（源文档 综合避坑清单 P0）。**校验方法**：契约测试逐类注入固定响应，断言重试次数、退避时序与终态；`RATE_LIMITED` 用例必须断言「init 只被调用一次」。

### 5.5 值班查询

```sql
SELECT id, account_id, updated_at FROM publish_tasks        -- 僵尸任务
WHERE status = 'RUNNING' AND updated_at < now() - interval '10 minutes';
SELECT count(*), max(now() - created_at) FROM outbox_events -- Outbox 滞后
WHERE published_at IS NULL;
SELECT error_class, count(*) FROM publish_tasks GROUP BY error_class ORDER BY 2 DESC;
```

## 6. CI/CD 流水线

### 6.1 阶段与门禁

| # | 阶段 | 门禁（全部满足才进入下一阶段） | 失败动作 |
| --- | --- | --- | --- |
| 1 | lint | 静态检查 0 error，0 高危漏洞 | 阻断 |
| 2 | unit | 全量单测通过，覆盖率 ≥ 80% (target)，关键路径 ≥ 90% (target) | 阻断 |
| 3 | contract test | OpenAPI/IDL 与实现一致，破坏性变更已附 ADR | 阻断 |
| 4 | build | 镜像可复现（同 commit 同 digest），SBOM 已生成 | 阻断 |
| 5 | migrate（dry-run） | 在 staging 全量副本执行成功，耗时与锁等待在预算内 | 阻断 |
| 6 | deploy staging | 部署成功且就绪探针稳定 5 分钟 | 回滚 staging |
| 7 | e2e | 全链路用例通过，含 P0 铁律自动化用例 | 阻断 |
| 8 | 灰度 | 白名单租户 24 小时无 P0/P1 告警 | 回退 |
| 9 | prod | 灰度通过 + 值班在线 + 回滚脚本已验证 | — |

### 6.2 关键门禁细则

- **contract test**：只允许新增可选字段与新增端点；改语义、删字段、改状态机跃迁一律为破坏性变更，必须同 PR 提交 DOC-B 的 ADR 与 DOC-07 的 MAJOR 版本提升。**校验方法**：CI 对比基线 OpenAPI 输出 diff 分类，破坏性 diff 无 ADR 链接即失败。
- **migrate dry-run**：必须在 staging 的 prod 规模副本执行，报告须含执行耗时、表锁时长、影响行数。迁移采用向前兼容三步（先加可空列 → 双写 → 清理旧列），**禁止**单事务内完成破坏性改造与不可回滚 DDL 直上 prod。
- **e2e**：必须包含三条 P0 铁律自动化用例——轮询超时不重新 init、init 429 不自动重试、评论自动回复默认草稿待批；第四条（令牌刷新顺序）由 §10 并发刷新压测保障。**校验方法**：e2e 报告逐条列出三条用例结果，缺失即门禁不通过。

### 6.3 灰度、回滚与门禁纪律

- 灰度**按租户白名单**，禁止按请求比例随机分流：发布链路有账号级副作用，随机灰度会让同一账号 24 小时内新旧逻辑混杂，无法归因。灰度过三项判据——该批租户的发布成功率、令牌刷新失败率、P0/P1 告警数，任一劣化超 10% 即回退。
- 回滚按镜像 digest 退至上一稳定版本；数据库迁移不自动回滚（向前兼容设计保证旧版本可运行于新 Schema）。**校验方法**：每次上线前在 staging 演练「回退到上一版本并验证」，未演练的版本禁止上线。门禁**必须脚本化**，禁止口头放行或人工勾选跳过；紧急跳过须值班负责人与架构组双签，并在 48 小时内补跑。**校验方法**：流水线日志留存 ≥ 90 天，审计抽样 10 次上线，发现未记录的门禁跳过即复盘。

## 7. 可观测性三层

### 7.1 Metrics（Prometheus）

| 指标 | 类型 | 关键标签 | 用途 |
| --- | --- | --- | --- |
| `publish_task_total` | counter | `platform`, `status`, `error_class` | 发布成功率与失败分布 |
| `token_refresh_total` | counter | `platform`, `result` | 令牌刷新失败率 |
| `queue_depth` / `task_stuck_seconds` | gauge | `queue`, `state` | 积压深度与卡死检测 |
| `gpu_worker_idle_ratio` / `gpu_oom_total` | gauge / counter | `pool`, `worker` | 空转成本与显存问题 |
| `outbox_lag_seconds` / `rls_missing_context_total` | gauge / counter | `aggregate_type`, `service` | Outbox 投递延迟；租户上下文缺失（越权前兆） |
| `kafka_consumer_lag` / `cache_hit_ratio` | gauge | `topic`, `group`, `cache` | 消费滞后与缓存命中率 |

**禁止**指标标签携带租户或账号标识（基数爆炸），租户维度只用于聚合报表。**校验方法**：Prometheus 侧对标签基数告警，单指标时间序列数超阈值即视为违规。

### 7.2 Traces（OpenTelemetry）与 span 埋点清单

追踪必须贯穿「评论进入 → Agent 分析 → 线索写入」全链路，并跨队列传递上下文（源文档 §11.2）。

| span 名 | 所属域 | 必须记录的属性 |
| --- | --- | --- |
| `http.server` | 网关 | `route`, `status`, `tenant_id` |
| `publish.initiate`（含前置 creator_info 校验） | 发布 | `platform`, `account_id`, `publish_id`, `retry_count` |
| `publish.poll` | 发布 | `publish_id`, `state`, `attempt` |
| `token.refresh` | 令牌 | `account_id`, `outcome`, `lock_wait_ms` |
| `queue.consume` | 调度 | `queue`, `task_id`, `lock_acquired` |
| `gpu.render_stage` | 渲染 | `stage`, `task_id`, `idempotency_key` |
| `agent.triage` / `agent.rag` | 获客 | `comment_id`, `branch`, `tenant_id`, `top_k` |
| `lead.writeback` | 获客 | `lead_id`, `confidence`, `needs_review` |
| `outbox.relay` | 数据 | `event_type`, `lag_ms` |

- 任务 envelope **必须**携带 `trace_id`，Worker 出队以 `SpanKind.CONSUMER` 续接。**校验方法**：随机抽 10 个发布任务，能在追踪后端串起「API 请求 → 入队 → Worker 消费 → 平台回调」完整树，断链即为缺陷。
- 采样：错误与慢请求 100%，正常请求 10%；采样率走配置项，禁止改代码。

### 7.3 Logs 与保留期

- 结构化 JSON，必含字段 `ts`, `level`, `service`, `tenant_id`, `account_id`, `task_id`, `publish_id`, `platform_post_id`, `trace_id`, `error_class`。发布任务日志**必须**同时携带 `publish_id` 与 `platform_post_id`，用于与平台侧对账（源文档 §11.2）。
- **禁止**打印令牌、refresh token、Cookie 与完整用户正文。**校验方法**：CI 正则扫描日志调用点（`token`/`secret`/`authorization`/`cookie`），命中即失败；上线前在 dev 抽样审计 200 条日志。
- 保留期：Metrics 原始 15s 保留 15 天、1 分钟降采样 13 个月；Traces 7 天（错误样本 30 天）；应用日志 30 天、审计日志 180 天；发布任务日志与业务数据同生命周期，用于对账与客诉取证。

## 8. 告警规则

### 8.1 告警总表

| # | 指标 | 阈值 | 窗口 | 含义 | 一线处置动作 |
| --- | --- | --- | --- | --- | --- |
| A1 | `token_refresh{result="fail"} / total` | > 10% | 5 分钟 | refresh token 批量失效或平台契约变更 | 查平台开发者公告；统计 `invalid_grant` 占比；刷新调度并发降至 1/5；失败账号置待重授权 |
| A2 | `publish{status="FAILED"} / total`（按平台） | > 20% | 15 分钟 | 触发速率限制或应用审核状态变化 | 按 `error_class` 拆分布；确认 429/配额占比；必要时暂停该平台队列消费并顺延 |
| A3 | 发布成功率（按平台） | < 85% | 滚动 1 小时 | 闭环已不可用（源文档 先行指标） | 停止该平台灰度；核对令牌与配额；升级 P0 |
| A4 | `queue_depth{queue="render_queue"}` | > 50 且 10 分钟不下降 | 5 分钟 | GPU 扩容不足或全部卡死 | 查 ScaledObject 事件与 `gpu_oom_total`；确认前沿 Worker 在线；手工扩容或重启 ComfyUI |
| A5 | 任务停留 `RUNNING`/`PROCESSING` | > 10 分钟 | 持续 | 轮询超时或僵尸任务 | **禁止重提**；按 `publish_id` 继续查询；确认后标 `TIMEOUT` 并替换 Worker |
| A6 | `outbox_lag_seconds`（未投递最大滞后） | > 60 秒 | 5 分钟 | Relay 停止或 Kafka 不可用 | 查 Relay 存活与消费者组；积压不清空则削峰业务写入 |
| A7 | `rls_missing_context_total` | > 0 | 1 分钟 | 会话未设置 `app.tenant_id`，存在越权与空集风险 | 冻结该服务实例并回滚最近变更；审计连接池归还逻辑；补 RLS 冒烟用例 |
| A8 | `gpu_oom_total` | > 0 | 5 分钟 | 显存泄漏或并发下发大显存任务 | 校验调度器显存水位感知；重启对应 Worker；同卡禁止并发大任务 |
| A9 | `kafka_consumer_lag` | > 10000 且持续 | 5 分钟 | 下游处理不足或分区倾斜 | 查分区分布与消费者实例数；扩消费者；评估丢弃策略 |
| A10 | `http_request_duration_seconds` P99 | > 500ms (target) | 10 分钟 | 网关或下游变慢 | 按 span 定位最慢段；核对慢查询与缓存命中率 |

### 8.2 分级、抑制与有效性校验

| 级别 | 通知方式 | 响应时限 | 覆盖告警 |
| --- | --- | --- | --- |
| P0 | 电话 + 群 @值班 | 5 分钟确认，30 分钟内出处置结论 | A1、A3、A6、A7 |
| P1 | 群消息 + 工单 | 30 分钟 | A2、A4、A5、A8、A9 |
| P2 | 工单 | 次工作日 | A10 及趋势类指标 |

- 平台同时故障时 A2 按 `platform` 分组抑制，避免三平台各发一条形成告警风暴；A1、A7 **禁止**参与抑制。
- 平台已知维护窗口可静默，静默**必须**带到期时间与工单号，单次上限 4 小时。
- **禁止**上线无 Runbook 链接的告警。**校验方法**：每条 `annotations.runbook_url` 必须指向 §11.2 中存在的 RB 编号。
- 每月校验有效性：每条 P0/P1 告警在 staging 注入一次对应故障，**通过标准**为触发时延 ≤ 1 个评估窗口 + 30 秒、误报率 < 20%；连续两个月零触发的告警必须重新核定阈值或下线。

## 9. SLO 与错误预算

### 9.1 三条 SLO

| SLO | SLI 定义 | 目标 | 窗口 | 责任方 |
| --- | --- | --- | --- | --- |
| SLO-1 发布成功率 | `SUCCEEDED / (SUCCEEDED + FAILED)`，按 `platform` 分别计算；**排除**平台明示配额耗尽而顺延的任务与人工取消 | ≥ 95% | 28 天 | 发布模块 Owner |
| SLO-2 看板 API 可用性 | `/api/v1/analytics/*` 与 `/api/v1/works/*` 的非 5xx 占比（429 不计为可用） | ≥ 99.5% | 28 天 | 后端 + SRE |
| SLO-3 评论处理时延 | `comments_raw.fetched_at` → `comment_signals.processed_at` 的 P95 | ≤ 15 分钟 | 7 天滚动 | AI 工程 |

- SLO-1 的 95% 不替代 A3 的 85%：95% 是预算线，85% 是 P0 熔断线，两者之间为恶化缓冲带。SLO-3 的 15 分钟是拟定 (target) 量级，V2 上线前必须在 staging 以真实评论回放实测校准，实测值写入本节并同步 DOC-10。

### 9.2 错误预算消耗与校验

| 预算消耗 | 强制动作 |
| --- | --- |
| ≥ 50% | 本迭代优先稳定性工作，暂停非必要新功能上线 |
| ≥ 75% | 冻结该 SLO 相关链路的发布类变更，仅允许修复，周会专项评审 |
| 100% | 停止该链路所有上线；SRE 与架构组联合复盘；48 小时内完成本文与 DOC-B 修订 |

预算按月重置，**禁止**跨月结转，**禁止**通过放宽 SLI 口径「回收」预算；口径变更必须走 DOC-B 的 ADR 并记录影响。**校验方法**：SLO 报表每日自动生成，Grafana 复算值与报表值偏差必须 < 0.1%，超差视为指标口径缺陷；每月人工重算一次 28 天窗口的 SLO-1 与 SLO-2 与报表对齐。

## 10. 容量与压测计划

### 10.1 压测场景清单

| 场景 | 负载模型 | 观测量 | 通过标准 |
| --- | --- | --- | --- |
| S1 网关稳态 | 2000 RPS 持续 30 分钟（卷五 10000 QPS 为远期 (target)，本轮以拐点为结论） | P99、错误率、副本数 | 错误率 < 0.5%，P99 不随负载线性恶化 |
| S2 单账号串行 | 同账号 20 个并发发布任务 | `RUNNING` 计数、`platform_post_id` 唯一性 | 同账号 `RUNNING` ≤ 1，零重复帖子 |
| S3 矩阵并发 | 50 账号 × 每账号 5 个任务，注入时间抖动 | 队列深度、锁等待、429 比例 | 429 比例 < 5%，无账号 brick |
| S4 渲染突增 | `render_queue` 一次性灌入 200 个任务 | 扩容时延、显存水位、OOM | 扩容时延 ≤ 2 分钟，OOM = 0 |
| S5 刷新风暴 | 500 账号 `token_expires_at` 人为拉到同一分钟 | 刷新并发度、`invalid_grant` | 抖动生效后分散，令牌丢失 = 0 |
| S6 Outbox 洪峰 | 单事务批量写入 100 万事件 | `outbox_lag_seconds` | 滞后 ≤ 60 秒，无事件丢失 |

### 10.2 三件必验事项与压测纪律

1. **账号级串行**：压测后执行 SQL 校验——同账号任意时刻 `status='RUNNING'` 行数 ≤ 1，且该账号下 `platform_post_id` 无重复。任一不满足即判定发布链路不合格。
2. **RLS 不跨租户**：以租户 A 的会话 `SET LOCAL app.tenant_id = A` 后查询租户 B 数据必须返回空集；未设置租户上下文的会话查询必须报错或返回空集，且 `rls_missing_context_total` 计数增加。
3. **并发刷新不丢令牌**：同账号并发 50 次刷新，最终 `refresh_token_enc` 与平台侧最新值一致，`token_version` 单调递增，除故意注入 `invalid_grant` 的用例外不出现 `reauthorization_required`。

压测纪律：**禁止**打真实平台 API（一律用 FakeAdapter 录制回放或平台沙箱）；压测数据必须带 `is_load_test=true` 标签并在结束后按标签清理；压测报告必须入库，并把本文所有 (target) 引用替换为 current 值，未完成替换的文档不得标注 `stable`。

## 11. 故障演练与 Runbook

### 11.1 演练计划

| 频率 | 演练项 | 负责人 | 通过标准 |
| --- | --- | --- | --- |
| 每月 | 令牌批量失效（RB-01） | SRE + 后端 | 15 分钟内止血，无新增 brick 账号 |
| 每月 | Outbox 积压（RB-04） | SRE | 30 分钟内滞后回到 60 秒以内 |
| 每季度 | GPU 全量卡死（RB-03） | SRE + AI 工程 | 队列恢复消费，无重复渲染 |
| 每季度 | 平台配额耗尽（RB-02） | 后端 + 运营 | 任务正确顺延，无失败计入 SLO-1 |

### 11.2 Runbook 骨架

**RB-01 令牌批量失效**：① 确认影响面，按平台与账号统计 `token_refresh_total{result="fail"}`，区分 `invalid_grant`（不可重试）与超时（可重试）；② 止血，`token_refresh_queue` 消费并发降至 1/5，阻止刷新风暴放大损耗；③ 分类处置，`invalid_grant` 账号置 `reauthorization_required` 并通知用户重授权，超时类按 §5.4 指数退避；④ 顺序核查，抽查日志确认「先持久化轮换后 refresh token，再使用新 access token」未被破坏；⑤ 恢复验证，连续 30 分钟 A1 消失且 `invalid_grant` 增长率归零；⑥ 复盘，48 小时内出记录，属平台契约变更则同步修订 DOC-09 适配层说明。

**RB-02 平台配额耗尽**：① 判定配额语义，查 DOC-09 注册表确认是项目级（YouTube）还是账号级（TikTok / Instagram）耗尽；② 停止无效重试，相关平台队列改为顺延消费，任务保持 `QUEUED`，**禁止**计入 FAILED；③ 重排期，按配额重置窗口重算 `scheduled_at` 并注入抖动，避免重置瞬间并发；④ 通知受影响账号与预计恢复时间；⑤ 恢复验证，重置窗口后 15 分钟内恢复消费，SLO-1 无异常跌落；⑥ 复盘，核对配额是否为外部可配置参数，硬编码则立即改造。

**RB-03 GPU 全量卡死**：① 确认范围，`queue_depth{render_queue}` 持续上升且 `gpu_worker_idle_ratio` 异常，查 `gpu_oom_total` 与 Pod 状态；② 保护算力，暂停新任务出队（前沿 Worker 置 `draining`），阻止 OOM 雪崩；③ 定位，区分显存泄漏、调度器未读显存水位、节点级故障；④ 处置，重启 ComfyUI 进程或滚动重启 Worker，显存不回落则驱逐节点；⑤ 恢复，按幂等键核在途任务，`UNKNOWN` 必须查回结果后才允许重排；⑥ 验证，队列 30 分钟内开始下降且无重复渲染。

**RB-04 Outbox 积压**：① 确认，`outbox_lag_seconds` 持续上升、`published_at IS NULL` 行数增长；② 定位，Relay 存活 → Kafka 可写 → 消费者追不上，逐层排除；③ 处置，Relay 重启前**禁止**改事件表，Kafka 故障时保持积压（Outbox 是持久缓冲，**禁止**丢弃事件）；④ 削峰，降低业务写入批量；⑤ 恢复，滞后回到 60 秒以内并稳定 15 分钟；⑥ 验证，抽 100 条事件核对消费侧落库，无重复与丢失（重复由消费侧去重键消化）。

## 12. 验收清单

- [ ] 四环境矩阵落地，staging 的 `client_id` 全部来自沙箱清单，适配器启动即校验
- [ ] 四类扩缩容域独立部署，发布 Worker 与 GPU Worker 无同节点调度记录
- [ ] HPA 配置存在且不含任何以 GPU 指标为伸缩信号的规则；ScaledObject 参数（`listLength` / `activationListLength` / `cooldownPeriod` / `pollingInterval` / `minReplicaCount=1`）按 §3.4 配置并注释说明
- [ ] GPU 前沿 Worker 空闲显存回收已实现，`GPU_IDLE_EVICT_MINUTES` 为外部配置项
- [ ] `preStop` + `terminationGracePeriodSeconds: 120` 已配置，缩容演练零丢失零重复
- [ ] 七个任务状态与非法跃迁守卫全部实现，非法跃迁单测覆盖 ≥ 8 条
- [ ] 队列按平台物理拆分，`publish_lock:{account_id}` 串行验证通过
- [ ] 异常分类与重试策略表逐类有用例，`RATE_LIMITED` 用例断言 init 仅调用一次
- [ ] CI/CD 九阶段门禁全部脚本化，破坏性契约变更强制 ADR，迁移 dry-run 报告已留存；日志含 `publish_id` + `platform_post_id`，且无令牌与正文泄漏
- [ ] §8.1 的 10 条告警全部上线并各通过一次注入校验；Metrics 标签不含租户/账号维度；抽样 10 个任务追踪无断链；三条 SLO 看板可用
- [ ] 压测场景 S1–S6 完成，三件必验事项全部通过，报告已替换本文 (target) 引用
- [ ] 四个 Runbook 各完成一次演练并留存记录

## 13. 关联文档

| 文档 | 关系 | 依赖/供给内容 |
| --- | --- | --- |
| DOC-03 系统架构设计 | 上游 | 四类扩缩容域划分与服务边界，本文据此确定部署单元 |
| DOC-08 数据架构与存储设计 | 上游 | RLS 策略、Outbox 表结构、令牌持久化顺序；本文据此设计 A6/A7 告警与并发刷新压测 |
| DOC-09 平台适配器与配额治理 | 交叉 | 配额注册表与 `classify_error` 分类，本文重试策略表必须与其一致 |
| DOC-07 API 路由规范 | 交叉 | 契约测试基线与 SLO-2 的路由清单 |
| DOC-12 迭代路线图与验收门禁 | 下游 | 本文的 SLO、告警与压测结论作为上线门禁的判定依据 |
| DOC-13 工程规范 | 下游 | 本文门禁要求转化为 CI 检查项与代码规范 |
| DOC-B 架构决策记录 | 下游 | SLO 阈值、伸缩策略、破坏性迁移变更登记 ADR |

---

## 文档追溯信息

| 属性     | 值                                                    |
| -------- | ----------------------------------------------------- |
| 文档版本 | v1.0.0                                                |
| 创建日期 | 2026-11-23                                            |
| 更新日期 | 2026-12-01                                            |
| 文档状态 | stable                                                |
| 维护团队 | YanYuCloudCube Team                                   |
| 关联文档 | DOC-03、DOC-07、DOC-08、DOC-09、DOC-12、DOC-13、DOC-B |

---

<div align="center">

> 「**_YanYuCloudCube_**」言启象限 | 语枢未来
> 「**_Words Initiate Quadrants, Language Serves as Core for the Future_**」
> 「**_All things converge in cloud pivot; Deep stacks ignite a new era of intelligence_**」

**© 2025-2026 YYC³ Team. All Rights Reserved.**

</div>