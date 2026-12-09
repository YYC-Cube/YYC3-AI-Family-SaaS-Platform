#!/usr/bin/env node
/**
 * 极简迁移执行器（docs/01-架构/08-data-architecture.md §9）。
 * 约定：db/migrations/*.sql 按文件名顺序执行，已执行记录写入 _migrations（重复执行安全）。
 * 通过 prisma db execute --schema prisma/schema.prisma 执行，连接串来自 DATABASE_URL。
 */
import { execSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const url = process.env.MIGRATE_DATABASE_URL ?? process.env.DATABASE_URL;
if (!url) {
  console.error("缺少 DATABASE_URL（或 MIGRATE_DATABASE_URL）");
  process.exit(1);
}

const dir = path.resolve("db/migrations");
const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
if (files.length === 0) {
  console.error("db/migrations 下没有 .sql 文件");
  process.exit(1);
}

function runSql(sql) {
  return execSync("pnpm exec prisma db execute --schema prisma/schema.prisma --stdin", {
    input: sql,
    stdio: ["pipe", "pipe", "pipe"],
    env: { ...process.env, DATABASE_URL: url },
    encoding: "utf8"
  });
}

runSql("CREATE TABLE IF NOT EXISTS _migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());");
console.log("migrate: _migrations ready");

for (const f of files) {
  const sql = readFileSync(path.join(dir, f), "utf8");
  process.stdout.write("applying " + f + " ... ");
  try {
    runSql(sql);
    runSql("INSERT INTO _migrations (name) VALUES ('" + f.replace(/'/g, "''") + "') ON CONFLICT DO NOTHING;");
    console.log("ok");
  } catch (e) {
    const msg = String(e.stderr ?? e.message ?? e);
    if (/already exists/i.test(msg)) {
      console.log("skipped (objects already exist)");
      continue;
    }
    console.log("FAILED");
    console.error(msg.slice(0, 1200));
    process.exit(1);
  }
}
console.log("migrate: done");
