#!/usr/bin/env node
/**
 * 文档门禁（Node 版，替代 check-docs.ps1 + check-refs.ps1，解除 Windows 依赖）。
 *
 * 两个子命令：
 *   node scripts/check-docs.mjs            结构完整性（frontmatter / 围栏 / 章号 / 占位符 / 必备章节 / DOC 引用）
 *   node scripts/check-docs.mjs --refs     交叉引用审核（章节 / 路由 / 错误码 / 表名）+ 写出 audit 报告
 *   node scripts/check-docs.mjs --all      两者都跑（默认）
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const DOCS = path.join(ROOT, "docs");
const EXCLUDE = [/YYC3-团队通用-标准规范/, /YYC3-Family-AI-Agent/, /01-源文档/, /[\\/]audit[\\/]/];
const args = new Set(process.argv.slice(2));
const REFS_ONLY = args.has("--refs");
const STRUCT_ONLY = args.has("--struct");

const errors = [];
const warnings = [];

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules") continue;
    const full = path.join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else if (name.endsWith(".md")) out.push(full);
  }
  return out;
}

const files = walk(DOCS).filter((f) => !EXCLUDE.some((re) => re.test(f)));
if (files.length === 0) {
  console.error("docs 下没有可校验的 markdown");
  process.exit(1);
}

const rel = (f) => path.relative(ROOT, f).replaceAll("\\", "/");
const textOf = new Map();
for (const f of files) textOf.set(f, readFileSync(f, "utf8"));

// ------------------------------------------------------------------ 结构完整性
const REQUIRED = ["doc_id", "title", "version", "status", "owner", "upstream", "downstream", "updated", "language", "tags"];
const idMap = new Map();

for (const f of files) {
  const name = rel(f);
  const lines = textOf.get(f).split("\n");

  if (lines[0]?.trim() !== "---") {
    errors.push("[" + name + "] 缺少 frontmatter 起始 ---");
    continue;
  }
  let end = -1;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].trim() === "---") {
      end = i;
      break;
    }
  }
  if (end < 0) {
    errors.push("[" + name + "] frontmatter 未闭合");
    continue;
  }
  const fm = {};
  for (let i = 1; i < end; i++) {
    const m = lines[i].match(/^([a-z_]+):\s*(.*)$/);
    if (m) fm[m[1]] = m[2].trim();
  }
  for (const k of REQUIRED) {
    if (!fm[k]) errors.push("[" + name + "] frontmatter 缺少字段: " + k);
  }
  if (fm.doc_id) idMap.set(fm.doc_id, name);

  let fences = 0;
  for (const l of lines) if (l.startsWith("```")) fences++;
  if (fences % 2 !== 0) errors.push("[" + name + "] 代码围栏数为奇数(" + fences + ")，存在未闭合代码块");

  const nums = [];
  for (const l of lines) {
    const m = l.match(/^## (\d+)\./);
    if (m) nums.push(Number(m[1]));
  }
  for (let i = 1; i < nums.length; i++) {
    if (nums[i] !== nums[i - 1] + 1) warnings.push("[" + name + "] 二级章号不连续: " + nums[i - 1] + " -> " + nums[i]);
  }

  lines.forEach((l, i) => {
    if (/(TBD|TODO|FIXME|待补充)/.test(l)) warnings.push("[" + name + "]:" + (i + 1) + " 残留占位符");
  });

  if (!lines.some((l) => /^## .*验收清单/.test(l))) warnings.push("[" + name + "] 缺少『验收清单』章节");
  if (!lines.some((l) => /^## .*关联文档/.test(l))) warnings.push("[" + name + "] 缺少『关联文档』章节");
}

// DOC-XX 引用必须能解析。
// 只校验"形如真实编号"的 token：DOC-00..14 / DOC-A/B / DOC-DEV01 / DOC-API01 / DOC-TPL 等；
// DOC-XX、DOC-DEVxx 这类模版占位符不参与校验（否则每次新增编号规则都要改脚本）。
const REAL_ID = [
  /^DOC-(\d{2}|[AB])$/,
  /^DOC-(DEV|API|TEST|DEP|SEC|CON|CHG)\d{2}$/,
  /^DOC-(TPL|SRC|HANDOFF|DEFER|HOME)$/
];
const allText = [...textOf.values()].join("\n");
for (const m of allText.matchAll(/DOC-[A-Z0-9]+/g)) {
  const token = m[0];
  if (!REAL_ID.some((re) => re.test(token))) continue;
  if (!idMap.has(token)) errors.push("引用了不存在的文档: " + token);
}

function report(struct, refs) {
  if (struct) {
    console.log("扫描文档: " + files.length + " 篇");
    console.log("doc_id 注册: " + idMap.size + " 个");
  }
  if (warnings.length) {
    console.log("");
    console.log("--- 警告 (" + warnings.length + ") ---");
    for (const w of [...new Set(warnings)]) console.log("  " + w);
  }
  if (errors.length) {
    console.log("");
    console.log("--- 错误 (" + errors.length + ") ---");
    for (const e of [...new Set(errors)]) console.log("  " + e);
    process.exit(1);
  }
  if (struct) console.log("\n文档集一致性检查通过。");
  void refs;
}

// ------------------------------------------------------------------ 交叉引用
function sectionNumbers(text) {
  const set = new Set();
  for (const line of text.split("\n")) {
    let m;
    if ((m = line.match(/^## (\d+)\./))) set.add(m[1]);
    else if ((m = line.match(/^### (\d+\.\d+)/))) set.add(m[1]);
    else if ((m = line.match(/^#### (\d+\.\d+\.\d+)/))) set.add(m[1]);
  }
  return set;
}

const secMap = new Map();
for (const f of files) secMap.set(f, sectionNumbers(textOf.get(f)));
const byId = new Map();
for (const [id, name] of idMap) byId.set(id, files.find((f) => rel(f) === name));

function refsAudit() {
  const out = [];
  const push = (s) => out.push(s);
  push("# 文档集交叉引用审核报告");
  push("");
  push("生成时间：" + new Date().toISOString().slice(0, 16).replace("T", " ") + "；扫描文档：" + files.length + " 篇");
  push("");

  // §1 章节引用
  let secTotal = 0;
  let secOk = 0;
  const badSec = [];
  for (const f of files) {
    for (const m of textOf.get(f).matchAll(/DOC-(?:[0-9]{2}|[AB]) ?§ ?([0-9]+(?:\.[0-9]+){0,2})/g)) {
      secTotal++;
      const id = m[0].match(/DOC-[0-9AB]+/)[0];
      const target = byId.get(id);
      if (!target) {
        badSec.push(rel(f) + " | " + m[0] + " | 文档不存在");
        continue;
      }
      if (secMap.get(target).has(m[1])) secOk++;
      else badSec.push(rel(f) + " | " + m[0] + " | " + rel(target) + " 无此章节");
    }
  }
  push("## 1. DOC-XX 章节引用校验");
  push("");
  push("- 章节引用总数 **" + secTotal + "**，可解析 **" + secOk + "**，不可解析 **" + badSec.length + "**");
  push("");
  if (badSec.length) {
    push("| 出处 | 引用 | 问题 |");
    push("| --- | --- | --- |");
    for (const b of badSec) {
      const p = b.split(" | ");
      push("| " + p[0] + " | " + p[1] + " | " + p[2] + " |");
    }
    push("");
  }

  const apiDoc = files.find((f) => /07-api-routes\.md$/.test(f));
  const apiText = apiDoc ? textOf.get(apiDoc) : "";

  // §2 路由
  const routes = new Set([...apiText.matchAll(/\/api\/v1\/[A-Za-z0-9_{}:/.\-]+/g)].map((m) => m[0].replace(/\/$/, "")));
  const badRoute = [];
  let routeTotal = 0;
  for (const f of files) {
    if (f === apiDoc) continue;
    for (const m of textOf.get(f).matchAll(/\/api\/v1\/[A-Za-z0-9_\-]+\/[A-Za-z0-9_\-]+/g)) {
      routeTotal++;
      const r = m[0];
      let hit = false;
      for (const d of routes) {
        if (d.includes(r) || r.includes(d)) {
          hit = true;
          break;
        }
      }
      if (!hit) badRoute.push(rel(f) + " -> " + r);
    }
  }
  push("## 2. API 路由引用校验");
  push("");
  push("- DOC-07 路由片段 **" + routes.size + "** 个；其他文档引用 **" + routeTotal + "** 次；未匹配 **" + new Set(badRoute).size + "** 个");
  push("");
  for (const b of [...new Set(badRoute)]) push("- " + b);
  if (badRoute.length) push("");

  // §3 错误码
  const codes = new Set([...apiText.matchAll(/[A-Z][A-Z0-9]+(?:_[A-Z0-9]+){1,4}/g)].map((m) => m[0]));
  const allowIdent = new Set([
    "SEND_TO_USER_INBOX", "PROCESSING", "PUBLISH_COMPLETE", "PUBLIC_TO_EVERYONE", "FOLLOWER_OF_CREATOR",
    "GPU_IDLE_EVICT_MINUTES", "APP_KMS_KEY_ID", "MIN_REPLICA_COUNT", "POLL_ATTEMPTS_MAX", "ERR_PNPM_RECURSIVE_RUN_FIRST"
  ]);
  const codeIdents = new Set();
  for (const dir of ["packages", "apps", "scripts"]) {
    const base = path.join(ROOT, dir);
    if (!existsSync(base)) continue;
    for (const f of walkSrc(base)) {
      for (const m of readFileSync(f, "utf8").matchAll(/[A-Z][A-Z0-9_]{2,}/g)) codeIdents.add(m[0]);
    }
  }
  const badCode = [];
  let codeTotal = 0;
  for (const f of files) {
    if (f === apiDoc) continue;
    for (const m of textOf.get(f).matchAll(/[A-Z][A-Z0-9]+(?:_[A-Z0-9]+){2,4}/g)) {
      const c = m[0];
      if (allowIdent.has(c) || codeIdents.has(c)) continue;
      codeTotal++;
      if (!codes.has(c)) badCode.push(rel(f) + " -> " + c);
    }
  }
  push("## 3. 错误码 / 大写标识校验");
  push("");
  push("- DOC-07 大写标识 **" + codes.size + "** 个；其他文档使用多段大写标识 **" + codeTotal + "** 次；未收录 **" + new Set(badCode).size + "** 个");
  push("");
  for (const b of [...new Set(badCode)]) push("- " + b);
  if (badCode.length) push("");

  // §4 表名
  const dataDoc = files.find((f) => /08-data-architecture\.md$/.test(f));
  const dataText = dataDoc ? textOf.get(dataDoc) : "";
  const identRe = /`([a-z][a-z0-9_]{3,40})`/g;
  const inData = new Set([...dataText.matchAll(identRe)].map((m) => m[1]));
  const allowField = new Set([
    "poll_status", "privacy_level_options", "asset_review_status", "side_effects", "error_class",
    "lead_status", "task_ids", "work_metrics", "check_publish_transition", "classify_error",
    "init_publish", "fetch_metrics", "fetch_comments", "refresh_token", "access_token", "node_modules",
    // 上游业务线表名（不是本仓库表）与 Redis 键（不是表）
    "content_events", "publish_lock"
  ]);
  const badTbl = [];
  for (const f of files) {
    if (f === dataDoc) continue;
    for (const m of textOf.get(f).matchAll(identRe)) {
      const n = m[1];
      if (!n.includes("_")) continue;
      if (allowField.has(n)) continue;
      if (/(_seconds|_ms|_ratio|_total|_bytes|_count)$/.test(n)) continue;
      if (!/(_raw|_daily|_signals|_events|_registry|_ledger|_jobs|_tasks|_members|_accounts|_bases|_chunks|_audit|_logs?|_metrics|_locks?|s)$/.test(n)) continue;
      if (!inData.has(n)) badTbl.push(rel(f) + " -> " + n);
    }
  }
  push("## 4. 数据表/列名引用校验");
  push("");
  push("- DOC-08 中出现标识 **" + inData.size + "** 个；其他文档使用但未出现（疑似漏登记表名）**" + new Set(badTbl).size + "** 个");
  push("");
  for (const b of [...new Set(badTbl)]) push("- " + b);

  const outPath = path.join(DOCS, "10-附录", "audit", "refs-report.md");
  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, out.join("\n") + "\n", "utf8");
  console.log("report: " + rel(outPath) + " (" + out.length + " lines)");
}

function walkSrc(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules") continue;
    const full = path.join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walkSrc(full, out);
    else if (/\.(ts|mjs|yml)$/.test(name)) out.push(full);
  }
  return out;
}

if (REFS_ONLY) refsAudit();
else if (STRUCT_ONLY) report(true, false);
else {
  refsAudit();
  report(true, true);
}
