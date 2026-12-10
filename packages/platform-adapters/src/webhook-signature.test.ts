/**
 * Webhook 验签单元（DOC-07 §2.8 · H-8）。
 * 四种方案的签名计算/比对、时间窗、防重放、fail closed 全覆盖。
 */
import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  InMemoryWebhookReplayCache,
  WEBHOOK_TIMESTAMP_WINDOW_SEC,
  verifyWebhookSignature
} from "./webhook-signature";

const SECRET = "test-webhook-secret";
const BODY = JSON.stringify({ event_id: "evt-1", kind: "comment" });
const NOW = 1_800_000_000; // 固定当前时间（秒）

const headersFor = (scheme: "tiktok" | "youtube" | "instagram" | "payments", body: string, secret: string, ts = NOW) => {
  const b64 = createHmac("sha256", secret).update(body).digest("base64");
  const hex = Buffer.from(b64, "base64").toString("hex");
  switch (scheme) {
    case "tiktok":
      return { "tiktok-signature": b64, "tiktok-timestamp": String(ts) };
    case "youtube":
      return { "x-youtube-signature": hex, "x-youtube-timestamp": String(ts) };
    case "instagram":
      return { "x-hub-signature-256": "sha256=" + hex, "x-timestamp": String(ts) };
    case "payments":
      return { "x-signature": hex, "x-timestamp": String(ts) };
  }
};

describe("verifyWebhookSignature（H-8）", () => {
  it("四种方案：正确签名 + 窗口内时间戳 → valid", async () => {
    for (const scheme of ["tiktok", "youtube", "instagram", "payments"] as const) {
      const r = await verifyWebhookSignature(scheme, headersFor(scheme, BODY, SECRET), BODY, SECRET, { now: () => NOW });
      expect(r, scheme).toEqual({ valid: true });
    }
  });

  it("篡改载荷 → bad_signature", async () => {
    const r = await verifyWebhookSignature("tiktok", headersFor("tiktok", BODY, SECRET), BODY + "tampered", SECRET, { now: () => NOW });
    expect(r).toEqual({ valid: false, reason: "bad_signature" });
  });

  it("密钥错误 → bad_signature（且与长度不同的签名不等）", async () => {
    const r = await verifyWebhookSignature("youtube", headersFor("youtube", BODY, "other-secret"), BODY, SECRET, { now: () => NOW });
    expect(r.valid).toBe(false);
    expect(r.reason).toBe("bad_signature");
  });

  it("时间戳超窗（双向）→ stale_timestamp", async () => {
    const stale = NOW - WEBHOOK_TIMESTAMP_WINDOW_SEC - 1;
    const future = NOW + WEBHOOK_TIMESTAMP_WINDOW_SEC + 1;
    for (const ts of [stale, future]) {
      const r = await verifyWebhookSignature("tiktok", headersFor("tiktok", BODY, SECRET, ts), BODY, SECRET, { now: () => NOW });
      expect(r).toEqual({ valid: false, reason: "stale_timestamp" });
    }
    // 窗口边界内仍有效
    const edge = await verifyWebhookSignature("tiktok", headersFor("tiktok", BODY, SECRET, NOW + WEBHOOK_TIMESTAMP_WINDOW_SEC), BODY, SECRET, { now: () => NOW });
    expect(edge.valid).toBe(true);
  });

  it("时间戳非数字 → stale_timestamp", async () => {
    const r = await verifyWebhookSignature("tiktok", { "tiktok-signature": "x", "tiktok-timestamp": "NaN" }, BODY, SECRET, { now: () => NOW });
    expect(r).toEqual({ valid: false, reason: "stale_timestamp" });
  });

  it("缺验签 header → missing_headers", async () => {
    const r = await verifyWebhookSignature("instagram", { "x-timestamp": String(NOW) }, BODY, SECRET, { now: () => NOW });
    expect(r).toEqual({ valid: false, reason: "missing_headers" });
  });

  it("密钥未配置 → secret_unconfigured（fail closed，优先于其他判定）", async () => {
    const r = await verifyWebhookSignature("tiktok", headersFor("tiktok", BODY, SECRET), BODY, undefined, { now: () => NOW });
    expect(r).toEqual({ valid: false, reason: "secret_unconfigured" });
  });

  it("重放：同一（签名,时间戳）第二次 → replayed；不同签名（合法重发）→ valid", async () => {
    const cache = new InMemoryWebhookReplayCache();
    const headers = headersFor("tiktok", BODY, SECRET);
    const first = await verifyWebhookSignature("tiktok", headers, BODY, SECRET, { now: () => NOW, replay: cache });
    expect(first).toEqual({ valid: true });
    const replay = await verifyWebhookSignature("tiktok", headers, BODY, SECRET, { now: () => NOW, replay: cache });
    expect(replay).toEqual({ valid: false, reason: "replayed" });
    // 平台合法重发：新时间戳 → 新签名 → 通过（业务层按 event_id 去重）
    const resend = await verifyWebhookSignature("tiktok", headersFor("tiktok", BODY, SECRET, NOW + 10), BODY, SECRET, { now: () => NOW + 10, replay: cache });
    expect(resend).toEqual({ valid: true });
  });

  it("InMemoryWebhookReplayCache：TTL 过期后条目失效（缓存行为单测；verify 层同一签名重放恒为 replayed，因 TTL=2×时间窗）", async () => {
    let ms = NOW * 1000;
    const cache = new InMemoryWebhookReplayCache(() => ms);
    await cache.mark("key", 1000);
    expect(await cache.has("key")).toBe(true);
    ms += 2000;
    expect(await cache.has("key")).toBe(false);
  });
});
