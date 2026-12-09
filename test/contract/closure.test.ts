import { describe, expect, it } from "vitest";
import type { CreatePublishTaskRequest } from "@yyc3/contracts";
import { InMemoryAccountLock, MAX_POLL_ATTEMPTS, StaticQuotaRegistry } from "@yyc3/publish-core";
import { createMockAdapter } from "@yyc3/platform-adapters";
import type { TenantContext } from "@yyc3/tenant-context";
import { InMemoryPublishRepository, type PublishTaskRecord } from "@yyc3/publish-core";
import { AppError, PublishService } from "../../apps/api/src/service";
import { runPublishTask } from "../../apps/workers/publish-worker/src/pipeline";

/**
 * DOC-14 §4.2 的闭环断言：把"文档里写的铁律"变成会失败的测试。
 * 任何一条失败，说明 docs/06、docs/08、docs/09 中的相应结论已经不成立。
 */

const ctxA: TenantContext = {
  tenantId: "11111111-1111-4111-8111-111111111111",
  userId: "u-a",
  roles: ["owner"],
  requestId: "req-a"
};
const ctxB: TenantContext = { ...ctxA, tenantId: "33333333-3333-4333-8333-333333333333", userId: "u-b" };

function makeService() {
  const repo = new InMemoryPublishRepository();
  const lock = new InMemoryAccountLock();
  const quota = new StaticQuotaRegistry();
  const service = new PublishService({ repo, quota, lock });
  return { repo, lock, quota, service };
}

function req(overrides: Partial<CreatePublishTaskRequest> = {}): CreatePublishTaskRequest {
  return {
    idempotency_key: "tenant-a:batch-001:acct-9c2e:tiktok",
    content: { title: "Summer Collection", hashtags: ["#summer"], media: [{ media_id: "m1", type: "video" }] },
    targets: [{ account_id: "acct-9c2e", platform: "tiktok" }],
    schedule: { mode: "now", jitter_seconds: 0 },
    ...overrides
  } as CreatePublishTaskRequest;
}

function asTask(record: PublishTaskRecord) {
  return record;
}

describe("闭环断言 A：幂等只落一条任务（DOC-07 §5）", () => {
  it("同 key 重复提交返回同一批 task_ids，且仓储只有一条记录", async () => {
    const { service, repo } = makeService();
    const first = await service.createTasks(ctxA, req());
    const second = await service.createTasks(ctxA, req());

    expect(first.replayed).toBe(false);
    expect(second.replayed).toBe(true);
    expect(second.value.task_ids).toEqual(first.value.task_ids);
    expect(repo.all()).toHaveLength(1);
  });

  it("同 key 不同请求体 → IDEMPOTENCY_KEY_CONFLICT", async () => {
    const { service } = makeService();
    await service.createTasks(ctxA, req());
    await expect(
      service.createTasks(ctxA, req({ content: { title: "changed", hashtags: [], media: [{ media_id: "m2", type: "video" }] } }))
    ).rejects.toThrow(/幂等键冲突/);
  });

  it("创建任务时写入 outbox（业务写入与事件同事务语义）", async () => {
    const { service, repo } = makeService();
    await service.createTasks(ctxA, req());
    const events = await repo.listOutbox(ctxA.tenantId);
    expect(events).toHaveLength(1);
    expect(events[0]?.type).toBe("task.created");
  });
});

describe("闭环断言 B：同账号串行（DOC-06 §2.4）", () => {
  it("并发两条同账号任务，只有一条真正执行发布", async () => {
    const { service, repo, lock } = makeService();
    const created = await service.createTasks(ctxA, req());
    const taskId = created.value.task_ids[0]!;
    const task = asTask((await repo.findById(ctxA.tenantId, taskId))!);

    const adapter = createMockAdapter("tiktok");
    const deps = { repo, adapter, lock, sleep: async () => {} };

    const [r1, r2] = await Promise.all([runPublishTask(ctxA, task, deps), runPublishTask(ctxA, task, deps)]);

    const started = [r1, r2].filter((r) => !r.skippedByLock);
    const skipped = [r1, r2].filter((r) => r.skippedByLock);
    expect(started).toHaveLength(1);
    expect(skipped).toHaveLength(1);
    expect(r1.initCalls + r2.initCalls).toBe(1);
  });
});

describe("闭环断言 C：轮询超时保留句柄且绝不重新 init（P0 铁律之二）", () => {
  it("平台一直返回 processing → failed + stage=poll_timeout，platform_ref 仍在，init 只调用一次", async () => {
    const { service, repo, lock } = makeService();
    const created = await service.createTasks(ctxA, req());
    const task = asTask((await repo.findById(ctxA.tenantId, created.value.task_ids[0]!))!);

    const adapter = createMockAdapter("tiktok", {
      pollScript: Array.from({ length: MAX_POLL_ATTEMPTS + 3 }, () => ({ state: "processing" as const }))
    });

    const result = await runPublishTask(ctxA, task, { repo, adapter, lock, sleep: async () => {} });

    expect(result.task.status).toBe("failed");
    expect(result.task.stage).toBe("poll_timeout");
    expect(result.task.failCode).toBe("PUBLISH_POLL_TIMEOUT");
    expect(result.task.platformRef).toBeTruthy();
    expect(result.initCalls).toBe(1);
  });

  it("对 poll_timeout 任务调用 retry 会被拒绝（不允许重新 init）", async () => {
    const { service, repo, lock } = makeService();
    const created = await service.createTasks(ctxA, req());
    const task = asTask((await repo.findById(ctxA.tenantId, created.value.task_ids[0]!))!);
    const adapter = createMockAdapter("tiktok", {
      pollScript: Array.from({ length: MAX_POLL_ATTEMPTS + 3 }, () => ({ state: "processing" as const }))
    });
    await runPublishTask(ctxA, task, { repo, adapter, lock, sleep: async () => {} });

    await expect(service.retry(ctxA, task.taskId)).rejects.toBeInstanceOf(AppError);
  });

  it("平台返回 published → status=published 且 stage=inbox_draft，并产生 task.published 事件", async () => {
    const { service, repo, lock } = makeService();
    const created = await service.createTasks(ctxA, req());
    const task = asTask((await repo.findById(ctxA.tenantId, created.value.task_ids[0]!))!);
    const result = await runPublishTask(ctxA, task, {
      repo,
      adapter: createMockAdapter("tiktok"),
      lock,
      sleep: async () => {}
    });

    expect(result.task.status).toBe("published");
    expect(result.task.stage).toBe("inbox_draft");
    const events = await repo.listOutbox(ctxA.tenantId);
    expect(events.map((e) => e.type)).toContain("task.published");
  });
});

describe("闭环断言 D：租户隔离（DOC-07 §4.2 404 语义）", () => {
  it("跨租户读取任务返回 RESOURCE_NOT_FOUND 而不是 403", async () => {
    const { service } = makeService();
    const created = await service.createTasks(ctxA, req());
    await expect(service.getTask(ctxB, created.value.task_ids[0]!)).rejects.toMatchObject({
      code: "RESOURCE_NOT_FOUND"
    });
  });

  it("配额预检把 YouTube 换算成项目级每日 6 次", async () => {
    const { service } = makeService();
    const created = await service.createTasks(ctxA, req({ targets: [{ account_id: "acct-yt", platform: "youtube" }] }));
    const item = created.value.quota_precheck[0];
    expect(item?.platform).toBe("youtube");
    expect(item?.remaining_today).toBe(6);
  });
});
