/**
 * 队列消费者处理器（冻结移交项 H-7）：BullMQ job → runPublishTask。
 *
 * skippedByLock 时按指数退避重排（attempt+1，jobId 携带 -r{n} 后缀防重；
 * bullmq 6 自定义 jobId 禁止含冒号），
 * 修复骨架期「账号锁被占的任务被静默跳过且无重排机制」的断链
 * （pipeline.ts PipelineResult.skippedByLock）。
 *
 * 分层纪律（R2/R3）：本模块不访问 process.env，连接与仓储由入口（main）注入。
 */
import type { Job } from "bullmq";
import type { PublishJobData, PublishTaskRecord } from "@yyc3/publish-core";
import type { TenantContext } from "@yyc3/tenant-context";
import { runPublishTask, type PipelineDeps } from "./pipeline";

/** worker 系统身份（job 来自 api 已验签的租户上下文，tenantId 取 job 载荷）。 */
const SYSTEM_USER_ID = "00000000-0000-4000-8000-000000000000";

export interface QueueConsumerDeps {
  repo: PipelineDeps["repo"];
  lock: PipelineDeps["lock"];
  adapterFor: (platform: string) => PipelineDeps["adapter"];
  /** 重排入队通道（实现侧复用与 api 相同的 PublishQueue）。 */
  queue: { enqueue(job: PublishJobData, delayMs?: number): Promise<void> };
  sleep?: PipelineDeps["sleep"];
  onTrace?: (traceId: string, outcome: { status: string; skippedByLock: boolean }) => void;
}

export async function processPublishJob(
  job: Job<PublishJobData>,
  deps: QueueConsumerDeps
): Promise<{ status: string; skippedByLock: boolean }> {
  const { taskId, tenantId, platform, attempt } = job.data;
  const ctx: TenantContext = {
    tenantId,
    userId: SYSTEM_USER_ID,
    roles: ["worker"],
    requestId: "worker-" + (job.id ?? taskId)
  };

  const task: PublishTaskRecord | null = await deps.repo.findById(tenantId, taskId);
  if (!task) return { status: "missing", skippedByLock: false }; // 任务已被清理：直接确认，不再重排

  const result = await runPublishTask(ctx, task, {
    repo: deps.repo,
    adapter: deps.adapterFor(platform),
    lock: deps.lock,
    ...(deps.sleep ? { sleep: deps.sleep } : {})
  });

  if (result.skippedByLock) {
    // 指数退避（1s·2^attempt，上限 30s）：锁由其他 worker/进程持有，稍后重试。
    const delayMs = Math.min(30_000, 1000 * 2 ** attempt);
    await deps.queue.enqueue({ taskId, tenantId, platform, attempt: attempt + 1 }, delayMs);
  }
  deps.onTrace?.(result.traceId, { status: result.task.status, skippedByLock: result.skippedByLock });
  return { status: result.task.status, skippedByLock: result.skippedByLock };
}
