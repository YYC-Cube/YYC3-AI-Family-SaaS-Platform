import { createHash, randomUUID } from "node:crypto";
import type { CreatePublishTaskRequest, Platform } from "@yyc3/contracts";
import { ERROR_HTTP_STATUS } from "@yyc3/contracts";
import {
  InMemoryIdempotencyGuard,
  dailyPublishLimit,
  type AccountLock,
  type IdempotencyGuard,
  type PublishQueue,
  type QuotaRegistry
} from "@yyc3/publish-core";
import type { TenantContext } from "@yyc3/tenant-context";
import type { PublishRepository, PublishTaskRecord } from "@yyc3/publish-core";

export class AppError extends Error {
  constructor(
    readonly code: keyof typeof ERROR_HTTP_STATUS,
    message: string,
    readonly retryable: boolean,
    readonly details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "AppError";
  }
}

export function hashRequest(payload: unknown): string {
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

export interface PublishServiceDeps {
  repo: PublishRepository;
  quota: QuotaRegistry;
  lock: AccountLock;
  idempotency?: IdempotencyGuard;
  queue?: PublishQueue;
  now?: () => Date;
}

/**
 * 创建发布任务。闭环要点（docs/14-traceability-closure.md §4）：
 * 幂等 → 账号日上限 → 事务写 task + outbox → 返回 task_ids。
 * 骨架期未接队列，状态停在 pending(stage=queued)。
 */
export class PublishService {
  private readonly idem: IdempotencyGuard;
  constructor(readonly deps: PublishServiceDeps) {
    this.idem = deps.idempotency ?? new InMemoryIdempotencyGuard();
  }

  private nowIso(): string {
    return (this.deps.now?.() ?? new Date()).toISOString();
  }

  async createTasks(ctx: TenantContext, req: CreatePublishTaskRequest) {
    const requestHash = hashRequest({ content: req.content, targets: req.targets, schedule: req.schedule });

    return this.idem.run({
      tenantId: ctx.tenantId,
      key: req.idempotency_key,
      requestHash,
      handler: async () => {
        const taskIds: string[] = [];
        const quotaPrecheck: Array<{ platform: Platform; remaining_today: number; reset_at: string }> = [];
        const deferred: string[] = [];
        const enqueued: Array<{ taskId: string; platform: Platform }> = [];

        try {
          await this.deps.repo.withTx(ctx.tenantId, async (tx) => {
          for (const target of req.targets) {
            const sinceIso = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
            const used = await tx.countPublishesInWindow(ctx.tenantId, target.account_id, target.platform, sinceIso);
            const { limit, entry } = dailyPublishLimit(this.deps.quota, target.platform);
            const remaining = Math.max(0, limit - used);

            const resetAt = new Date(new Date().setUTCHours(24, 0, 0, 0)).toISOString();
            quotaPrecheck.push({ platform: target.platform, remaining_today: remaining, reset_at: resetAt });
            void entry; // 详细配额（含来源与核验时间）由 GET /api/v1/publish/quota 提供

            if (remaining <= 0) {
              deferred.push(target.platform);
            }

            const taskId = randomUUID();
            const record: PublishTaskRecord = {
              taskId,
              tenantId: ctx.tenantId,
              accountId: target.account_id,
              platform: target.platform as Platform,
              status: "pending",
              stage: "queued",
              platformRef: null,
              platformPostId: null,
              pollAttempts: 0,
              failCode: null,
              retryable: false,
              idempotencyKey: req.idempotency_key,
              contentHash: requestHash,
              createdAt: this.nowIso()
            };
            await tx.insertTask(ctx.tenantId, record);
            await tx.appendOutbox(ctx.tenantId, {
              id: randomUUID(),
              tenantId: ctx.tenantId,
              aggregateId: taskId,
              type: "task.created",
              payload: { task_id: taskId, platform: target.platform },
              publishedAt: null
            });
            taskIds.push(taskId);
            enqueued.push({ taskId, platform: target.platform as Platform });
          }
        });
        } catch (e) {
          // 持久层幂等兜底（风险②缓解）：进程内 guard 只防同进程重放；多副本并发时
          // 靠 schema 唯一索引 (tenant_id, idempotency_key) 的 P2002 冲突转为幂等重放
          // —— 查回已建任务返回，与首个副本结果一致。内存实现无唯一约束，不会进入此分支。
          const code = (e as { code?: string })?.code;
          if (code === "P2002") {
            const existing = await this.deps.repo.findByIdempotencyKey(ctx.tenantId, req.idempotency_key);
            if (existing) {
              return {
                task_ids: [existing.taskId],
                status: "pending" as const,
                quota_precheck: []
              };
            }
          }
          throw e;
        }

        // 事务提交成功后投递队列（冻结移交项 H-7）。fire-and-forget：入队失败不回滚
        // 业务（任务已在 outbox，可由运维重放），队列不可用时静默降级为骨架期行为；
        // 响应契约零改动（不新增字段）。
        if (this.deps.queue) {
          for (const { taskId, platform } of enqueued) {
            void this.deps.queue
              .enqueue({ taskId, tenantId: ctx.tenantId, platform, attempt: 0 })
              .catch(() => {});
          }
        }

        return {
          task_ids: taskIds,
          status: "pending" as const,
          quota_precheck: quotaPrecheck,
          ...(deferred.length > 0 ? { deferred_reason: `配额不足已顺延: ${deferred.join(",")}` } : {})
        };
      }
    });
  }

  async getTask(ctx: TenantContext, taskId: string) {
    const task = await this.deps.repo.findById(ctx.tenantId, taskId);
    if (!task) throw new AppError("RESOURCE_NOT_FOUND", "任务不存在", false);
    return {
      task_id: task.taskId,
      platform: task.platform,
      account_id: task.accountId,
      status: task.status,
      stage: task.stage,
      platform_ref: task.platformRef,
      poll_attempts: task.pollAttempts,
      next_poll_at: null,
      fail_code: task.failCode,
      retryable: task.retryable,
      created_at: task.createdAt
    };
  }

  async retry(ctx: TenantContext, taskId: string) {
    const task = await this.deps.repo.findById(ctx.tenantId, taskId);
    if (!task) throw new AppError("RESOURCE_NOT_FOUND", "任务不存在", false);
    if (task.status !== "failed") throw new AppError("STATE_CONFLICT", "只有 failed 状态可重试", false);
    if (!task.retryable) {
      throw new AppError("STATE_CONFLICT", `失败原因不可自动重试: ${task.failCode ?? "unknown"}`, false);
    }
    if (task.stage === "poll_timeout") {
      throw new AppError("PUBLISH_POLL_TIMEOUT", "轮询超时只能携带同一 publish_id 续查，禁止重新 init", false);
    }
    await this.deps.repo.updateTask(ctx.tenantId, taskId, { status: "processing", stage: "polling", failCode: null });
    return { task_id: taskId, status: "processing" as const };
  }
}
