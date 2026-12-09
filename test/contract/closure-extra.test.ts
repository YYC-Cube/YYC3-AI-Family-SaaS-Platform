import { describe, expect, it } from "vitest";
import type { CreatePublishTaskRequest } from "@yyc3/contracts";
import { InMemoryAccountLock, InMemoryPublishRepository, StaticQuotaRegistry } from "@yyc3/publish-core";
import { createMockAdapter } from "@yyc3/platform-adapters";
import { MetricsRegistry, TraceRecorder, METRIC_NAMES } from "@yyc3/observability";
import type { TenantContext } from "@yyc3/tenant-context";
import { PublishService } from "../../apps/api/src/service";
import { runPublishTask } from "../../apps/workers/publish-worker/src/pipeline";
import { InMemoryMetricSink, collectPublishedMetrics } from "../../apps/workers/metrics-collector/src/collector";

/**
 * DOC-14 §4.2 六条闭环断言的后三条（断言 4/5/6）+ 断言 2 的 20 并发升级。
 * 补齐后覆盖率 6/6（docs/04-测试/01-测试指南.md §4.2）。
 */
const ctx: TenantContext = {
  tenantId: "11111111-1111-4111-8111-111111111111",
  userId: "u-extra",
  roles: ["owner"],
  requestId: "req-extra"
};

function setup() {
  const repo = new InMemoryPublishRepository();
  const lock = new InMemoryAccountLock();
  const service = new PublishService({ repo, quota: new StaticQuotaRegistry(), lock });
  return { repo, lock, service };
}

function req(key = "extra-idem-0001"): CreatePublishTaskRequest {
  return {
    idempotency_key: key,
    content: { title: "t", hashtags: [], media: [{ media_id: "m1", type: "video" }] },
    targets: [{ account_id: "acct-x1", platform: "tiktok" }],
    schedule: { mode: "now", jitter_seconds: 0 }
  } as CreatePublishTaskRequest;
}

async function createTask(service: PublishService, repo: InMemoryPublishRepository) {
  const created = await service.createTasks(ctx, req());
  return (await repo.findById(ctx.tenantId, created.value.task_ids[0]!))!;
}

describe("闭环断言 4：init 429 不可重试，后续不得自动重新 init", () => {
  it("429 → failed + PUBLISH_RATE_LIMITED_NO_RETRY + retryable=false，且 init 只调用一次", async () => {
    const { repo, lock, service } = setup();
    const task = await createTask(service, repo);
    const metrics = new MetricsRegistry();

    const adapter = createMockAdapter("tiktok", {
      initError: { httpStatus: 429, code: "rate_limited", retryAfterSeconds: 600 }
    });

    const result = await runPublishTask(ctx, task, { repo, adapter, lock, sleep: async () => {}, metrics });

    expect(result.task.status).toBe("failed");
    expect(result.task.failCode).toBe("PUBLISH_RATE_LIMITED_NO_RETRY");
    expect(result.task.retryable).toBe(false);
    expect(result.initCalls).toBe(1);
    expect(metrics.get(METRIC_NAMES.publishTaskTotal, { platform: "tiktok", status: "failed" })).toBe(1);
  });

  it("人工重试被拒（retryable=false），不存在自动 re-init 路径", async () => {
    const { repo, lock, service } = setup();
    const task = await createTask(service, repo);
    const adapter = createMockAdapter("tiktok", { initError: { httpStatus: 429, code: "rate_limited" } });
    await runPublishTask(ctx, task, { repo, adapter, lock, sleep: async () => {} });

    await expect(service.retry(ctx, task.taskId)).rejects.toThrow(/不可自动重试|只有 failed/);
  });
});

describe("闭环断言 5：published 后由采集器写入 raw 行（3 分钟窗口内）", () => {
  it("outbox 事件被采集器消费，生成指标行且 lag < 180s", async () => {
    const { repo, lock, service } = setup();
    const task = await createTask(service, repo);
    const clock = { t: 1_800_000_000_000 };
    const metrics = new MetricsRegistry();

    const result = await runPublishTask(ctx, task, {
      repo,
      adapter: createMockAdapter("tiktok"),
      lock,
      sleep: async () => {},
      metrics,
      now: () => clock.t
    });
    expect(result.task.status).toBe("published");

    const events = await repo.listOutbox(ctx.tenantId);
    expect(events.map((e) => e.type)).toContain("task.published");

    clock.t += 30_000; // 30 秒后采集
    const sink = new InMemoryMetricSink();
    const collected = collectPublishedMetrics(events, { sink, metrics, now: () => clock.t });

    expect(collected.rowsWritten).toBe(1);
    expect(collected.lagMs).toBeLessThanOrEqual(180_000);
    expect(sink.rows()[0]?.workId).toBe(task.taskId);
    expect(sink.rows()[0]?.platform).toBe("tiktok");
  });
});

describe("闭环断言 6：每步都有 trace_id，可按 task_id 反查", () => {
  it("一次成功发布产生 ≥6 个 span，且 trace_id 一致", async () => {
    const { repo, lock, service } = setup();
    const task = await createTask(service, repo);
    const traces = new TraceRecorder();

    const result = await runPublishTask(ctx, task, {
      repo,
      adapter: createMockAdapter("tiktok"),
      lock,
      sleep: async () => {},
      traces
    });

    const spans = traces.byTaskId(task.taskId);
    const steps = spans.map((s) => s.step);
    expect(spans.length).toBeGreaterThanOrEqual(6);
    expect(new Set(spans.map((s) => s.traceId)).size).toBe(1);
    for (const required of ["acquire_lock", "validate_creator", "init_publish", "persist_platform_ref", "poll_status", "terminal"]) {
      expect(steps).toContain(required);
    }
    expect(traces.byTraceId(result.traceId).length).toBe(spans.length);
  });
});

describe("闭环断言 2 升级：20 并发同账号", () => {
  it("20 个并发任务只有 1 个进入发布执行", async () => {
    const { repo, lock, service } = setup();
    const task = await createTask(service, repo);
    const adapter = createMockAdapter("tiktok");
    let executed = 0;
    const wrapped = { ...adapter, async initPublish(input: Parameters<typeof adapter.initPublish>[0]) {
      executed += 1;
      return adapter.initPublish(input);
    } };

    const results = await Promise.all(
      Array.from({ length: 20 }, () => runPublishTask(ctx, task, { repo, adapter: wrapped, lock, sleep: async () => {} }))
    );

    expect(results.filter((r) => !r.skippedByLock)).toHaveLength(1);
    expect(executed).toBe(1);
  });
});
