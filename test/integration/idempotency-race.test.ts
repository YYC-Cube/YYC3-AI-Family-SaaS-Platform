/**
 * 持久层幂等兜底集成（风险②缓解的实证）：双副本并发同幂等键。
 *
 * 进程内 InMemoryIdempotencyGuard 只防同进程重放；两个独立 service 实例
 * （模拟双副本，各自 guard 互不可知）并发提交同 (tenant, idempotency_key) 时，
 * 由 schema 唯一索引 (tenant_id, idempotency_key) 的 P2002 冲突转为幂等重放，
 * 两副本必须返回同一 task_ids，且库中只有一行。
 *
 * 需要：RUN_INTEGRATION=1 与 MIGRATE_DATABASE_URL / APP_DATABASE_URL。
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { InMemoryAccountLock, PrismaPublishRepository, StaticQuotaRegistry } from "@yyc3/publish-core";
import type { TenantContext } from "@yyc3/tenant-context";
import { PublishService } from "../../apps/api/src/service";

const RUN = process.env.RUN_INTEGRATION === "1" && !!process.env.MIGRATE_DATABASE_URL;
const d = RUN ? describe : describe.skip;

const ADMIN_URL = process.env.MIGRATE_DATABASE_URL!;
const APP_URL = process.env.APP_DATABASE_URL ?? process.env.DATABASE_URL!;
const TENANT = "5c111111-1111-4111-8111-111111111111";
const ACCOUNT = "5c333333-3333-4333-8333-333333333333";

const ctx: TenantContext = { tenantId: TENANT, userId: "5c222222-2222-4222-8222-222222222222", roles: ["owner"], requestId: "idem-race" };

const body = {
  idempotency_key: "race-" + randomUUID(),
  content: { title: "idem race", hashtags: [], media: [{ media_id: "m1", type: "video" }] },
  targets: [{ account_id: ACCOUNT, platform: "tiktok" }],
  schedule: { mode: "now", jitter_seconds: 0 }
};

let admin: PrismaClient;
let replicaA: PublishService;
let replicaB: PublishService;
let appPrisma: PrismaClient;

d("持久层幂等兜底（双副本并发）", () => {
  beforeAll(async () => {
    admin = new PrismaClient({ datasources: { db: { url: ADMIN_URL } } });
    appPrisma = new PrismaClient({ datasources: { db: { url: APP_URL } } });
    await admin.tenant.create({ data: { id: TENANT, slug: "idem-race", plan: "free" } });
    const repo = new PrismaPublishRepository(appPrisma);
    // 两个 service 实例 = 两个副本：各自进程内幂等 guard 互不可知
    replicaA = new PublishService({ repo, quota: new StaticQuotaRegistry(), lock: new InMemoryAccountLock() });
    replicaB = new PublishService({ repo, quota: new StaticQuotaRegistry(), lock: new InMemoryAccountLock() });
  });

  afterAll(async () => {
    await admin.publishTask.deleteMany({ where: { tenantId: TENANT } });
    await admin.outboxEvent.deleteMany({ where: { tenantId: TENANT } });
    await admin.tenantMember.deleteMany({ where: { tenantId: TENANT } });
    await admin.tenant.deleteMany({ where: { id: TENANT } });
    await admin.$disconnect();
    await appPrisma.$disconnect();
  });

  it("并发同幂等键：P2002 转幂等重放，两副本返回同 task_ids 且库中仅一行", async () => {
    const [a, b] = await Promise.all([replicaA.createTasks(ctx, body), replicaB.createTasks(ctx, body)]);
    const idsA = a.value.task_ids;
    expect(idsA).toHaveLength(1);
    expect(b.value.task_ids).toEqual(idsA); // 副本 B 经唯一索引兜底查回副本 A 的任务
    const rows = await admin.publishTask.findMany({ where: { tenantId: TENANT, idempotencyKey: body.idempotency_key } });
    expect(rows).toHaveLength(1);
  }, 20_000);

  it("串行同幂等键（同副本）：进程内 guard 直接重放，结果一致", async () => {
    const body2 = { ...body, idempotency_key: "race-serial-" + randomUUID() };
    const first = await replicaA.createTasks(ctx, body2);
    const second = await replicaA.createTasks(ctx, body2);
    expect(second.value.task_ids).toEqual(first.value.task_ids);
    expect(second.replayed).toBe(true); // 进程内 guard 命中
    const rows = await admin.publishTask.findMany({ where: { tenantId: TENANT, idempotencyKey: body2.idempotency_key } });
    expect(rows).toHaveLength(1);
  }, 20_000);
});
