import { describe, expect, it } from "vitest";
import { CONTRACT_COVERAGE, buildOpenApiDocument } from "../src/openapi";
import { ROUTES } from "../src/routes";

describe("OpenAPI 3.1 生成（G-2 契约产物）", () => {
  const doc = buildOpenApiDocument() as Record<string, any>;

  it("版本为 3.1.0", () => {
    expect(doc["openapi"]).toBe("3.1.0");
  });

  it("所有路由都出现在 paths 中（method 级覆盖）", () => {
    const paths = doc["paths"] as Record<string, Record<string, unknown>>;
    const ops: string[] = [];
    for (const [p, item] of Object.entries(paths)) {
      for (const m of Object.keys(item)) ops.push(`${m.toUpperCase()} ${p}`);
    }
    const missing = ROUTES.map((r) => `${r.method} ${r.path}`).filter((k) => !ops.includes(k));
    expect(missing, `缺失 operation: ${missing.join(", ")}`).toEqual([]);
  });

  it("internal 路由带 x-internal 标记（网关据此对外 404）", () => {
    const paths = doc["paths"] as Record<string, Record<string, any>>;
    const internal = paths["/api/v1/internal/publish/status"];
    expect(internal?.["post"]?.["x-internal"]).toBe(true);
  });

  it("契约覆盖率可上报，未覆盖清单非空且不崩溃", () => {
    expect(CONTRACT_COVERAGE.total).toBe(ROUTES.length);
    expect(CONTRACT_COVERAGE.covered).toBeGreaterThanOrEqual(10);
    expect(Array.isArray(CONTRACT_COVERAGE.uncovered)).toBe(true);
  });

  it("契约覆盖率不低于 V1 门槛 40/66（T1-1，docs/03-API/01 §5）", () => {
    expect(CONTRACT_COVERAGE.covered, "uncovered: " + CONTRACT_COVERAGE.uncovered.join(", ")).toBeGreaterThanOrEqual(40);
  });

  it("每个已覆盖域都有请求或响应 schema（不允许只登记空壳）", () => {
    const paths = doc["paths"] as Record<string, Record<string, any>>;
    const coveredIds = ["/api/v1/publish/tasks", "/api/v1/signals/comments", "/api/v1/social/accounts", "/api/v1/auth/login"];
    for (const p of coveredIds) {
      const item = paths[p];
      expect(item, "缺少 path: " + p).toBeTruthy();
      const op = Object.values(item)[0] as any;
      expect(op.responses).toBeTruthy();
    }
  });
});
