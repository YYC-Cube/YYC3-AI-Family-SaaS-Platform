import type { Platform, TaskStage, TaskStatus, FailCode } from "@yyc3/contracts";
import { withTenantTx, type TenantTxClient, type TenantTxRunner } from "./tenant-tx";
import type { OutboxEvent, PublishRepository, PublishTaskRecord } from "./repo";

/** Prisma 行 → 领域记录（列名 snake_case 已在 Prisma 层映射）。 */
interface TaskRow {
  id: string;
  tenantId: string;
  accountId: string;
  platform: string;
  status: string;
  stage: string;
  platformRef: string | null;
  platformPostId: string | null;
  pollAttempts: number;
  failCode: string | null;
  retryable: boolean;
  idempotencyKey: string;
  contentHash: string;
  createdAt: Date;
}

function toRecord(row: TaskRow): PublishTaskRecord {
  return {
    taskId: row.id,
    tenantId: row.tenantId,
    accountId: row.accountId,
    platform: row.platform as Platform,
    status: row.status as TaskStatus,
    stage: row.stage as TaskStage,
    platformRef: row.platformRef,
    platformPostId: row.platformPostId,
    pollAttempts: row.pollAttempts,
    failCode: row.failCode as FailCode | null,
    retryable: row.retryable,
    idempotencyKey: row.idempotencyKey,
    contentHash: row.contentHash,
    createdAt: row.createdAt.toISOString()
  };
}

/** Prisma 客户端的最小面（避免把 @prisma/client 类型泄漏到领域层）。 */
export interface PrismaLike extends TenantTxRunner {
  publishTask: {
    findFirst(args: unknown): Promise<TaskRow | null>;
    create(args: unknown): Promise<TaskRow>;
    updateMany(args: unknown): Promise<{ count: number }>;
    count(args: unknown): Promise<number>;
  };
  outboxEvent: {
    create(args: unknown): Promise<{ id: string }>;
    findMany(args: unknown): Promise<Array<{ id: string; tenantId: string; aggregateId: string; type: string; payload: unknown; publishedAt: Date | null }>>;
  };
  $queryRawUnsafe<T>(sql: string, ...values: unknown[]): Promise<T>;
}

interface TxScoped {
  publishTask: PrismaLike["publishTask"];
  outboxEvent: PrismaLike["outboxEvent"];
}

/**
 * Prisma 版仓储。所有方法显式携带 tenantId，**并且**每次都通过 withTenantTx 设置 RLS 变量。
 * 两道防线：代码层显式传参（code review 可见）+ 数据库层 RLS（遗漏时返回空集）。
 */
export class PrismaPublishRepository implements PublishRepository {
  constructor(private readonly prisma: PrismaLike) {}

  async withTx<T>(tenantId: string, fn: (tx: PublishRepository) => Promise<T>): Promise<T> {
    return withTenantTx(this.prisma, tenantId, async (tx) => {
      const scoped = tx as unknown as TxScoped;
      const repo = this.scopedRepository(scoped);
      return fn(repo);
    });
  }

  private scopedRepository(tx: TxScoped): PublishRepository {
    const self = this;
    return {
      withTx: (tenantId, fn) => self.withTx(tenantId, fn),
      findByIdempotencyKey: (tenantId, key) => self.findByIdempotencyKeyOn(tx, tenantId, key),
      findById: (tenantId, taskId) => self.findByIdOn(tx, tenantId, taskId),
      insertTask: (tenantId, record) => self.insertTaskOn(tx, tenantId, record),
      updateTask: (tenantId, taskId, patch) => self.updateTaskOn(tx, tenantId, taskId, patch),
      countPublishesInWindow: (tenantId, accountId, platform, sinceIso) =>
        self.countPublishesInWindowOn(tx, tenantId, accountId, platform, sinceIso),
      appendOutbox: (tenantId, event) => self.appendOutboxOn(tx, tenantId, event),
      listOutbox: (tenantId) => self.listOutboxOn(tx, tenantId),
      // 解析发生在租户上下文建立之前，事务内委托外部实现（不触碰 scoped RLS 客户端）
      findTenantIdByUserId: (userId) => self.findTenantIdByUserId(userId)
    };
  }

  // ---- 单方法：每个都在自己的租户事务中执行（未在 withTx 内调用时的安全路径）
  async findByIdempotencyKey(tenantId: string, key: string) {
    return this.withTx(tenantId, (tx) => tx.findByIdempotencyKey(tenantId, key));
  }

  async findById(tenantId: string, taskId: string) {
    return this.withTx(tenantId, (tx) => tx.findById(tenantId, taskId));
  }

  async insertTask(tenantId: string, record: PublishTaskRecord) {
    return this.withTx(tenantId, (tx) => tx.insertTask(tenantId, record));
  }

  async updateTask(tenantId: string, taskId: string, patch: Partial<PublishTaskRecord>) {
    return this.withTx(tenantId, (tx) => tx.updateTask(tenantId, taskId, patch));
  }

  async countPublishesInWindow(tenantId: string, accountId: string, platform: Platform, sinceIso: string) {
    return this.withTx(tenantId, (tx) => tx.countPublishesInWindow(tenantId, accountId, platform, sinceIso));
  }

  async appendOutbox(tenantId: string, event: OutboxEvent) {
    return this.withTx(tenantId, (tx) => tx.appendOutbox(tenantId, event));
  }

  async listOutbox(tenantId: string) {
    return this.withTx(tenantId, (tx) => tx.listOutbox(tenantId));
  }

  /**
   * 按 userId 解析权威租户（DOC-07 §1.2）。
   * tenant_members 处于 FORCE RLS，而解析发生在租户上下文建立之前 —— 应用角色
   * 直接查表会被默认拒绝（实证）。走迁移 0002 的 SECURITY DEFINER 函数
   * resolve_tenant_id（唯一受控出口，参数化绑定），表级 RLS 红线不动。
   * 非 UUID 输入由 PG 抛错 → 调用方（gateway）fail closed。
   */
  async findTenantIdByUserId(userId: string): Promise<string | null> {
    const rows = await this.prisma.$queryRawUnsafe<Array<{ resolve_tenant_id: string | null }>>(
      "SELECT resolve_tenant_id($1::uuid)",
      userId
    );
    return rows[0]?.resolve_tenant_id ?? null;
  }

  // ---- 事务内实现（必须是唯一的写库入口）
  private async findByIdempotencyKeyOn(tx: TxScoped, tenantId: string, key: string): Promise<PublishTaskRecord | null> {
    const row = await tx.publishTask.findFirst({ where: { tenantId, idempotencyKey: key } });
    return row ? toRecord(row) : null;
  }

  private async findByIdOn(tx: TxScoped, tenantId: string, taskId: string): Promise<PublishTaskRecord | null> {
    const row = await tx.publishTask.findFirst({ where: { id: taskId, tenantId } });
    return row ? toRecord(row) : null;
  }

  private async insertTaskOn(tx: TxScoped, tenantId: string, record: PublishTaskRecord): Promise<void> {
    if (record.tenantId !== tenantId) throw new Error("跨租户写入被拒绝: insertTask");
    await tx.publishTask.create({
      data: {
        id: record.taskId,
        tenantId,
        accountId: record.accountId,
        platform: record.platform,
        status: record.status,
        stage: record.stage,
        platformRef: record.platformRef,
        platformPostId: record.platformPostId,
        pollAttempts: record.pollAttempts,
        failCode: record.failCode,
        retryable: record.retryable,
        idempotencyKey: record.idempotencyKey,
        contentHash: record.contentHash
      }
    });
  }

  private async updateTaskOn(
    tx: TxScoped,
    tenantId: string,
    taskId: string,
    patch: Partial<PublishTaskRecord>
  ): Promise<void> {
    const result = await tx.publishTask.updateMany({ where: { id: taskId, tenantId }, data: patch });
    if (result.count === 0) throw new Error("任务不存在或跨租户访问");
  }

  private async countPublishesInWindowOn(
    tx: TxScoped,
    tenantId: string,
    accountId: string,
    platform: Platform,
    sinceIso: string
  ): Promise<number> {
    return tx.publishTask.count({
      where: { tenantId, accountId, platform, createdAt: { gte: new Date(sinceIso) }, status: { not: "cancelled" } }
    });
  }

  private async appendOutboxOn(tx: TxScoped, tenantId: string, event: OutboxEvent): Promise<void> {
    if (event.tenantId !== tenantId) throw new Error("跨租户写入被拒绝: appendOutbox");
    await tx.outboxEvent.create({
      data: {
        id: event.id,
        tenantId,
        aggregateId: event.aggregateId,
        type: event.type,
        payload: event.payload as object
      }
    });
  }

  private async listOutboxOn(tx: TxScoped, tenantId: string): Promise<OutboxEvent[]> {
    const rows = await tx.outboxEvent.findMany({ where: { tenantId } });
    return rows.map((r) => ({
      id: r.id,
      tenantId: r.tenantId,
      aggregateId: r.aggregateId,
      type: r.type,
      payload: (r.payload ?? {}) as Record<string, unknown>,
      publishedAt: r.publishedAt ? r.publishedAt.toISOString() : null
    }));
  }
}
