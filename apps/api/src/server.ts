import Fastify from "fastify";
import { CreatePublishTaskRequestSchema, ERROR_HTTP_STATUS } from "@yyc3/contracts";
import { METRIC_NAMES, metrics as globalMetrics, type MetricsRegistry } from "@yyc3/observability";
import { TenantContextError, verifyTenantContext, type TenantContext } from "@yyc3/tenant-context";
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
}

export function buildApiServer(opts: ApiServerOptions) {
  const app = Fastify({ logger: false });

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
