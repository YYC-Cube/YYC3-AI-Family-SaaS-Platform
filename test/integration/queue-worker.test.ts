/**
 * 队列端到端集成（冻结移交项 H-7）：真实 Redis + BullMQ → runPublishTask 全链。
 *
 * 需要：RUN_INTEGRATION=1 且 REDIS_URL（docker compose -f docker-compose.dev.yml up -d）。
 * 未设置时整体跳过（与 db-rls / redis-lock 同一纪律）。
 *
 * 用例 1：入队（按平台拆分）→ worker 消费 → 任务推进 published → 积压归零。
 * 用例 2：账号锁被预占 → 第一次 skippedByLock → 指数退避重排 → 锁释放后成功。
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import Redis from "ioredis";
import { Worker } from "bullmq";
import {
  BullMQPublishQueue,
  InMemoryPublishRepository,
  PLATFORMS,
  RedisAccountLock,
  publishQueueName,
  type PublishJobData,
  type PublishTaskRecord
} from "@yyc3/publish-core";
import { createMockAdapter } from "@yyc3/platform-adapters";
import { processPublishJob } from "../../apps/workers/publish-worker/src/queue-consumer";

const RUN = process.env.RUN_INTEGRATION === "1" && !!process.env.REDIS_URL;
const REDIS_URL = process.env.REDIS_URL ?? "redis://127.0.0.1:56379";
const d = RUN ? describe : describe.skip;

const TENANT = "3a111111-1111-4111-8111-111111111111";

const makeTask = (taskId: string, accountId: string, platform: "tiktok" | "youtube" | "instagram"): PublishTaskRecord => ({
  taskId,
  tenantId: TENANT,
  accountId,
  platform,
  status: "pending",
  stage: "queued",
  platformRef: null,
  platformPostId: null,
  pollAttempts: 0,
  failCode: null,
  retryable: false,
  idempotencyKey: "q-key-" + taskId,
  contentHash: "q-hash-" + taskId,
  createdAt: new Date().toISOString()
});

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

async function waitFor(predicate: () => Promise<boolean>, timeoutMs: number, what: string): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await predicate()) return;
    await sleep(150);
  }
  throw new Error("等待超时: " + what);
}

d("队列端到端（H-7）", () => {
  let redis: Redis;
  let queue: BullMQPublishQueue;
  let repo: InMemoryPublishRepository;
  let lock: RedisAccountLock;

  beforeAll(() => {
    redis = new Redis(REDIS_URL, { maxRetriesPerRequest: null });
    queue = new BullMQPublishQueue(redis as never);
    repo = new InMemoryPublishRepository();
    lock = new RedisAccountLock(redis);
  });

  afterAll(async () => {
    // 清理本测试产生的 BullMQ 与账号锁 keys（前缀限定，不影响并行测试）
    for (const pattern of ["bull:publish-*", "publish_lock:acct-q-*"]) {
      const keys = await redis.keys(pattern);
      if (keys.length > 0) await redis.del(...keys);
    }
    await queue.close();
    redis.disconnect();
  });

  const startWorkers = () => {
    // 每平台独立 Worker（bullmq 6.7.13 多队列数组不拾取 job，与 main.ts 同构）
    const workers = PLATFORMS.map(
      (platform) =>
        new Worker<PublishJobData>(
          publishQueueName(platform),
          (job) =>
            processPublishJob(job, {
              repo,
              lock,
              adapterFor: (p) => createMockAdapter(p as never),
              queue,
              sleep: async () => {}
            }),
          { connection: redis }
        )
    );
    workers.forEach((w) => {
      w.on("failed", (job, err) => console.error("[queue-worker] job failed:", job?.id, err.message));
      w.on("error", (err) => console.error("[queue-worker] worker error:", err.message));
    });
    return workers;
  };

  const published = (taskId: string) => async () =>
    (await repo.findById(TENANT, taskId))?.status === "published";

  it("入队（按平台拆分）→ worker 消费 → published，积压归零", async () => {
    const t1 = makeTask("q-t1", "acct-q1", "tiktok");
    const t2 = makeTask("q-t2", "acct-q2", "youtube");
    await repo.insertTask(TENANT, t1);
    await repo.insertTask(TENANT, t2);
    await queue.enqueue({ taskId: t1.taskId, tenantId: TENANT, platform: "tiktok", attempt: 0 });
    await queue.enqueue({ taskId: t2.taskId, tenantId: TENANT, platform: "youtube", attempt: 0 });

    const workers = startWorkers();
    try {
      await waitFor(published(t1.taskId), 15_000, "t1 published");
      await waitFor(published(t2.taskId), 15_000, "t2 published");
      const depths = await queue.depths();
      expect(depths.every((r) => r.depth === 0)).toBe(true);
    } finally {
      await Promise.all(workers.map((w) => w.close()));
    }
  }, 20_000);

  it("账号锁被占 → skippedByLock → 指数退避重排 → 成功", async () => {
    const accountId = "acct-q-lock";
    const t3 = makeTask("q-t3", accountId, "tiktok");
    await repo.insertTask(TENANT, t3);
    // 预占账号锁 1.5s（key 约定与 RedisAccountLock 一致：publish_lock:{accountId}）
    await redis.set("publish_lock:" + accountId, "test-holder", "PX", 1500, "NX");
    await queue.enqueue({ taskId: t3.taskId, tenantId: TENANT, platform: "tiktok", attempt: 0 });

    const workers = startWorkers();
    try {
      // 第一次处理（attempt=0）应 skippedByLock 并重排 attempt=1（delay 1s），
      // 锁 1.5s 后过期 → 重试成功 → published。
      await waitFor(published(t3.taskId), 15_000, "t3 published after requeue");
      // 重排 job 已被消费，队列无残留积压
      const depths = await queue.depths();
      expect(depths.every((r) => r.depth === 0)).toBe(true);
    } finally {
      await Promise.all(workers.map((w) => w.close()));
    }
  }, 25_000);
});
