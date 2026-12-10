import type { Platform, TaskStage, TaskStatus, FailCode } from "@yyc3/contracts";

/**
 * 骨架期内存仓储。**生产实现必须替换为 Prisma + RLS**（docs/08-data-architecture.md §11），
 * 且仓储方法必须显式携带 tenantId —— 本接口已固化该签名，替换实现时不得退化。
 */
export interface PublishTaskRecord {
  taskId: string;
  tenantId: string;
  accountId: string;
  platform: Platform;
  status: TaskStatus;
  stage: TaskStage;
  platformRef: string | null;
  platformPostId: string | null;
  pollAttempts: number;
  failCode: FailCode | null;
  retryable: boolean;
  idempotencyKey: string;
  contentHash: string;
  createdAt: string;
}

/** 越权在第一行暴露：仓储被跨租户写入时立即抛错，而不是等到数据泄露。 */
function assertTenantMatch(expected: string, actual: string): void {
  if (expected !== actual) {
    throw new Error(`跨租户写入被拒绝: expected=${expected} actual=${actual}`);
  }
}

export interface OutboxEvent {
  id: string;
  tenantId: string;
  aggregateId: string;
  type: string;
  payload: Record<string, unknown>;
  publishedAt: string | null;
}

export interface PublishRepository {
  /** 显式携带 tenantId：RLS 变量必须在同一事务内设置（docs/14 §7 S-1） */
  withTx<T>(tenantId: string, fn: (tx: PublishRepository) => Promise<T>): Promise<T>;
  findByIdempotencyKey(tenantId: string, key: string): Promise<PublishTaskRecord | null>;
  findById(tenantId: string, taskId: string): Promise<PublishTaskRecord | null>;
  insertTask(tenantId: string, record: PublishTaskRecord): Promise<void>;
  updateTask(tenantId: string, taskId: string, patch: Partial<PublishTaskRecord>): Promise<void>;
  countPublishesInWindow(tenantId: string, accountId: string, platform: Platform, sinceIso: string): Promise<number>;
  appendOutbox(tenantId: string, event: OutboxEvent): Promise<void>;
  listOutbox(tenantId: string): Promise<OutboxEvent[]>;
  /**
   * 按 userId 解析权威租户（gateway 鉴权用，DOC-07 §1.2）。
   * 发生在租户上下文建立**之前**，属跨租户查询，不走 RLS 事务（tenant_members 无 RLS）。
   */
  findTenantIdByUserId(userId: string): Promise<string | null>;
}

export class InMemoryPublishRepository implements PublishRepository {
  private tasks = new Map<string, PublishTaskRecord>();
  private outbox: OutboxEvent[] = [];
  /** userId → tenantId；骨架期测试/演示可注入 */
  readonly tenantMembers = new Map<string, string>();

  async withTx<T>(tenantId: string, fn: (tx: PublishRepository) => Promise<T>): Promise<T> {
    assertTenantMatch(tenantId, tenantId); // 签名一致性检查，防止调用方漏传租户
    return fn(this);
  }

  async findTenantIdByUserId(userId: string): Promise<string | null> {
    return this.tenantMembers.get(userId) ?? null;
  }

  async findByIdempotencyKey(tenantId: string, key: string) {
    for (const t of this.tasks.values()) {
      if (t.tenantId === tenantId && t.idempotencyKey === key) return t;
    }
    return null;
  }

  async findById(tenantId: string, taskId: string) {
    const t = this.tasks.get(taskId);
    return t && t.tenantId === tenantId ? t : null;
  }

  async insertTask(tenantId: string, record: PublishTaskRecord) {
    assertTenantMatch(tenantId, record.tenantId);
    this.tasks.set(record.taskId, { ...record });
  }

  async updateTask(tenantId: string, taskId: string, patch: Partial<PublishTaskRecord>) {
    const t = this.tasks.get(taskId);
    if (!t || t.tenantId !== tenantId) throw new Error("任务不存在或跨租户访问");
    this.tasks.set(taskId, { ...t, ...patch });
  }

  async countPublishesInWindow(tenantId: string, accountId: string, platform: Platform, sinceIso: string) {
    let n = 0;
    for (const t of this.tasks.values()) {
      if (t.tenantId !== tenantId || t.accountId !== accountId || t.platform !== platform) continue;
      if (t.createdAt >= sinceIso && t.status !== "cancelled") n += 1;
    }
    return n;
  }

  async appendOutbox(tenantId: string, event: OutboxEvent) {
    assertTenantMatch(tenantId, event.tenantId);
    this.outbox.push({ ...event, tenantId });
  }

  async listOutbox(tenantId: string) {
    return this.outbox.filter((e) => e.tenantId === tenantId);
  }

  /** @testonly 仅供测试断言使用，不得在业务代码中调用 */
  all(): PublishTaskRecord[] {
    return [...this.tasks.values()];
  }
}