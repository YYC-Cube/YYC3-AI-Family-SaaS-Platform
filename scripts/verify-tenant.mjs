#!/usr/bin/env node
/**
 * 租户隔离静态校验（docs/00-INDEX.md §3.1「无 tenant_id 的 INSERT 被拒绝」的代码侧门禁）。
 * V1 接入 Prisma 后本脚本继续有效：它看的是"有没有设置 RLS 会话变量"与"仓储签名是否带租户"。
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const violations = [];

function walk(dir) {
  const out = [];
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }
  for (const name of entries) {
    if (name === "node_modules" || name === "dist") continue;
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (name.endsWith(".ts") && !name.endsWith(".test.ts")) out.push(full);
  }
  return out;
}

const files = ["apps", "packages"].flatMap((d) => walk(path.join(ROOT, d)));

for (const file of files) {
  const rel = path.relative(ROOT, file).replaceAll("\\", "/");
  const src = readFileSync(file, "utf8");

  // V1：任何原生 SQL 执行前必须设置 RLS 会话变量
  if (/\$(queryRaw|executeRaw|queryRawUnsafe|executeRawUnsafe)\b/.test(src) && !/buildSetLocalSql|withTenantTx/.test(src)) {
    violations.push(`[V1] ${rel}: 使用了原生 SQL 但没有设置 app.tenant_id（RLS 会静默失效）`);
  }

  // V2：SQL 字面量中出现租户表却没有 tenant_id 过滤
  for (const m of src.matchAll(/(SELECT|UPDATE|DELETE)[^"'\n]{0,200}?FROM\s+([a-z_]+)/gi)) {
    const table = m[2] ?? "";
    const tenantScoped = /(publish_tasks|social_accounts|comments_raw|comment_signals|leads|knowledge_bases|knowledge_chunks|tenant_members|outbox_events|async_jobs|video_job_ledger)/.test(table);
    if (tenantScoped && !/tenant_id/.test(m[0])) {
      violations.push(`[V2] ${rel}: 查询 ${table} 缺少 tenant_id 过滤`);
    }
  }
}

// V3：仓储接口方法必须显式携带 tenantId（docs/08 §11.1）
const repoFile = path.join(ROOT, "packages/publish-core/src/repo.ts");
const repo = readFileSync(repoFile, "utf8");
const repoLines = repo.split("\n");
for (let i = 0; i < repoLines.length; i++) {
  const m = (repoLines[i] ?? "").match(/^\s{2}(\w+)\(([^)]*)\)/);
  if (!m) continue;
  const name = m[1] ?? "";
  const params = m[2] ?? "";
  if (name === "constructor" || name === "withTx") continue;
  // Auth bootstrap: resolves the tenant for a userId before a tenant context exists.
  if (name === "findTenantIdByUserId") continue;
  // 标注 @testonly 的调试辅助方法豁免（它们不参与业务查询）
  const isTestOnly = /@testonly/.test(repoLines[i - 1] ?? "");
  if (isTestOnly) continue;
  if (!/tenantId/.test(params)) {
    violations.push(`[V3] publish-core/repo.ts: 方法 ${name} 未显式携带 tenantId`);
  }
}

if (violations.length > 0) {
  console.error("租户隔离校验失败：");
  for (const v of violations) console.error("  " + v);
  process.exit(1);
}
console.log(`verify-tenant: ${files.length} 个文件通过（V1 原生 SQL 需设 tenant / V2 SQL 需带 tenant_id / V3 仓储签名带 tenantId）`);
