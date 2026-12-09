import type { TaskStage, TaskStatus, FailCode } from "@yyc3/contracts";

/**
 * publish_tasks 状态机。真相源：docs/06-functional-chain.md §2.3、docs/08-data-architecture.md §5.1。
 * 铁律：status 只有五个值；超时与未知由 stage + fail_code 表达，**不得**新增 status 值。
 */
export const LEGAL_TRANSITIONS: Readonly<Record<TaskStatus, readonly TaskStatus[]>> = {
  pending: ["processing", "failed", "cancelled"],
  processing: ["published", "failed"],
  published: [],
  failed: ["processing"], // 仅 retryable=true 且未超重试上限
  cancelled: []
};

/** 每个 stage 允许出现的 status 组合（防止把 poll_timeout 写成 processing）。 */
export const STAGE_STATUS = {
  created: "pending",
  queued: "pending",
  initializing: "pending",
  polling: "processing",
  poll_timeout: "failed",
  inbox_draft: "published"
} as const satisfies Record<TaskStage, TaskStatus>;

export class IllegalTransitionError extends Error {
  constructor(
    readonly from: TaskStatus,
    readonly to: TaskStatus
  ) {
    super(`非法状态跃迁: ${from} -> ${to}`);
    this.name = "IllegalTransitionError";
  }
}

export function canTransition(from: TaskStatus, to: TaskStatus): boolean {
  return (LEGAL_TRANSITIONS[from] ?? []).includes(to);
}

export function assertTransition(from: TaskStatus, to: TaskStatus): void {
  if (!canTransition(from, to)) throw new IllegalTransitionError(from, to);
}

export interface TaskSnapshot {
  status: TaskStatus;
  stage: TaskStage;
  platformRef: string | null;
  pollAttempts: number;
  failCode: FailCode | null;
  retryable: boolean;
}

export const MAX_POLL_ATTEMPTS = 8;
export const POLL_BACKOFF_SECONDS = [2, 5, 10] as const;

/** 轮询退避：固定 2s → 5s → 10s，总窗口约 60s（docs/09-platform-adapter.md §2.2）。 */
export function pollDelaySeconds(attempt: number): number {
  const idx = Math.min(Math.max(attempt, 1) - 1, POLL_BACKOFF_SECONDS.length - 1);
  return POLL_BACKOFF_SECONDS[idx] ?? 10;
}

/**
 * 轮询超上限：**保留 platform_ref**，只置 stage/fail_code，绝不重新 init。
 * 对应 P0 铁律之二（docs/12-roadmap-acceptance.md §5）。
 */
export function onPollTimeout(task: TaskSnapshot): TaskSnapshot {
  if (!task.platformRef) {
    throw new Error("poll_timeout 必须保留 platform_ref：没有句柄说明从未 init 成功");
  }
  assertTransition(task.status, "failed");
  return {
    ...task,
    status: "failed",
    stage: "poll_timeout",
    failCode: "PUBLISH_POLL_TIMEOUT",
    retryable: false
  };
}

export function onPlatformComplete(task: TaskSnapshot, postId: string): TaskSnapshot & { platformPostId: string } {
  assertTransition(task.status, "published");
  return { ...task, status: "published", stage: "inbox_draft", failCode: null, platformPostId: postId };
}
