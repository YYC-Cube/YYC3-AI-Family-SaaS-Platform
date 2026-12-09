import { describe, expect, it } from "vitest";
import { IdempotencyConflictError, InMemoryIdempotencyGuard } from "./idempotency";

describe("幂等守卫（docs/07 §5、docs/14 §7 S-2）", () => {
  it("同键同体 → 重放原响应，不重复执行", async () => {
    const guard = new InMemoryIdempotencyGuard();
    let calls = 0;
    const run = () =>
      guard.run({ tenantId: "t1", key: "k1", requestHash: "h1", handler: async () => {
        calls += 1;
        return { task_ids: ["a"] };
      } });

    const first = await run();
    const second = await run();
    expect(first.replayed).toBe(false);
    expect(second.replayed).toBe(true);
    expect(second.value).toEqual(first.value);
    expect(calls).toBe(1);
  });

  it("同键不同体 → IDEMPOTENCY_KEY_CONFLICT", async () => {
    const guard = new InMemoryIdempotencyGuard();
    await guard.run({ tenantId: "t1", key: "k1", requestHash: "h1", handler: async () => ({ ok: true }) });
    await expect(
      guard.run({ tenantId: "t1", key: "k1", requestHash: "h2", handler: async () => ({ ok: true }) })
    ).rejects.toBeInstanceOf(IdempotencyConflictError);
  });

  it("跨租户同键互不干扰", async () => {
    const guard = new InMemoryIdempotencyGuard();
    await guard.run({ tenantId: "t1", key: "k1", requestHash: "h1", handler: async () => 1 });
    const other = await guard.run({ tenantId: "t2", key: "k1", requestHash: "h9", handler: async () => 2 });
    expect(other.replayed).toBe(false);
    expect(other.value).toBe(2);
  });

  it("TTL 过期后允许重新执行", async () => {
    const guard = new InMemoryIdempotencyGuard(1000);
    await guard.run({ tenantId: "t1", key: "k1", requestHash: "h1", now: 0, handler: async () => 1 });
    const again = await guard.run({ tenantId: "t1", key: "k1", requestHash: "h1", now: 5000, handler: async () => 2 });
    expect(again.replayed).toBe(false);
    expect(again.value).toBe(2);
  });
});
