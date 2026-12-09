/**
 * 幂等守卫。队列层去重（BullMQ jobId）**只在 Job 存活期间有效**，
 * 因此幂等必须由持久层唯一索引兜底（docs/14-traceability-closure.md §7 S-2）。
 */
export interface IdempotencyRecord {
  key: string;
  tenantId: string;
  requestHash: string;
  response: unknown;
  createdAt: number;
  expiresAt: number;
}

export class IdempotencyConflictError extends Error {
  constructor(readonly key: string) {
    super(`幂等键冲突：同一 key 的请求体不一致 (${key})`);
    this.name = "IdempotencyConflictError";
  }
}

export interface IdempotencyGuard {
  run<T>(params: {
    tenantId: string;
    key: string;
    requestHash: string;
    now?: number;
    handler: () => Promise<T>;
  }): Promise<{ value: T; replayed: boolean }>;
}

export class InMemoryIdempotencyGuard implements IdempotencyGuard {
  private readonly store = new Map<string, IdempotencyRecord>();
  constructor(private readonly ttlMs = 24 * 60 * 60 * 1000) {}

  private id(tenantId: string, key: string): string {
    return `${tenantId}::${key}`;
  }

  async run<T>(params: {
    tenantId: string;
    key: string;
    requestHash: string;
    now?: number;
    handler: () => Promise<T>;
  }): Promise<{ value: T; replayed: boolean }> {
    const now = params.now ?? Date.now();
    const id = this.id(params.tenantId, params.key);
    const existing = this.store.get(id);

    if (existing && existing.expiresAt > now) {
      if (existing.requestHash !== params.requestHash) throw new IdempotencyConflictError(params.key);
      return { value: existing.response as T, replayed: true };
    }

    const value = await params.handler();
    this.store.set(id, {
      key: params.key,
      tenantId: params.tenantId,
      requestHash: params.requestHash,
      response: value,
      createdAt: now,
      expiresAt: now + this.ttlMs
    });
    return { value, replayed: false };
  }

  size(): number {
    return this.store.size;
  }
}
