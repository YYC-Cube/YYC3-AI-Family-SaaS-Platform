import { describe, expect, it } from "vitest";
import { InMemoryAccountLock, InMemoryPublishRepository, StaticQuotaRegistry } from "@yyc3/publish-core";
import { CreatePublishTaskResponseSchema } from "@yyc3/contracts";
import type { TenantContext } from "@yyc3/tenant-context";
import { PublishService } from "../../apps/api/src/service";
import { buildApiServer } from "../../apps/api/src/server";

/**
 * HTTP 层闭环：验证响应体严格符合 docs/07 §3.1 的契约形状，
 * 且幂等重放对客户端完全透明（同体 + Header 标记）。
 */
const ctx: TenantContext = {
  tenantId: "11111111-1111-4111-8111-111111111111",
  userId: "u-http",
  roles: ["owner"],
  requestId: "req-http"
};

function buildApp() {
  const repo = new InMemoryPublishRepository();
  const service = new PublishService({
    repo,
    quota: new StaticQuotaRegistry(),
    lock: new InMemoryAccountLock()
  });
  return buildApiServer({ service, repo, internalSecret: "s", devTenantContext: ctx });
}

const body = {
  idempotency_key: "http-smoke-0001",
  content: { title: "t", hashtags: [], media: [{ media_id: "m1", type: "video" }] },
  targets: [{ account_id: "a1", platform: "youtube" }],
  schedule: { mode: "now", jitter_seconds: 0 }
};

describe("HTTP 契约形状（docs/07 §1.3、§3.1）", () => {
  it("202 + 统一包络，data 严格符合 CreatePublishTaskResponse", async () => {
    const app = buildApp();
    const res = await app.inject({ method: "POST", url: "/api/v1/publish/tasks", payload: body });
    expect(res.statusCode).toBe(202);

    const json = res.json();
    expect(json.code).toBe("OK");
    expect(Object.keys(json.data)).not.toContain("value");

    const parsed = CreatePublishTaskResponseSchema.safeParse(json.data);
    expect(parsed.success, JSON.stringify(parsed.error?.issues)).toBe(true);
    expect(json.data.quota_precheck[0].remaining_today).toBe(6);
  });

  it("幂等重放：响应体完全一致，且用 Header 标记 replayed", async () => {
    const app = buildApp();
    const first = await app.inject({ method: "POST", url: "/api/v1/publish/tasks", payload: body });
    const second = await app.inject({ method: "POST", url: "/api/v1/publish/tasks", payload: body });

    expect(second.body).toBe(first.body);
    expect(second.headers["x-idempotent-replay"]).toBe("true");
    expect(first.headers["x-idempotent-replay"]).toBe("false");
  });

  it("参数非法 → VALIDATION_FAILED/400，而不是 500", async () => {
    const app = buildApp();
    const res = await app.inject({ method: "POST", url: "/api/v1/publish/tasks", payload: { boom: true } });
    expect(res.statusCode).toBe(400);
    expect(res.json().code).toBe("VALIDATION_FAILED");
  });

  it("伪造的内部租户上下文 → 401（验签失败不得冒泡成 500）", async () => {
    const app = buildApp();
    const res = await app.inject({
      method: "GET",
      url: "/api/v1/publish/quota",
      headers: { "x-tenant-context": "ZmFrZQ", "x-tenant-signature": "ZmFrZQ" }
    });
    expect(res.statusCode).toBe(401);
    expect(res.json().code).toBe("AUTH_UNAUTHORIZED");
  });

  it("未知任务 → 404 RESOURCE_NOT_FOUND（跨租户同样 404，不泄露存在性）", async () => {
    const app = buildApp();
    const res = await app.inject({ method: "GET", url: "/api/v1/publish/tasks/nope" });
    expect(res.statusCode).toBe(404);
    expect(res.json().code).toBe("RESOURCE_NOT_FOUND");
  });
});

describe("internal.tenants.verify（gateway 租户解析，DOC-07 §1.2）", () => {
  function buildAppWithMember() {
    const repo = new InMemoryPublishRepository();
    repo.tenantMembers.set("user-known", "11111111-1111-4111-8111-111111111111");
    const service = new PublishService({
      repo,
      quota: new StaticQuotaRegistry(),
      lock: new InMemoryAccountLock()
    });
    return buildApiServer({ service, repo, internalSecret: "s", devTenantContext: ctx });
  }

  it("正确 internalSecret + 已注册 userId → verified:true + tenant_id", async () => {
    const app = buildAppWithMember();
    const res = await app.inject({
      method: "POST",
      url: "/api/v1/internal/tenants/verify",
      headers: { "x-internal-secret": "s" },
      payload: { user_id: "user-known" }
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().data).toEqual({
      verified: true,
      tenant_id: "11111111-1111-4111-8111-111111111111"
    });
  });

  it("正确 secret + 未注册 userId → verified:false（不泄露存在性差异）", async () => {
    const app = buildAppWithMember();
    const res = await app.inject({
      method: "POST",
      url: "/api/v1/internal/tenants/verify",
      headers: { "x-internal-secret": "s" },
      payload: { user_id: "user-unknown" }
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().data).toEqual({ verified: false });
  });

  it("错误 internalSecret → 401", async () => {
    const app = buildAppWithMember();
    const res = await app.inject({
      method: "POST",
      url: "/api/v1/internal/tenants/verify",
      headers: { "x-internal-secret": "wrong" },
      payload: { user_id: "user-known" }
    });
    expect(res.statusCode).toBe(401);
    expect(res.json().code).toBe("AUTH_UNAUTHORIZED");
  });

  it("缺 user_id → VALIDATION_FAILED", async () => {
    const app = buildAppWithMember();
    const res = await app.inject({
      method: "POST",
      url: "/api/v1/internal/tenants/verify",
      headers: { "x-internal-secret": "s" },
      payload: {}
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().code).toBe("VALIDATION_FAILED");
  });
});
