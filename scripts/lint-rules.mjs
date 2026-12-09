#!/usr/bin/env node
/**
 * 架构依赖规则校验（docs/04-tech-stack.md §3.2 的 5 条铁律中可自动化的 3 条）。
 * 不引入 ESLint，避免为"规则"本身增加依赖；规则引擎足够简单时，脚本比配置更可信。
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const SCAN = ["apps", "packages"].map((d) => path.join(ROOT, d));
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

const files = SCAN.flatMap(walk);

for (const file of files) {
  const rel = path.relative(ROOT, file).replaceAll("\\", "/");
  const src = readFileSync(file, "utf8");
  const isApp = rel.startsWith("apps/");
  const isPkg = rel.startsWith("packages/");
  const appName = isApp ? rel.split("/")[1] : null;

  for (const m of src.matchAll(/from\s+["']([^"']+)["']/g)) {
    const spec = m[1];

    // 规则 1：apps/* 不得互相 import
    if (isApp) {
      const crossApp = spec.match(/(?:\.\.\/)+\.\.\/apps\/([a-z-]+)\/|apps\/([a-z-]+)\/src/);
      if (crossApp) {
        const target = crossApp[1] ?? crossApp[2];
        if (target && target !== appName && !spec.startsWith("../../workers")) {
          if (target !== appName) violations.push(`[R1] ${rel}: apps 之间禁止互相 import -> ${spec}`);
        }
      }
    }

    // 规则 2：packages/* 不得依赖 apps/*
    if (isPkg && (spec.includes("/apps/") || spec.startsWith("apps/"))) {
      violations.push(`[R2] ${rel}: packages 禁止依赖 apps -> ${spec}`);
    }
  }

  // 规则 3：packages 内禁止直读 process.env（配置必须注入）
  if (isPkg && /process\.env/.test(src)) {
    violations.push(`[R3] ${rel}: packages 内禁止直读 process.env`);
  }
}

if (violations.length > 0) {
  console.error("架构依赖规则违规：");
  for (const v of violations) console.error("  " + v);
  process.exit(1);
}
console.log(`lint-rules: ${files.length} 个文件通过（R1 apps 互引 / R2 packages→apps / R3 process.env）`);
