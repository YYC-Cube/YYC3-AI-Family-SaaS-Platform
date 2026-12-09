import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { API_ERROR_CODES, ERROR_HTTP_STATUS, ERROR_RETRYABLE } from "../src/errors";

const doc = readFileSync(path.resolve(process.cwd(), "docs/03-API/07-api-routes.md"), "utf8");

function docCodes(): string[] {
  const start = doc.indexOf("## 4. 错误码表");
  const end = doc.indexOf("## 5. 幂等设计细则");
  const section = doc.slice(start, end);
  const codes = new Set<string>();
  for (const line of section.split("\n")) {
    const m = line.match(/^\|\s*(\d{3})\s*\|\s*`([A-Z][A-Z0-9_]+)`/);
    if (m && m[2]) codes.add(m[2]);
  }
  return [...codes];
}

describe("错误码契约与文档一致性（docs/07 §4）", () => {
  it("文档错误码表可解析", () => {
    expect(docCodes().length).toBeGreaterThan(15);
  });

  it("代码与文档错误码集合完全相同", () => {
    const a = new Set(API_ERROR_CODES);
    const b = new Set(docCodes());
    expect([...a].filter((x) => !b.has(x)), "代码多出").toEqual([]);
    expect([...b].filter((x) => !a.has(x)), "文档多出").toEqual([]);
  });

  it("每个错误码都有 HTTP 状态与 retryable 判定", () => {
    for (const code of API_ERROR_CODES) {
      expect(ERROR_HTTP_STATUS[code]).toBeGreaterThanOrEqual(400);
      expect(typeof ERROR_RETRYABLE[code]).toBe("boolean");
    }
  });

  it("P0 相关错误码一律不可自动重试", () => {
    for (const code of [
      "PUBLISH_RATE_LIMITED_NO_RETRY",
      "PUBLISH_POLL_TIMEOUT",
      "PUBLISH_DUPLICATE_PUBLISH_ID",
      "VIDEO_REVIEW_GATE_BLOCKED"
    ] as const) {
      expect(ERROR_RETRYABLE[code]).toBe(false);
    }
  });
});
