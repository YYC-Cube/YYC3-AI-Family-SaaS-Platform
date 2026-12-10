import Fastify from "fastify";
import { CreatePublishTaskRequestSchema, ERROR_HTTP_STATUS, type Platform } from "@yyc3/contracts";
import { METRIC_NAMES, metrics as globalMetrics, type MetricsRegistry } from "@yyc3/observability";
import { TenantContextError, verifyTenantContext, type TenantContext } from "@yyc3/tenant-context";
import {
  InMemoryWebhookReplayCache,
  verifyWebhookSignature,
  type WebhookReplayCache
} from "@yyc3/platform-adapters";
import { AppError, PublishService } from "./service";
import type { PublishRepository } from "@yyc3/publish-core";

export interface ApiServerOptions {
  service: PublishService;
  repo: PublishRepository;
  internalSecret: string;
  /** 骨架期允许直连（无网关）时用固定上下文，便于本地调试 */
  devTenantContext?: TenantContext;
  /** 指标注册表（默认进程内单例；测试可注入隔离实例） */
  metrics?: MetricsRegistry;
  /**
   * Webhook 平台密钥（DOC-07 §2.8）。未配置的平台 fail closed（一律 401）。
   * 由 main 从环境变量注入（WEBHOOK_SECRET_TIKTOK / _YOUTUBE / _INSTAGRAM /
   * WEBHOOK_SECRET_PAYMENTS）。
   */
  webhookSecrets?: Partial<Record<"tiktok" | "youtube" | "instagram" | "payments", string>>;
  /** Webhook 重放缓存（H-8：重放 → 401）。默认进程内实现；生产换 Redis。 */
  webhookReplay?: WebhookReplayCache;
}

export function buildApiServer(opts: ApiServerOptions) {
  const app = Fastify({ logger: false });

  // Webhook 入站必须对**原始字节**做 HMAC（DOC-07 §2.8）——默认 JSON 解析会破坏
  // 字节保真。仅对 /api/v1/webhooks/* 保留 Buffer，其余路由行为不变。
  app.addContentTypeParser("application/json", { parseAs: "buffer" }, (req, body, done) => {
    const url = (req as unknown as { url?: string }).url ?? "";
    if (url.startsWith("/api/v1/webhooks/")) {
      done(null, body as Buffer);
      return;
    }
    try {
      done(null, JSON.parse((body as Buffer).toString("utf8")));
    } catch (e) {
      done(e as Error);
    }
  });

  app.setErrorHandler((rawErr, _req, reply) => {
    const err = rawErr as Error;
    if (err instanceof TenantContextError) {
      const status = err.reason === "mismatch" ? 403 : 401;
      return reply
        .status(status)
        .send({ code: status === 403 ? "AUTH_FORBIDDEN" : "AUTH_UNAUTHORIZED", message: err.message, retryable: false });
    }
    if (err instanceof AppError) {
      // HTTP 状态一律查表，禁止业务代码各自决定（docs/07 §4.2）
      const status = ERROR_HTTP_STATUS[err.code];
      return reply
        .status(status)
        .send({ code: err.code, message: err.message, retryable: err.retryable, ...(err.details ? { details: err.details } : {}) });
    }
    return reply.status(500).send({ code: "INTERNAL_ERROR", message: err.message, retryable: true });
  });

  const ctxOf = (req: { headers: Record<string, unknown> }): TenantContext => {
    const payload = req.headers["x-tenant-context"] as string | undefined;
    const signature = req.headers["x-tenant-signature"] as string | undefined;
    if (payload && signature) return verifyTenantContext({ payload, signature }, opts.internalSecret);
    if (opts.devTenantContext) return opts.devTenantContext;
    throw new AppError("AUTH_UNAUTHORIZED", "缺少可信租户上下文", false);
  };

  app.post("/api/v1/publish/tasks", async (req, reply) => {
    const ctx = ctxOf(req);
    const parsed = CreatePublishTaskRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError("VALIDATION_FAILED", "请求体校验失败", false, { issues: parsed.error.issues });
    }
    const result = await opts.service.createTasks(ctx, parsed.data);
    // 响应体只暴露 DOC-07 §3.1 定义的字段；重放标记走 Header，避免污染契约
    return reply
      .status(202)
      .header("x-idempotent-replay", String(result.replayed))
      .send({ code: "OK", data: result.value });
  });

  app.get("/api/v1/publish/tasks/:taskId", async (req) => {
    const ctx = ctxOf(req);
    const { taskId } = req.params as { taskId: string };
    return { code: "OK", data: await opts.service.getTask(ctx, taskId) };
  });

  app.post("/api/v1/publish/tasks/:taskId/retry", async (req) => {
    const ctx = ctxOf(req);
    const { taskId } = req.params as { taskId: string };
    return { code: "OK", data: await opts.service.retry(ctx, taskId) };
  });

  app.get("/api/v1/publish/quota", async (req) => {
    ctxOf(req);
    return { code: "OK", data: opts.service.deps.quota.list() };
  });

  app.get("/api/v1/healthz", async () => ({ code: "OK", data: { status: "up" } }));

  // ---------------------------------------------------------------- Webhook 入站（DOC-07 §2.8 · H-8）
  // 强制链：HMAC 验签 + 时间窗 ≤5min → 重放 401 → 幂等去重 → 立即 200 → 异步处理。
  // 禁止在处理线程内做长耗时操作（骨架期处理 = 事件登记 + 指标，真实业务异步接续）。
  const webhookReplay = opts.webhookReplay ?? new InMemoryWebhookReplayCache();
  const webhookDedup = new Set<string>(); // 骨架期进程内事件去重；多副本换 Redis SETNX（同 H-7 模式）

  const verifyWebhookOrThrow = async (schemeKey: "tiktok" | "youtube" | "instagram" | "payments", req: { headers: Record<string, unknown> }, rawBody: Buffer, platform: Platform | undefined) => {
    const result = await verifyWebhookSignature(
      schemeKey,
      req.headers as Record<string, string | undefined>,
      rawBody,
      platform ? opts.webhookSecrets?.[platform] : opts.webhookSecrets?.payments,
      { replay: webhookReplay }
    );
    if (!result.valid) {
      throw new AppError("AUTH_UNAUTHORIZED", "webhook 验签失败: " + (result.reason ?? "unknown"), false);
    }
  };

  const parseWebhookEventId = (rawBody: Buffer): string => {
    let payload: unknown;
    try {
      payload = JSON.parse(rawBody.toString("utf8"));
    } catch {
      throw new AppError("VALIDATION_FAILED", "webhook 载荷不是合法 JSON", false);
    }
    const eventId = (payload as { event_id?: unknown })?.event_id;
    if (typeof eventId !== "string" || eventId.length === 0) {
      throw new AppError("VALIDATION_FAILED", "webhook 载荷缺少 event_id", false);
    }
    return eventId;
  };

  const webhookAck = (eventId: string, deduped: boolean) => ({
    code: "OK",
    data: { accepted: true, deduped, event_id: eventId } // WebhookCommentsAckSchema 形状
  });

  const handleWebhook = async (
    schemeKey: "tiktok" | "youtube" | "instagram" | "payments",
    metricTag: string,
    req: { headers: Record<string, unknown> },
    rawBody: Buffer
  ) => {
    await verifyWebhookOrThrow(schemeKey, req, rawBody, schemeKey === "payments" ? undefined : schemeKey);
    const eventId = parseWebhookEventId(rawBody);
    const dedupKey = metricTag + ":" + eventId;
    const deduped = webhookDedup.has(dedupKey);
    webhookDedup.add(dedupKey);
    globalMetrics.inc(METRIC_NAMES.publishTaskTotal, { status: "webhook_" + metricTag });
    return webhookAck(eventId, deduped);
  };

  const platformOf = (raw: unknown): "tiktok" | "youtube" | "instagram" => {
    const p = String(raw);
    if (p === "tiktok" || p === "youtube" || p === "instagram") return p;
    throw new AppError("RESOURCE_NOT_FOUND", "未知平台 webhook 路径", false);
  };

  app.post("/api/v1/webhooks/:platform/comments", async (req) => {
    const platform = platformOf((req.params as { platform: string }).platform);
    return handleWebhook(platform, platform, req, req.body as Buffer);
  });
  app.post("/api/v1/webhooks/:platform/publish-status", async (req) => {
    const platform = platformOf((req.params as { platform: string }).platform);
    return handleWebhook(platform, platform, req, req.body as Buffer);
  });
  app.post("/api/v1/webhooks/payments/:provider", async (req) => {
    const provider = String((req.params as { provider: string }).provider);
    if (!/^[a-z0-9_-]{1,40}$/i.test(provider)) {
      throw new AppError("VALIDATION_FAILED", "provider 格式非法", false);
    }
    return handleWebhook("payments", provider, req, req.body as Buffer);
  });

  /**
   * internal.tenants.verify（契约 routes.ts:114，本实现补齐欠账）：
   * gateway 在租户上下文建立前，凭 internalSecret 调用本端点把 userId 解析为权威租户
   * （DOC-07 §1.2：生产必须查 tenant_members，禁止 demo 全映射）。
   * 未命中返回 verified:false（不泄露存在性差异，语义与 404 一致）。
   */
  app.post("/api/v1/internal/tenants/verify", async (req, reply) => {
    if (req.headers["x-internal-secret"] !== opts.internalSecret) {
      return reply
        .status(401)
        .send({ code: "AUTH_UNAUTHORIZED", message: "internal secret 校验失败", retryable: false });
    }
    const body = req.body as { user_id?: unknown } | null;
    const userId = body?.user_id;
    if (typeof userId !== "string" || userId.length === 0) {
      throw new AppError("VALIDATION_FAILED", "user_id 必填", false);
    }
    const tenantId = await opts.repo.findTenantIdByUserId(userId);
    return {
      code: "OK",
      data: tenantId ? { verified: true, tenant_id: tenantId } : { verified: false }
    };
  });

  /**
   * Prometheus 抓取端点（docs/06-运维/11-devops-observability.md §7）。
   * 刻意放在 /api/v1 之外：不进租户路由、不进限流，由内网抓取。
   */
  app.get("/metrics", async (_req, reply) => {
    const reg = opts.metrics ?? globalMetrics;
    const published = reg.sumOf(METRIC_NAMES.publishTaskTotal, { status: "published" });
    const total = reg.sumOf(METRIC_NAMES.publishTaskTotal);
    if (total > 0) reg.set(METRIC_NAMES.publishSuccessRate, Number((published / total).toFixed(4)));
    return reply.type("text/plain; version=0.0.4").send(reg.render());
  });

  return app;
}
