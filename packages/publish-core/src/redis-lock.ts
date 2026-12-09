import type { AccountLock } from "./lock";

/** ioredis 的最小面（避免把 ioredis 类型泄漏到调用方）。 */
export interface RedisLike {
  set(key: string, value: string, ...args: Array<string | number>): Promise<"OK" | null>;
  eval(script: string, numKeys: number, ...args: Array<string | number>): Promise<unknown>;
  del(key: string): Promise<number>;
}

const RELEASE_SCRIPT = [
  "if redis.call('get', KEYS[1]) == ARGV[1] then",
  "  return redis.call('del', KEYS[1])",
  "else",
  "  return 0",
  "end"
].join("\n");

/**
 * Redis 版账号级串行锁（docs/02-开发/06-functional-chain.md §2.4、docs/14 §4.2 断言 B）。
 * 内存实现只能在单进程内串行；多副本必须用本实现。
 *   - 获取：SET key token NX PX ttl
 *   - 释放：Lua 比对 token 后删除，避免误删他人锁
 */
export class RedisAccountLock implements AccountLock {
  constructor(
    private readonly redis: RedisLike,
    private readonly defaultTtlMs = 30_000,
    private readonly prefix = "publish_lock:"
  ) {}

  private key(accountId: string): string {
    return this.prefix + accountId;
  }

  async acquire(accountId: string, ttlMs?: number): Promise<boolean> {
    const token = crypto.randomUUID();
    const res = await this.redis.set(this.key(accountId), token, "PX", ttlMs ?? this.defaultTtlMs, "NX");
    return res === "OK";
  }

  async release(accountId: string): Promise<void> {
    // 无 token 的强制释放仅用于运维排障；业务路径必须走 withLock
    await this.redis.del(this.key(accountId));
  }

  async withLock<T>(
    accountId: string,
    fn: () => Promise<T>
  ): Promise<{ acquired: false } | { acquired: true; value: T }> {
    const token = crypto.randomUUID();
    const ok = await this.redis.set(this.key(accountId), token, "PX", this.defaultTtlMs, "NX");
    if (ok !== "OK") return { acquired: false };
    try {
      return { acquired: true, value: await fn() };
    } finally {
      await this.redis.eval(RELEASE_SCRIPT, 1, this.key(accountId), token);
    }
  }
}
