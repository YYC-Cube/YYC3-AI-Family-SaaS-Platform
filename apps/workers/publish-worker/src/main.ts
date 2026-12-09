import { InMemoryAccountLock } from "@yyc3/publish-core";
import { createMockAdapter } from "@yyc3/platform-adapters";
import type { TenantContext } from "@yyc3/tenant-context";
import { InMemoryPublishRepository } from "@yyc3/publish-core";
import { runPublishTask } from "./pipeline";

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

console.log(JSON.stringify({ status: result.task.status, stage: result.task.stage, initCalls: result.initCalls, pollCalls: result.pollCalls }));
