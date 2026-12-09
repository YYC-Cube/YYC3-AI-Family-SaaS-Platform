<div align="center">

# 贡献指南 · YYC³ AI Family Agent

> **_YanYuCloudCube_** · _言启象限 | 语枢未来_
> _Words Initiate Quadrants, Language Serves as Core for Future_

</div>

---

本文件是 GitHub 识别入口，**完整流程见 [docs/08-贡献/01-贡献指南.md](docs/08-贡献/01-贡献指南.md)**。

## 快速四条

1. **先改文档再改代码**：新增字段 / 路由 / 依赖必须先在 L1/L2 文档补决策，再动实现。
2. **提交信息**遵循 [Conventional Commits](https://www.conventionalcommits.org/)：`feat:` `fix:` `docs:` `refactor:` `test:` `chore:`。
3. **PR 必须六道门禁全绿**：

   ```bash
   pnpm typecheck && pnpm lint && pnpm test && pnpm openapi:build && pnpm verify:tenant
   node scripts/check-docs.mjs
   ```

4. **破坏性变更**（改路由语义 / 改表结构 / 改状态机跃迁）必须在 [DOC-B](docs/10-附录/appendix-b-adr.md) 登记 ADR。

## 目录级规则

| 改动位置 | 额外要求 |
| --- | --- |
| `packages/contracts` | 必须同步更新 [DOC-07](docs/03-API/07-api-routes.md)，契约测试会比对文档表格 |
| `packages/publish-core` | 状态机跃迁表改动必须同步 [DOC-06 §2.3](docs/02-开发/06-functional-chain.md) |
| `apps/*` | 不得跨 app 互相 import（R1 会阻断） |
| `docs/*` | 遵循 [文档模版](docs/10-附录/03-文档模版.md)，三条文档门禁全绿 |

## 行为与安全

- 参与本项目即表示遵守 [行为准则](docs/08-贡献/02-行为准则.md)。
- 安全问题请勿公开提 issue，见 [安全政策](docs/07-安全/01-安全政策.md)。

---

<div align="center">

> 「**_YanYuCloudCube_**」言启象限 | 语枢未来
> 「**_Words Initiate Quadrants, Language Serves as Core for the Future_**」
> 「**_All things converge in cloud pivot; Deep stacks ignite a new era of intelligence_**」

**© 2025-2026 YYC³ Team. All Rights Reserved.** · <a href="mailto:admin@yanyucloud.com">admin@yanyucloud.com</a>

</div>
