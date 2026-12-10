import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { PrismaPublishRepository, withTenantTx } from "@yyc3/publish-core";

/**
 * 真实 PostgreSQL 上的 RLS 与仓储闭环（U-03 / U-04 关闭证据）。
 * 只在 RUN_INTEGRATION=1 且提供连接串时运行；否则整组跳过，保证 pnpm test 不受环境影响。
 */
const RUN = process.env.RUN_INTEGRATION === "1";
const ADMIN_URL = process.env.MIGRATE_DATABASE_URL ?? process.env.DATABASE_URL;
const APP_URL =
  process.env.APP_DATABASE_URL ??
  "postgresql://yyc3_app:yyc3_app_dev_only@127.0.0.1:55432/yyc3_platform";

const suite = RUN && ADMIN_URL ? describe : describe.skip;

let admin: PrismaClient;
let app: PrismaClient;
const tenantA = randomUUID();
const tenantB = randomUUID();
const userA = randomUUID();

suite("PostgreSQL RLS 与 Prisma 仓储（docs/08 §3、docs/14 §4.2）", () => {
  beforeAll(async () => {
    admin = new PrismaClient({ datasources: { db: { url: ADMIN_URL! } } });
    app = new PrismaClient({ datasources: { db: { url: APP_URL } } });

    // 用超级用户播种（超级用户 BYPASSRLS）
    for (const [id, slug] of [
      [tenantA, "tenant-a-" + tenantA.slice(0, 8)],
      [tenantB, "tenant-b-" + tenantB.slice(0, 8)]
    ] as const) {
      await admin.tenant.create({ data: { id, slug, plan: "free" } });
    }
    await admin.tenantMember.create({ data: { tenantId: tenantA, userId: userA, role: "owner" } });
  });

  afterAll(async () => {
    if (admin) {
      await admin.publishTask.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
      await admin.outboxEvent.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
      await admin.tenantMember.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
      await admin.tenant.deleteMany({ where: { id: { in: [tenantA, tenantB] } } });
      await admin.$disconnect();
    }
    if (app) await app.$disconnect();
  });

  it("未设置 app.tenant_id 时应用角色读不到任何行（RLS 默认拒绝）", async () => {
    const rows = await app.tenant.findMany({ where: { id: { in: [tenantA, tenantB] } } });
    expect(rows).toHaveLength(0);
  });

  it("表 owner 也被 FORCE RLS 约束：超级用户之外的连接无法绕过", async () => {
    const rls = await admin.$queryRawUnsafe<Array<{ relname: string; force: boolean }>>(
      "SELECT relname, relforcerowsecurity AS force FROM pg_class WHERE relname IN ('publish_tasks','outbox_events','tenants')"
    );
    expect(rls.length).toBe(3);
    for (const r of rls) expect(r.force).toBe(true);
  });

  it("withTenantTx 后只能看到本租户数据", async () => {
    const seenA = await withTenantTx(app as never, tenantA, async (tx) =>
      (tx as unknown as { tenant: { findMany: (a: unknown) => Promise<unknown[]> } }).tenant.findMany({
        where: { id: { in: [tenantA, tenantB] } }
      })
    );
    expect(seenA).toHaveLength(1);

    const seenB = await withTenantTx(app as never, tenantB, async (tx) =>
      (tx as unknown as { tenant: { findMany: (a: unknown) => Promise<unknown[]> } }).tenant.findMany({
        where: { id: { in: [tenantA, tenantB] } }
      })
    );
    expect(seenB).toHaveLength(1);
  });

  it("跨租户写入被 RLS 的 WITH CHECK 拒绝", async () => {
    const repo = new PrismaPublishRepository(app as never);
    await expect(
      repo.withTx(tenantA, (tx) =>
        tx.insertTask(tenantB, {
          taskId: randomUUID(),
          tenantId: tenantB,
          accountId: randomUUID(),
          platform: "tiktok",
          status: "pending",
          stage: "queued",
          platformRef: null,
          platformPostId: null,
          pollAttempts: 0,
          failCode: null,
          retryable: false,
          idempotencyKey: "cross-tenant-" + randomUUID(),
          contentHash: "h",
          createdAt: new Date().toISOString()
        })
      )
    ).rejects.toThrow();
  });

  it("Prisma 仓储端到端：写入 → 读取 → 更新 → outbox 事件", async () => {
    const repo = new PrismaPublishRepository(app as never);
    const taskId = randomUUID();
    const accountId = randomUUID();
    const idem = "idem-" + randomUUID();

    await repo.withTx(tenantA, async (tx) => {
      await tx.insertTask(tenantA, {
        taskId,
        tenantId: tenantA,
        accountId,
        platform: "tiktok",
        status: "pending",
        stage: "queued",
        platformRef: null,
        platformPostId: null,
        pollAttempts: 0,
        failCode: null,
        retryable: false,
        idempotencyKey: idem,
        contentHash: "content-hash",
        createdAt: new Date().toISOString()
      });
      await tx.appendOutbox(tenantA, {
        id: randomUUID(),
        tenantId: tenantA,
        aggregateId: taskId,
        type: "task.created",
        payload: { task_id: taskId },
        publishedAt: null
      });
    });

    const found = await repo.findByIdempotencyKey(tenantA, idem);
    expect(found?.taskId).toBe(taskId);

    await repo.updateTask(tenantA, taskId, { status: "processing", stage: "polling", platformRef: "ref-1" });
    const updated = await repo.findById(tenantA, taskId);
    expect(updated?.status).toBe("processing");
    expect(updated?.platformRef).toBe("ref-1");

    const events = await repo.listOutbox(tenantA);
    expect(events.some((e) => e.type === "task.created")).toBe(true);
  });

  it("DB 约束拦截非法 stage/status 组合：poll_timeout 必须带 platform_ref", async () => {
    const repo = new PrismaPublishRepository(app as never);
    await expect(
      repo.withTx(tenantA, (tx) =>
        tx.insertTask(tenantA, {
          taskId: randomUUID(),
          tenantId: tenantA,
          accountId: randomUUID(),
          platform: "tiktok",
          status: "failed",
          stage: "poll_timeout",
          platformRef: null, // 违反 chk_poll_timeout_has_ref
          platformPostId: null,
          pollAttempts: 8,
          failCode: "PUBLISH_POLL_TIMEOUT",
          retryable: false,
          idempotencyKey: "bad-" + randomUUID(),
          contentHash: "h",
          createdAt: new Date().toISOString()
        })
      )
    ).rejects.toThrow();
  });

  it("跨租户读取返回 null（不泄露存在性）", async () => {
    const repo = new PrismaPublishRepository(app as never);
    const taskId = randomUUID();
    await repo.withTx(tenantA, (tx) =>
      tx.insertTask(tenantA, {
        taskId,
        tenantId: tenantA,
        accountId: randomUUID(),
        platform: "youtube",
        status: "pending",
        stage: "queued",
        platformRef: null,
        platformPostId: null,
        pollAttempts: 0,
        failCode: null,
        retryable: false,
        idempotencyKey: "iso-" + randomUUID(),
        contentHash: "h",
        createdAt: new Date().toISOString()
      })
    );
    const fromB = await repo.findById(tenantB, taskId);
    expect(fromB).toBeNull();
  });

  it("租户解析函数（迁移 0002）：应用角色在 RLS 下经 resolve_tenant_id 命中成员租户", async () => {
    // 直接查表被 RLS 拒绝：tenant_members 策略在无 app.tenant_id 时以 22P02 报错
    // （current_setting 返回空串转 uuid 失败），而非静默空集 —— 同样阻断直查。
    await expect(app.tenantMember.findMany({ where: { userId: userA } })).rejects.toThrow();
    // SECURITY DEFINER 函数是唯一受控出口
    const rows = await app.$queryRawUnsafe<Array<{ resolve_tenant_id: string | null }>>(
      "SELECT resolve_tenant_id($1::uuid)",
      userA
    );
    expect(rows[0]?.resolve_tenant_id).toBe(tenantA);
    // 未注册用户 → null（不抛错）
    const missing = await app.$queryRawUnsafe<Array<{ resolve_tenant_id: string | null }>>(
      "SELECT resolve_tenant_id($1::uuid)",
      randomUUID()
    );
    expect(missing[0]?.resolve_tenant_id).toBeNull();
  });
});
