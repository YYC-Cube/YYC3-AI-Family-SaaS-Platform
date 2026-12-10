/**
 * Webhook 入站 HTTP 契约（DOC-07 §2.8 · H-8 验收信号）：
 * 验签失败 401、重放 401、幂等去重 200、载荷校验 400。
 */
import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { InMemoryAccountLock, InMemoryPublishRepository, StaticQuotaRegistry } from "@yyc3/publish-core";
import type { TenantContext } from "@yyc3/tenant-context";
import { PublishService } from "../../apps/api/src/service";
import { buildApiServer } from "../../apps/api/src/server";

const ctx: TenantContext = {
  tenantId: "11111111-1111-4111-8111-111111111111",
  userId: "u-webhook",
  roles: ["owner"],
  requestId: "req-webhook"
};

const SECRET = "test-webhook-secret";
// 服务端用真实时钟（buildApiServer 未注入 now），测试时间戳必须取当前时间，
// 否则落在 DOC-07 §2.8 的 5 分钟窗外 → stale_timestamp 401
const tiktokHeaders = (body: Buffer | string, ts = Math.floor(Date.now() / 1000)) => ({
  "content-type": "application/json",
  "tiktok-signature": createHmac("sha256", SECRET).update(body).digest("base64"),
  "tiktok-timestamp": String(ts)
});

function buildApp() {
  const repo = new InMemoryPublishRepository();
  const service = new PublishService({ repo, quota: new StaticQuotaRegistry(), lock: new InMemoryAccountLock() });
  return buildApiServer({
    service,
    repo,
    internalSecret: "s",
    devTenantContext: ctx,
    webhookSecrets: { tiktok: SECRET } // youtube/instagram/payments 未配置 → fail closed
  });
}

const payload = (eventId: string) => Buffer.from(JSON.stringify({ event_id: eventId, kind: "comment.added" }));

describe("webhook 入站契约（H-8）", () => {
  it("有效签名 → 200 + ack（accepted:true, deduped:false）", async () => {
    const app = buildApp();
    const body = payload("evt-1");
    const res = await app.inject({
      method: "POST",
      url: "/api/v1/webhooks/tiktok/comments",
      headers: tiktokHeaders(body),
      payload: body
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().data).toEqual({ accepted: true, deduped: false, event_id: "evt-1" });
  });

  it("同一事件合法重发（新时间戳新签名）→ 200 + deduped:true（幂等去重）", async () => {
    const app = buildApp();
    const body = payload("evt-2");
    const ts = Math.floor(Date.now() / 1000);
    const first = await app.inject({ method: "POST", url: "/api/v1/webhooks/tiktok/comments", headers: tiktokHeaders(body, ts), payload: body });
    const second = await app.inject({ method: "POST", url: "/api/v1/webhooks/tiktok/comments", headers: tiktokHeaders(body, ts + 10), payload: body });
    expect(first.json().data.deduped).toBe(false);
    expect(second.statusCode).toBe(200);
    expect(second.json().data).toEqual({ accepted: true, deduped: true, event_id: "evt-2" });
  });

  it("重放（同签名同时间戳原样重发）→ 401（replayed）", async () => {
    const app = buildApp();
    const body = payload("evt-3");
    const headers = tiktokHeaders(body);
    const first = await app.inject({ method: "POST", url: "/api/v1/webhooks/tiktok/comments", headers, payload: body });
    expect(first.statusCode).toBe(200);
    const replay = await app.inject({ method: "POST", url: "/api/v1/webhooks/tiktok/comments", headers, payload: body });
    expect(replay.statusCode).toBe(401);
    expect(replay.json().code).toBe("AUTH_UNAUTHORIZED");
  });

  it("篡改载荷 → 401（bad_signature）", async () => {
    const app = buildApp();
    const body = payload("evt-4");
    const res = await app.inject({
      method: "POST",
      url: "/api/v1/webhooks/tiktok/comments",
      headers: tiktokHeaders(body),
      payload: Buffer.from(body.toString("utf8") + "tampered")
    });
    expect(res.statusCode).toBe(401);
  });

  it("未配置密钥的平台 → 401（fail closed）", async () => {
    const app = buildApp();
    const body = payload("evt-5");
    const res = await app.inject({
      method: "POST",
      url: "/api/v1/webhooks/youtube/comments",
      headers: { "content-type": "application/json" },
      payload: body
    });
    expect(res.statusCode).toBe(401);
    expect(res.json().message).toContain("secret_unconfigured");
  });

  it("载荷缺 event_id（签名有效）→ 400 VALIDATION_FAILED", async () => {
    const app = buildApp();
    const body = Buffer.from(JSON.stringify({ no_event: true }));
    const res = await app.inject({ method: "POST", url: "/api/v1/webhooks/tiktok/comments", headers: tiktokHeaders(body), payload: body });
    expect(res.statusCode).toBe(400);
    expect(res.json().code).toBe("VALIDATION_FAILED");
  });

  it("publish-status 与 payments 路径共用同一验签语义", async () => {
    const app = buildApp();
    const body = payload("evt-6");
    const status = await app.inject({ method: "POST", url: "/api/v1/webhooks/tiktok/publish-status", headers: tiktokHeaders(body), payload: body });
    expect(status.statusCode).toBe(200);
    // payments 密钥未注入 → fail closed 401
    const payments = await app.inject({ method: "POST", url: "/api/v1/webhooks/payments/stripe", headers: { "content-type": "application/json" }, payload: body });
    expect(payments.statusCode).toBe(401);
  });
});
