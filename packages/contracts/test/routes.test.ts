import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ROUTES, isInternalPath } from "../src/routes";

const docPath = path.resolve(process.cwd(), "docs/03-API/07-api-routes.md");
const doc = readFileSync(docPath, "utf8");

function docRoutes(): Array<{ method: string; path: string }> {
  const start = doc.indexOf("## 2. 路由总表");
  const end = doc.indexOf("## 3. 关键接口契约样例");
  const section = doc.slice(start, end);
  const out: Array<{ method: string; path: string }> = [];
  for (const line of section.split("\n")) {
    if (!line.startsWith("|")) continue;
    const m = line.match(/^\|\s*(GET|POST|PATCH|PUT|DELETE)\s*\|\s*`([^`]+)`/);
    if (m && m[1] && m[2]) out.push({ method: m[1], path: m[2].trim() });
  }
  return out;
}

describe("路由契约与文档一致性（docs/07 §2）", () => {
  it("文档可解析出路由表", () => {
    expect(docRoutes().length).toBeGreaterThan(50);
  });

  it("代码 ROUTES 与文档路由表逐条一致（不多、不少）", () => {
    const a = new Set(ROUTES.map((r) => `${r.method} ${r.path}`));
    const b = new Set(docRoutes().map((r) => `${r.method} ${r.path}`));
    const onlyCode = [...a].filter((x) => !b.has(x));
    const onlyDoc = [...b].filter((x) => !a.has(x));
    expect(onlyCode, `仅代码中存在: ${onlyCode.join(", ")}`).toEqual([]);
    expect(onlyDoc, `仅文档中存在: ${onlyDoc.join(", ")}`).toEqual([]);
  });

  it("method+path 唯一", () => {
    const keys = ROUTES.map((r) => `${r.method} ${r.path}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("所有路径以 /api/v1/ 开头", () => {
    for (const r of ROUTES) expect(r.path.startsWith("/api/v1/")).toBe(true);
  });

  it("/internal/* 一律标记 internal，且辅助函数一致", () => {
    for (const r of ROUTES) {
      expect(isInternalPath(r.path)).toBe(r.internal);
    }
  });

  it("写操作（非 GET）必须要求幂等键或明确声明不需要", () => {
    const writes = ROUTES.filter((r) => r.method !== "GET");
    expect(writes.every((r) => typeof r.idempotent === "boolean")).toBe(true);
    const authWrites = writes.filter((r) => r.authenticated && r.tag !== "internal" && r.tag !== "webhooks");
    expect(authWrites.every((r) => r.idempotent)).toBe(true);
  });
});
