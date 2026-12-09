/**
 * 账号级串行锁。同一 account_id 的发布必须串行（docs/06-functional-chain.md §2.4）。
 * 生产实现为 Redis \`SET publish_lock:{account_id} NX PX n\`；此处提供同语义的内存实现用于单测。
 */
export interface AccountLock {
  acquire(accountId: string, ttlMs?: number): Promise<boolean>;
  release(accountId: string): Promise<void>;
  withLock<T>(accountId: string, fn: () => Promise<T>): Promise<{ acquired: false } | { acquired: true; value: T }>;
}

export class InMemoryAccountLock implements AccountLock {
  private readonly held = new Map<string, number>();
  constructor(private readonly defaultTtlMs = 30_000) {}

  async acquire(accountId: string, ttlMs?: number): Promise<boolean> {
    const now = Date.now();
    const expiresAt = this.held.get(accountId);
    if (expiresAt !== undefined && expiresAt > now) return false;
    this.held.set(accountId, now + (ttlMs ?? this.defaultTtlMs));
    return true;
  }

  async release(accountId: string): Promise<void> {
    this.held.delete(accountId);
  }

  async withLock<T>(accountId: string, fn: () => Promise<T>): Promise<{ acquired: false } | { acquired: true; value: T }> {
    const ok = await this.acquire(accountId);
    if (!ok) return { acquired: false };
    try {
      return { acquired: true, value: await fn() };
    } finally {
      await this.release(accountId);
    }
  }

  isLocked(accountId: string): boolean {
    const expiresAt = this.held.get(accountId);
    return expiresAt !== undefined && expiresAt > Date.now();
  }
}
