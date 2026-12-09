import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const DOCS = path.resolve("docs");

/** 旧文件名 → 新相对路径（相对 docs/） */
const MAP = {
  "00-INDEX.md": "00-总览/00-INDEX.md",
  "01-overview.md": "00-总览/01-overview.md",
  "02-prd.md": "00-总览/02-prd.md",
  "12-roadmap-acceptance.md": "00-总览/12-roadmap-acceptance.md",
  "03-architecture.md": "01-架构/03-architecture.md",
  "04-tech-stack.md": "01-架构/04-tech-stack.md",
  "05-oss-benchmark.md": "01-架构/05-oss-benchmark.md",
  "08-data-architecture.md": "01-架构/08-data-architecture.md",
  "09-platform-adapter.md": "01-架构/09-platform-adapter.md",
  "10-ai-orchestration.md": "01-架构/10-ai-orchestration.md",
  "06-functional-chain.md": "02-开发/06-functional-chain.md",
  "13-engineering-standards.md": "02-开发/13-engineering-standards.md",
  "07-api-routes.md": "03-API/07-api-routes.md",
  "14-traceability-closure.md": "04-测试/14-traceability-closure.md",
  "11-devops-observability.md": "06-运维/11-devops-observability.md",
  "appendix-a-glossary.md": "10-附录/appendix-a-glossary.md",
  "appendix-b-adr.md": "10-附录/appendix-b-adr.md",
  "YYC3-AI-Family-Agent-智能营销SaaS平台开发指导书.md": "10-附录/01-源文档-开发指导书.md"
};

const byBase = new Map(Object.entries(MAP).map(([o, n]) => [o, n]));

function mkdirp(p) {
  if (!existsSync(p)) mkdirSync(p, { recursive: true });
}

// 1) 建目录并移动
for (const target of Object.values(MAP)) mkdirp(path.dirname(path.join(DOCS, target)));
for (const [oldName, newRel] of Object.entries(MAP)) {
  const from = path.join(DOCS, oldName);
  const to = path.join(DOCS, newRel);
  if (existsSync(from)) {
    renameSync(from, to);
    console.log("moved:", oldName, "->", newRel);
  }
}

// 2) audit/ 归入附录
const auditFrom = path.join(DOCS, "audit");
const auditTo = path.join(DOCS, "10-附录/audit");
if (existsSync(auditFrom)) {
  mkdirp(path.dirname(auditTo));
  renameSync(auditFrom, auditTo);
  console.log("moved: audit/ -> 10-附录/audit/");
}

// 3) 重写所有已移动文档中的相对 .md 链接
const allMd = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (name === "node_modules") continue;
    const st = statSync(full);
    if (st.isDirectory()) walk(full);
    else if (name.endsWith(".md")) allMd.push(full);
  }
}
walk(DOCS);

let rewritten = 0;
for (const file of allMd) {
  const relDir = path.relative(DOCS, path.dirname(file));
  let text = readFileSync(file, "utf8");
  const before = text;
  text = text.replace(/\]\((?:(\.\.\/)+)?([A-Za-z0-9_\-\u4e00-\u9fa5\u3000-\u303f\uff00-\uffef.]+)\.md(#[^)]*)?\)/g, (m, dots, base, anchor) => {
    const baseName = base + ".md";
    const targetRel = byBase.get(baseName);
    if (!targetRel) return m;
    // 计算从当前文档目录到目标文档的相对路径
    let rel = path.relative(relDir, targetRel).replaceAll("\\", "/");
    if (!rel.startsWith(".")) rel = "./" + rel;
    return "](" + rel + (anchor ?? "") + ")";
  });
  // 根级/绝对形式的 docs/xx.md
  text = text.replace(/docs\/([A-Za-z0-9_\-]+\.md)/g, (m, base) => {
    const t = byBase.get(base);
    return t ? "docs/" + t : m;
  });
  if (text !== before) {
    writeFileSync(file, text, "utf8");
    rewritten++;
  }
}
console.log("rewritten files:", rewritten, "scanned:", allMd.length);
