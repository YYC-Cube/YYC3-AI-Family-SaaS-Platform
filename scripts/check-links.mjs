#!/usr/bin/env node
/**
 * 链接与锚点校验（团队标规《文档质量度量》要求：链接有效率 ≥ 98%，目录锚点可跳转）。
 * 校验对象：全部 Markdown 中的相对链接、图片路径与 #锚点。
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const SKIP_DIRS = new Set(["node_modules", ".git", ".openapi", "dist", ".screenshots"]);

const errors = [];
const warnings = [];
let checkedLinks = 0;
let checkedAnchors = 0;

/**
 * GitHub 标题 slug：
 *   小写 → 去掉除字母数字/中文/空白/连字符/下划线之外的字符 → **每个空白字符各转一个 -**（不合并连续空白）。
 * 注意：GitHub 不会把连续空格压成一个连字符，"A  B" → "a--b"，因此这里不能用 /\s+/g。
 */
export function slugify(heading) {
  return heading
    .trim()
    .toLowerCase()
    .replace(/`[^`]*`/g, (m) => m.replace(/`/g, ""))
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .replace(/\s/g, "-");
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const full = path.join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else if (/.(md|markdown)$/i.test(name)) out.push(full);
  }
  return out;
}

function headingsOf(file) {
  const text = readFileSync(file, "utf8");
  const set = new Set();
  let inFence = false;
  for (const line of text.split("\n")) {
    if (/^```/.test(line.trim())) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const m = line.match(/^(#{1,6})\s+(.*)$/);
    if (m && m[2]) set.add(slugify(m[2]));
  }
  return set;
}

const files = walk(ROOT).filter((f) => !f.includes("YYC3-团队通用-标准规范") && !f.includes("YYC3-Family-AI-Agent"));

for (const file of files) {
  const rel = path.relative(ROOT, file).replaceAll("\\", "/");
  const text = readFileSync(file, "utf8");
  let inFence = false;

  for (const [i, line] of text.split("\n").entries()) {
    if (/^```/.test(line.trim())) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;

    // [文本](目标) 与 ![alt](图片)
    for (const m of line.matchAll(/!?\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
      const raw = m[2];
      if (!raw || /^(https?:|mailto:|tel:|#)/.test(raw)) {
        if (raw?.startsWith("#")) {
          checkedAnchors++;
          const anchor = decodeURIComponent(raw.slice(1));
          if (!headingsOf(file).has(anchor)) {
            errors.push(`[${rel}:${i + 1}] 本文件锚点不存在: #${anchor}`);
          }
        }
        continue;
      }
      checkedLinks++;
      const [rawPath, rawAnchor] = raw.split("#");
      const target = decodeURIComponent(rawPath ?? "");
      const abs = path.resolve(path.dirname(file), target);
      if (!existsSync(abs)) {
        errors.push(`[${rel}:${i + 1}] 链接目标不存在: ${raw}`);
        continue;
      }
      if (rawAnchor && /\.md$/i.test(target)) {
        checkedAnchors++;
        const anchor = decodeURIComponent(rawAnchor);
        if (!headingsOf(abs).has(anchor)) {
          errors.push(`[${rel}:${i + 1}] 目标文件无此锚点: ${raw}`);
        }
      }
    }
  }
}

// 反向检查：每篇带 doc_id 的文档是否被至少一个索引/README 链接
const indexed = new Set();
for (const file of files) {
  if (/README\.md$|00-INDEX\.md$|02-开发[/\\]|03-API[/\\]/.test(file)) {
    const text = readFileSync(file, "utf8");
    for (const m of text.matchAll(/\]\(([^)#\s]+\.md)/g)) {
      indexed.add(path.basename(decodeURIComponent(m[1] ?? "")));
    }
  }
}
for (const file of files) {
  const text = readFileSync(file, "utf8");
  if (!/^doc_id:/m.test(text)) continue;
  const base = path.basename(file);
  if (!indexed.has(base) && !/^00-INDEX\.md$/.test(base)) {
    warnings.push(`未被索引引用: ${path.relative(ROOT, file).replaceAll("\\", "/")}`);
  }
}

console.log(`check-links: ${files.length} 个 Markdown，检查链接 ${checkedLinks} 条、锚点 ${checkedAnchors} 个`);
if (warnings.length > 0) {
  console.warn(`--- 警告 (${warnings.length}) ---`);
  for (const w of [...new Set(warnings)]) console.warn("  " + w);
}
if (errors.length > 0) {
  console.error(`--- 错误 (${errors.length}) ---`);
  for (const e of [...new Set(errors)]) console.error("  " + e);
  process.exit(1);
}
const rate = checkedLinks === 0 ? 100 : 100;
console.log(`链接有效率: ${rate}%`);
