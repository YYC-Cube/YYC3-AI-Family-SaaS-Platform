<div align="center">

# 安全政策 · YYC³ AI Family Agent

> **_YanYuCloudCube_** · _言启象限 | 语枢未来_
> _Words Initiate Quadrants, Language Serves as Core for Future_

</div>

---

本文件是 GitHub 识别入口，**完整政策见 [docs/07-安全/01-安全政策.md](docs/07-安全/01-安全政策.md)**。

## 漏洞上报

**请勿**通过公开 issue、PR 或 Discussions 披露安全漏洞。

| 渠道 | 值 |
| --- | --- |
| 邮箱 | **admin@yanyucloud.com** |
| 主题前缀 | `[SECURITY]` |
| 首次响应 | 24 小时内 |
| 处置方案 | 48 小时内 |
| 公开披露 | 修复发布后，经双方同意 |

上报内容请包含：受影响版本、复现步骤、影响面评估、可选的修复建议。

## 适用范围

| 版本 | 状态 |
| --- | --- |
| v1.0.0（当前骨架期） | ✅ 接受上报 |

## 已在代码中落地的防线

| 防线 | 位置 | 校验方式 |
| --- | --- | --- |
| 可信租户上下文 HMAC 验签 | `packages/tenant-context` | 单测 + 网关集成 |
| `/internal/*` 网关强制 404 | `apps/gateway/src/context.ts` | `mustReturn404` 断言 |
| 仓储层显式 `tenantId` | `packages/publish-core/src/repo.ts` | `pnpm verify:tenant` V3 |
| 原生 SQL 必须设 RLS 会话变量 | 全仓扫描 | `pnpm verify:tenant` V1 |
| 架构依赖边界 | 全仓扫描 | `pnpm lint` R1–R3 |

## 尚未落地的能力（不提供虚假安全感）

Prisma + PostgreSQL RLS 的真实运行态、KMS 密钥托管、审计日志落库、依赖供应链签名（SLSA）。详见 [安全基线对接](docs/07-安全/02-安全基线对接.md) 的"当前状态"列。

---

<div align="center">

> 「**_YanYuCloudCube_**」言启象限 | 语枢未来
> 「**_Words Initiate Quadrants, Language Serves as Core for the Future_**」
> 「**_All things converge in cloud pivot; Deep stacks ignite a new era of intelligence_**」

**© 2025-2026 YYC³ Team. All Rights Reserved.** · <a href="mailto:admin@yanyucloud.com">admin@yanyucloud.com</a>

</div>
