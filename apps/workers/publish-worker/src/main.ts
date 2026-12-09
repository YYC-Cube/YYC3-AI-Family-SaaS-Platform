/**
 * publish-worker 入口。
 *
 *   - 有 REDIS_URL：队列消费模式（冻结移交项 H-7 落地）——监听 publish-* 队列，
 *     job → processPublishJob（skippedByLock 自动指数退避重排）；
 *     每 10s 上报 queue_depth（H-7 验收信号：按平台可观测积压）。
 *   - 无 REDIS_URL：骨架期 demo（内存 repo + mock adapter 单任务直跑，行为不变）。
 */
import { PrismaClient } from "@prisma/client";
import Redis from "ioredis";
import { Worker, type Job } from "bullmq";
import {
  InMemoryAccountLock,
  InMemoryPublishRepository,
  PLATFORMS,
  backendOf,
  createAccountLock,
  createPublishQueue,
  createPublishRepository,
  publishQueueName,
  type PublishJobData
} from "@yyc3/publish-core";
import { createMockAdapter } from "@yyc3/platform-adapters";
import type { TenantContext } from "@yyc3/tenant-context";
import { METRIC_NAMES, metrics } from "@yyc3/observability";
import { runPublishTask } from "./pipeline";
import { processPublishJob } from "./queue-consumer";

const env = process.env;

if (!env.REDIS_URL) {
  // —— 骨架期 demo：内存 repo 直跑一个任务（保持冻结基线行为）——
  const repo = new InMemoryPublishRepository();
  const lock = new InMemoryAccountLock();
  const ctx: TenantContext = {
    tenantId: "11111111-1111-4111-8111-111111111111",
    userId: "22222222-2222-4222-8222-222222222222",
    roles: ["worker"],
    requestId: "worker-demo"
  };

  const task = {
    taskId: "t_demo",
    tenantId: ctx.tenantId,
    accountId: "a_demo",
    platform: "tiktok" as const,
    status: "pending" as const,
    stage: "queued" as const,
    platformRef: null,
    platformPostId: null,
    pollAttempts: 0,
    failCode: null,
    retryable: false,
    idempotencyKey: "demo-key-0001",
    contentHash: "demo-hash",
    createdAt: new Date().toISOString()
  };

  await repo.insertTask(ctx.tenantId, task);
  const result = await runPublishTask(ctx, task, {
    repo,
    adapter: createMockAdapter("tiktok"),
    lock,
    sleep: async () => {}
  });

  console.log(
    JSON.stringify({
      status: result.task.status,
      stage: result.task.stage,
      initCalls: result.initCalls,
      pollCalls: result.pollCalls
    })
  );
  process.exit(0);
}

// —— 队列消费模式（H-7）——
// BullMQ 要求 maxRetriesPerRequest: null
const connection = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null });
const prisma = env.DATABASE_URL ? new PrismaClient() : undefined;

const repo = createPublishRepository(env, { prisma: prisma as never, redis: connection as never });
const lock = createAccountLock(env, { prisma: prisma as never, redis: connection as never });
const queue = createPublishQueue(env, { redis: connection as never });

console.log("worker backend:", JSON.stringify(backendOf(env, { prisma: prisma as never, redis: connection as never })));

// 每平台独立 Worker（bullmq 6.7.13 的多队列数组/glob 模式不拾取 job，单队列模式可靠；
// 平台集合为 contracts 固定枚举）
const processOne = (job: Job<PublishJobData>) =>
  processPublishJob(job, {
    repo,
    lock,
    adapterFor: (platform) => createMockAdapter(platform as never),
    queue,
    sleep: (ms) => new Promise<void>((resolve) => setTimeout(resolve, ms))
  });

const workers = PLATFORMS.map(
  (platform) => new Worker<PublishJobData>(publishQueueName(platform), processOne, { connection })
);

workers.forEach((w) =>
  w.on("failed", (job, err) => {
    console.error("publish job failed:", job?.id, err.message);
  })
);

// H-7 验收信号：按平台可观测积压（waiting + delayed → queue_depth gauge）
const depthTimer = setInterval(() => {
  void queue
    .depths()
    .then((rows) =>
      rows.forEach((r) => metrics.set(METRIC_NAMES.queueDepth, r.depth, { platform: r.platform }))
    )
    .catch(() => {});
}, 10_000);

const shutdown = async () => {
  clearInterval(depthTimer);
  await Promise.all(workers.map((w) => w.close()));
  await queue.close();
  await prisma?.$disconnect();
  connection.disconnect();
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

console.log("publish-worker: queue mode, listening on " + PLATFORMS.map(publishQueueName).join(","));
