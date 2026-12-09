import { afterAll, beforeAll, describe, expect, it } from "vitest";
import Redis from "ioredis";
import { RedisAccountLock } from "@yyc3/publish-core";

/**
 * 真实 Redis 上的账号级串行锁（U-06 关闭证据：docs/14 §4.2 断言 B）。
 */
const RUN = process.env.RUN_INTEGRATION === "1";
const REDIS_URL = process.env.REDIS_URL ?? "redis://127.0.0.1:56379";
const suite = RUN ? describe : describe.skip;

let redis: Redis;
const account = "acct-" + Math.random().toString(16).slice(2);

suite("Redis 账号级串行锁", () => {
  beforeAll(() => {
    redis = new Redis(REDIS_URL, { lazyConnect: false, maxRetriesPerRequest: 2 });
  });

  afterAll(async () => {
    if (redis) {
      await redis.del("publish_lock:" + account);
      await redis.quit();
    }
  });

  it("同一账号并发 10 次加锁，只有 1 次成功", async () => {
    const lock = new RedisAccountLock(redis as never);
    let acquired = 0;
    await Promise.all(
      Array.from({ length: 10 }, () =>
        lock.withLock(account, async () => {
          acquired += 1;
          await new Promise((r) => setTimeout(r, 5));
        })
      )
    );
    expect(acquired).toBe(1);
  });

  it("释放后可再次获取", async () => {
    const lock = new RedisAccountLock(redis as never);
    const first = await lock.acquire(account);
    expect(first).toBe(true);
    await lock.release(account);
    const second = await lock.acquire(account);
    expect(second).toBe(true);
    await lock.release(account);
  });

  it("TTL 到期后自动失效（防止死锁）", async () => {
    const lock = new RedisAccountLock(redis as never, 50);
    const first = await lock.acquire(account);
    expect(first).toBe(true);
    await new Promise((r) => setTimeout(r, 120));
    const second = await lock.acquire(account);
    expect(second).toBe(true);
    await lock.release(account);
  });

  it("不同账号互不阻塞", async () => {
    const lock = new RedisAccountLock(redis as never);
    const a = "acct-x-" + Math.random().toString(16).slice(2);
    const b = "acct-y-" + Math.random().toString(16).slice(2);
    expect(await lock.acquire(a)).toBe(true);
    expect(await lock.acquire(b)).toBe(true);
    await lock.release(a);
    await lock.release(b);
  });
});
