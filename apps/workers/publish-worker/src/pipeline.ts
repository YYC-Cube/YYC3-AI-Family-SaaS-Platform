import { randomUUID } from "node:crypto";
import {
  METRIC_NAMES,
  metrics as globalMetrics,
  newTraceId,
  traceRecorder,
  type MetricsRegistry,
  type TraceRecorder
} from "@yyc3/observability";
import { classifyError, type PlatformAdapter } from "@yyc3/platform-adapters";
import { MAX_POLL_ATTEMPTS, onPollTimeout, pollDelaySeconds, type AccountLock } from "@yyc3/publish-core";
import type { TenantContext } from "@yyc3/tenant-context";
import type { PublishRepository, PublishTaskRecord } from "@yyc3/publish-core";

export interface PipelineResult {
  task: PublishTaskRecord;
  initCalls: number;
  pollCalls: number;
  skippedByLock: boolean;
  traceId: string;
}

export interface PipelineDeps {
  repo: PublishRepository;
  adapter: PlatformAdapter;
  lock: AccountLock;
  /** 测试注入：模拟两次轮询之间的时间推进，避免真的 sleep */
  sleep?: (ms: number) => Promise<void>;
  /** 观测注入（默认用进程内单例，测试可隔离） */
  metrics?: MetricsRegistry;
  traces?: TraceRecorder;
  now?: () => number;
}

/**
 * 发布执行流水线。闭环断言全部在本文件落地（docs/04-测试/01-测试指南.md §4.2）：
 *   2. 同账号并发只有一条进入 initializing（账号级串行锁）
 *   3. 轮询超上限只置 stage/fail_code，**不重新 init**
 *   4. init 429 → 标记不可重试，**后续不得自动重新 init**
 *   5. published 产生 task.published 事件（供采集器写 raw 行）
 *   6. 每一步都写 span，带同一 trace_id，可按 task_id 反查
 */
export async function runPublishTask(
  ctx: TenantContext,
  task: PublishTaskRecord,
  deps: PipelineDeps
): Promise<PipelineResult> {
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const m = deps.metrics ?? globalMetrics;
  const traces = deps.traces ?? traceRecorder;
  const now = deps.now ?? (() => Date.now());
  const traceId = newTraceId();
  let initCalls = 0;
  let pollCalls = 0;

  const span = (step: string, attrs: Record<string, unknown> = {}) => traces.start(traceId, task.taskId, step, attrs);

  const locked = await deps.lock.withLock(task.accountId, async (): Promise<PublishTaskRecord> => {
    const lockSpan = span("acquire_lock", { account_id: task.accountId });

    // 1) 创作者信息校验
    const validateSpan = span("validate_creator");
    const creator = await deps.adapter.validateCreator({ accessToken: "dev_access_token" });
    validateSpan.end({ app_review_passed: creator.appReviewPassed });

    // 2) 初始化发布（断言 4：429 必须就地失败且不可自动重试）
    await deps.repo.updateTask(ctx.tenantId, task.taskId, { stage: "initializing" });
    initCalls += 1;
    const initSpan = span("init_publish", { platform: task.platform });
    let publishId: string;
    try {
      const res = await deps.adapter.initPublish({
        accessToken: "dev_access_token",
        mediaUrl: "https://cdn.example/video.mp4",
        caption: "demo",
        privacyLevel: creator.privacyLevelOptions[0] ?? "PUBLIC_TO_EVERYONE"
      });
      publishId = res.publishId;
      initSpan.end({ ok: true });
    } catch (e) {
      // 适配器抛出时已带分类结果则直接采用（不二次分类，避免把 429 降级成 RETRIABLE）
      const thrown = e as { classified?: ReturnType<typeof classifyError> };
      const classified = thrown.classified ?? classifyError(task.platform, { message: String(e) });
      initSpan.end({ ok: false, error_class: classified.errorClass, retryable: classified.retryable });
      await deps.repo.updateTask(ctx.tenantId, task.taskId, {
        status: "failed",
        stage: "polling",
        failCode: classified.failCode ?? "INTERNAL_ERROR",
        retryable: classified.retryable
      });
      m.inc(METRIC_NAMES.publishTaskTotal, { platform: task.platform, status: "failed" });
      lockSpan.end({ released_on_error: true });
      return (await deps.repo.findById(ctx.tenantId, task.taskId))!;
    }

    // 3) 断言 3 的前置：platform_ref 必须**先持久化**再轮询
    const refSpan = span("persist_platform_ref", { publish_id: publishId });
    await deps.repo.updateTask(ctx.tenantId, task.taskId, {
      platformRef: publishId,
      status: "processing",
      stage: "polling",
      pollAttempts: 0
    });
    refSpan.end();

    // 4) 轮询
    let current = (await deps.repo.findById(ctx.tenantId, task.taskId))!;
    while (current.pollAttempts < MAX_POLL_ATTEMPTS) {
      await sleep(pollDelaySeconds(current.pollAttempts + 1));
      const pollSpan = span("poll_status", { attempt: current.pollAttempts + 1, publish_id: publishId });
      const result = await deps.adapter.pollStatus({ accessToken: "dev_access_token", publishId });
      pollCalls += 1;
      pollSpan.end({ state: result.state });

      if (result.state === "published") {
        const terminal = span("terminal", { state: "published" });
        await deps.repo.updateTask(ctx.tenantId, task.taskId, {
          status: "published",
          stage: "inbox_draft",
          platformPostId: result.postId ?? null,
          failCode: null
        });
        const publishedAtMs = now();
        await deps.repo.appendOutbox(ctx.tenantId, {
          id: randomUUID(),
          tenantId: ctx.tenantId,
          aggregateId: task.taskId,
          type: "task.published",
          payload: {
            task_id: task.taskId,
            work_id: task.taskId,
            platform: task.platform,
            platform_post_id: result.postId ?? null,
            published_at_ms: publishedAtMs,
            trace_id: traceId
          },
          publishedAt: null
        });
        m.inc(METRIC_NAMES.publishTaskTotal, { platform: task.platform, status: "published" });
        terminal.end({ platform_post_id: result.postId ?? null });
        break;
      }

      if (result.state === "failed") {
        await deps.repo.updateTask(ctx.tenantId, task.taskId, {
          status: "failed",
          stage: "polling",
          failCode: "PUBLISH_CONTENT_REMOVED",
          retryable: false
        });
        m.inc(METRIC_NAMES.publishTaskTotal, { platform: task.platform, status: "failed" });
        span("terminal", { state: "failed" }).end();
        break;
      }

      const attempts = current.pollAttempts + 1;
      if (attempts >= MAX_POLL_ATTEMPTS) {
        // 断言 3：保留 platform_ref，只改 stage/fail_code
        const timedOut = onPollTimeout({
          status: "processing",
          stage: "polling",
          platformRef: current.platformRef,
          pollAttempts: attempts,
          failCode: null,
          retryable: false
        });
        await deps.repo.updateTask(ctx.tenantId, task.taskId, {
          status: timedOut.status,
          stage: timedOut.stage,
          failCode: timedOut.failCode,
          retryable: timedOut.retryable,
          pollAttempts: attempts
        });
        m.inc(METRIC_NAMES.publishTaskTotal, { platform: task.platform, status: "failed" });
        span("terminal", { state: "poll_timeout" }).end({ poll_attempts: attempts });
        break;
      }

      await deps.repo.updateTask(ctx.tenantId, task.taskId, { pollAttempts: attempts, stage: "polling" });
      current = (await deps.repo.findById(ctx.tenantId, task.taskId))!;
    }

    lockSpan.end();
    return (await deps.repo.findById(ctx.tenantId, task.taskId))!;
  });

  if (!locked.acquired) {
    span("lock_skipped").end({ account_id: task.accountId });
    const unchanged = await deps.repo.findById(ctx.tenantId, task.taskId);
    return { task: unchanged ?? task, initCalls, pollCalls, skippedByLock: true, traceId };
  }

  return { task: locked.value, initCalls, pollCalls, skippedByLock: false, traceId };
}
