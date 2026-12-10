/**
 * Webhook 入站验签（DOC-07 §2.8 · 安全政策 T-3 · 冻结移交项 H-8）。
 *
 * 规范链：公开端点 → HMAC 验签 + 时间窗 ≤ 5 分钟 → 重放拒绝 → 幂等去重 → 立即 200。
 * 本模块只负责**验签与防重放**（安全层）；业务幂等去重（平台事件 ID → deduped:true）
 * 由 api 路由层负责 —— 两层语义并存：同一签名+时间戳的重复提交是重放攻击（401），
 * 平台合法重发的新签名事件是业务重复（200 + deduped）。
 *
 * Header 方案为**骨架期约定**：真实平台（TikTok/YouTube/Instagram）的 Webhook
 * header 名与编码在其开发者文档中各有差异，接真实凭据（H-3）时按平台文档校正
 * 方案表即可 —— 验签机制（HMAC-SHA256 + timingSafeEqual + 时间窗 + 重放缓存）不变。
 *
 * 分层纪律（R2/R3）：不访问环境变量；密钥与重放缓存由调用方注入。
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import type { Platform } from "@yyc3/contracts";

export type WebhookRejectReason =
  | "secret_unconfigured"
  | "missing_headers"
  | "stale_timestamp"
  | "bad_signature"
  | "replayed";

export interface WebhookVerifyResult {
  valid: boolean;
  reason?: WebhookRejectReason;
}

/** 重放缓存抽象：生产可换 Redis SETNX+TTL，骨架期默认进程内。 */
export interface WebhookReplayCache {
  has(key: string): Promise<boolean>;
  mark(key: string, ttlMs: number): Promise<void>;
}

export class InMemoryWebhookReplayCache implements WebhookReplayCache {
  private readonly entries = new Map<string, number>();

  constructor(private readonly now: () => number = () => Date.now()) {}

  async has(key: string): Promise<boolean> {
    const expireAt = this.entries.get(key);
    if (expireAt === undefined) return false;
    if (this.now() > expireAt) {
      this.entries.delete(key);
      return false;
    }
    return true;
  }

  async mark(key: string, ttlMs: number): Promise<void> {
    this.entries.set(key, this.now() + ttlMs);
  }

  /** 测试/运维辅助：清空（不影响语义）。 */
  clear(): void {
    this.entries.clear();
  }
}

/**
 * 平台签名方案表（骨架期约定，见模块头注释）。
 * encoding：HMAC 摘要在 header 中的编码形式。
 * payments：订阅计费回调（契约 /webhooks/payments/{provider}），provider 集合开放，
 * 统一用通用 hex 方案 —— provider 串仅用于指标与去重键，不参与验签方案选择。
 */
export type WebhookSchemeKey = Platform | "payments";

const PLATFORM_SCHEME: Record<WebhookSchemeKey, { signature: string; timestamp: string; encoding: "base64" | "hex" | "hex-prefixed" }> = {
  tiktok: { signature: "tiktok-signature", timestamp: "tiktok-timestamp", encoding: "base64" },
  youtube: { signature: "x-youtube-signature", timestamp: "x-youtube-timestamp", encoding: "hex" },
  instagram: { signature: "x-hub-signature-256", timestamp: "x-timestamp", encoding: "hex-prefixed" },
  payments: { signature: "x-signature", timestamp: "x-timestamp", encoding: "hex" }
};

/** DOC-07 §2.8：时间窗 ≤ 5 分钟。 */
export const WEBHOOK_TIMESTAMP_WINDOW_SEC = 300;

/** 恒定时间比较（长度不等直接 false，timingSafeEqual 要求等长）。 */
function constantTimeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

function expectedSignature(
  platform: WebhookSchemeKey,
  rawBody: Buffer | string,
  secret: string,
  scheme: (typeof PLATFORM_SCHEME)[WebhookSchemeKey]
): string {
  const digest = createHmac("sha256", secret).update(rawBody).digest("base64");
  switch (scheme.encoding) {
    case "base64":
      return digest;
    case "hex":
      return Buffer.from(digest, "base64").toString("hex");
    case "hex-prefixed":
      return "sha256=" + Buffer.from(digest, "base64").toString("hex");
  }
}

export function verifyWebhookSignature(
  platform: WebhookSchemeKey,
  headers: Record<string, string | undefined>,
  rawBody: Buffer | string,
  secret: string | undefined,
  options: { replay?: WebhookReplayCache; now?: () => number; windowSec?: number } = {}
): WebhookVerifyResult | Promise<WebhookVerifyResult> {
  if (!secret) return { valid: false, reason: "secret_unconfigured" }; // fail closed

  const scheme = PLATFORM_SCHEME[platform];
  const now = (options.now ?? (() => Math.floor(Date.now() / 1000)))();
  const windowSec = options.windowSec ?? WEBHOOK_TIMESTAMP_WINDOW_SEC;

  const tsHeader = headers[scheme.timestamp];
  const sigHeader = headers[scheme.signature];
  if (typeof tsHeader !== "string" || typeof sigHeader !== "string") {
    return { valid: false, reason: "missing_headers" };
  }

  const ts = Number(tsHeader);
  if (!Number.isFinite(ts) || Math.abs(now - ts) > windowSec) {
    return { valid: false, reason: "stale_timestamp" };
  }

  if (!constantTimeEqual(sigHeader, expectedSignature(platform, rawBody, secret, scheme))) {
    return { valid: false, reason: "bad_signature" };
  }

  // 重放：同一（签名, 时间戳）组合只允许出现一次；TTL 覆盖两倍时间窗。
  const replay = options.replay;
  if (replay) {
    const key = "webhook-replay:" + platform + ":" + sigHeader + ":" + tsHeader;
    return replay.has(key).then((seen) => {
      if (seen) return { valid: false, reason: "replayed" } as WebhookVerifyResult;
      return replay.mark(key, windowSec * 2 * 1000).then(() => ({ valid: true }) as WebhookVerifyResult);
    });
  }
  return { valid: true };
}
