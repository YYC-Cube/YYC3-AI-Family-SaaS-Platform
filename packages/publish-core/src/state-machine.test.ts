import { describe, expect, it } from "vitest";
import {
  IllegalTransitionError,
  LEGAL_TRANSITIONS,
  MAX_POLL_ATTEMPTS,
  STAGE_STATUS,
  assertTransition,
  canTransition,
  onPollTimeout,
  pollDelaySeconds,
  type TaskSnapshot
} from "./state-machine";
import type { TaskStatus } from "@yyc3/contracts";

describe("publish_tasks 状态机（docs/06 §2.3、docs/08 §5.1）", () => {
  it("status 只有五个合法值", () => {
    expect(Object.keys(LEGAL_TRANSITIONS).sort()).toEqual(
      ["cancelled", "failed", "pending", "processing", "published"].sort()
    );
  });

  it("合法跃迁全部放行", () => {
    const legal: Array<[TaskStatus, TaskStatus]> = [
      ["pending", "processing"],
      ["pending", "failed"],
      ["pending", "cancelled"],
      ["processing", "published"],
      ["processing", "failed"],
      ["failed", "processing"]
    ];
    for (const [from, to] of legal) expect(canTransition(from, to), `${from}->${to}`).toBe(true);
  });

  it("非法跃迁至少 8 条全部拒绝", () => {
    const illegal: Array<[TaskStatus, TaskStatus]> = [
      ["pending", "published"],
      ["processing", "pending"],
      ["processing", "cancelled"],
      ["published", "processing"],
      ["published", "failed"],
      ["cancelled", "processing"],
      ["failed", "published"],
      ["failed", "pending"]
    ];
    expect(illegal.length).toBeGreaterThanOrEqual(8);
    for (const [from, to] of illegal) {
      expect(canTransition(from, to), `${from}->${to}`).toBe(false);
      expect(() => assertTransition(from, to)).toThrow(IllegalTransitionError);
    }
  });

  it("stage 与 status 组合固定，poll_timeout 只能出现在 failed 上", () => {
    expect(STAGE_STATUS.poll_timeout).toBe("failed");
    expect(STAGE_STATUS.polling).toBe("processing");
    expect(STAGE_STATUS.inbox_draft).toBe("published");
    expect(STAGE_STATUS.queued).toBe("pending");
  });

  it("轮询超时：保留 platform_ref 且不可重试（P0 铁律之二）", () => {
    const task: TaskSnapshot = {
      status: "processing",
      stage: "polling",
      platformRef: "tt_publish_123",
      pollAttempts: MAX_POLL_ATTEMPTS,
      failCode: null,
      retryable: false
    };
    const next = onPollTimeout(task);
    expect(next.status).toBe("failed");
    expect(next.stage).toBe("poll_timeout");
    expect(next.failCode).toBe("PUBLISH_POLL_TIMEOUT");
    expect(next.retryable).toBe(false);
    expect(next.platformRef).toBe("tt_publish_123");
  });

  it("没有句柄时不允许进入 poll_timeout（说明从未 init 成功）", () => {
    expect(() =>
      onPollTimeout({ status: "processing", stage: "polling", platformRef: null, pollAttempts: 8, failCode: null, retryable: false })
    ).toThrow();
  });

  it("退避节奏 2s → 5s → 10s 并封顶", () => {
    expect([1, 2, 3, 4, 8].map(pollDelaySeconds)).toEqual([2, 5, 10, 10, 10]);
  });
});
