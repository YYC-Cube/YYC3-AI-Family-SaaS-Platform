import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { SignJWT } from "jose";
import type { FastifyInstance } from "fastify";
import { InMemoryAccountLock, InMemoryPublishRepository, StaticQuotaRegistry } from "@yyc3/publish-core";
import type { TenantContext } from "@yyc3/tenant-context";
import { PublishService } from "../../apps/api/src/service";
import { buildApiServer } from "../../apps/api/src/server";
import { buildGateway } from "../../apps/gateway/src/server";

/**
 * 网关 → 业务服务 端到端链路（U-05 关闭证据）。
 * 两个服务都**真实监听端口**，请求经 HTTP 走完整链路，不使用 inject。
 */
const JWT_SECRET = "e2e-jwt-secret";
const INTERNAL_SECRET = "e2e-internal-secret";
const TENANT = "11111111-1111-4111-8111-111111111111";

const devCtx: TenantContext = { tenantId: TENANT, userId: "u-e2e", roles: ["owner"], requestId: "e2e" };

let api: FastifyInstance;
let gateway: FastifyInstance;
let gatewayBase = "";

async function token() {
  return new SignJWT({ roles: ["owner"] })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject("u-e2e")
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(new TextEncoder().encode(JWT_SECRET));
}

beforeAll(async () => {
  const repo = new InMemoryPublishRepository();
  const service = new PublishService({ repo, quota: new StaticQuotaRegistry(), lock: new InMemoryAccountLock() });
  // devTenantContext 仅用于直连兜底；本测试经网关注入可信上下文
  api = buildApiServer({ service, repo, internalSecret: INTERNAL_SECRET, devTenantContext: devCtx });
  // 两个坑（都已踩过）：
  //   1) 不能用 port 0 —— fetch(undici) 会拒绝一批"不安全端口"，随机端口可能命中；
  //   2) Windows 有系统保留端口段（本机 12807-12906、18740-18839…），命中即 EACCES。
  // 因此使用明确的、避开保留段的端口候选。
  let apiPort = 0;
  for (const candidate of [15001, 15011, 15021, 15031, 15041]) {
    try {
      await api.listen({ port: candidate, host: "127.0.0.1" });
      apiPort = candidate;
      break;
    } catch {
      /* 端口占用则换下一个 */
    }
  }
  if (!apiPort) throw new Error("找不到可用端口启动 api");

  gateway = buildGateway({
    upstreamBaseUrl: "http://127.0.0.1:" + apiPort,
    jwtSecret: JWT_SECRET,
    internalSecret: INTERNAL_SECRET,
    resolveAuthoritativeTenant: async (userId) => (userId === "u-e2e" ? TENANT : null)
  });
  let gwPort = 0;
  for (const candidate of [apiPort + 1, apiPort + 3, apiPort + 5]) {
    try {
      await gateway.listen({ port: candidate, host: "127.0.0.1" });
      gwPort = candidate;
      break;
    } catch {
      /* 换下一个 */
    }
  }
  if (!gwPort) throw new Error("找不到可用端口启动 gateway");
  gatewayBase = "http://127.0.0.1:" + gwPort;
});

afterAll(async () => {
  if (gateway) await gateway.close();
  if (api) await api.close();
});

const body = {
  idempotency_key: "e2e-idem-0001",
  content: { title: "e2e", hashtags: [], media: [{ media_id: "m1", type: "video" }] },
  targets: [{ account_id: "acct-e2e", platform: "youtube" }],
  schedule: { mode: "now", jitter_seconds: 0 }
};

describe("端到端：网关 → 业务服务（真实 HTTP）", () => {
  it("带合法令牌创建任务：202 且返回 task_ids", async () => {
    const res = await fetch(gatewayBase + "/api/v1/publish/tasks", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer " + (await token()) },
      body: JSON.stringify(body)
    });
    expect(res.status).toBe(202);
    const json = (await res.json()) as { code: string; data: { task_ids: string[]; quota_precheck: Array<{ remaining_today: number }> } };
    expect(json.code).toBe("OK");
    expect(json.data.task_ids.length).toBe(1);
    expect(json.data.quota_precheck[0]?.remaining_today).toBe(6); // YouTube 项目级日上限换算
  });

  it("重放同一幂等键：响应体一致且标记 replayed", async () => {
    const headers = { "content-type": "application/json", authorization: "Bearer " + (await token()) };
    const first = await fetch(gatewayBase + "/api/v1/publish/tasks", { method: "POST", headers, body: JSON.stringify(body) });
    const second = await fetch(gatewayBase + "/api/v1/publish/tasks", { method: "POST", headers, body: JSON.stringify(body) });
    expect(second.status).toBe(202);
    expect(await second.text()).toBe(await first.text());
    expect(second.headers.get("x-idempotent-replay")).toBe("true");
  });

  it("无令牌 → 401（网关就地拦截，不触达后端）", async () => {
    const res = await fetch(gatewayBase + "/api/v1/publish/quota");
    expect(res.status).toBe(401);
  });

  it("伪造 X-Tenant-ID → 403", async () => {
    const res = await fetch(gatewayBase + "/api/v1/publish/quota", {
      headers: { authorization: "Bearer " + (await token()), "x-tenant-id": "99999999-9999-4999-8999-999999999999" }
    });
    expect(res.status).toBe(403);
  });

  it("/internal/* 对公网 → 404（不是 401/403）", async () => {
    const res = await fetch(gatewayBase + "/api/v1/internal/publish/status", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}"
    });
    expect(res.status).toBe(404);
  });

  it("查询任务：跨租户不存在 → 404", async () => {
    const res = await fetch(gatewayBase + "/api/v1/publish/tasks/does-not-exist", {
      headers: { authorization: "Bearer " + (await token()) }
    });
    expect(res.status).toBe(404);
    expect(((await res.json()) as { code: string }).code).toBe("RESOURCE_NOT_FOUND");
  });
});
