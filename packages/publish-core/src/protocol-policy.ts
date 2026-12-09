/**
 * 协议闸门（ADR-014 T1、docs/01-架构/15-agent-persona-architecture.md §5.3）。
 *
 * 设计意图：把"V1 不引入 A2A"从文档承诺变成**会抛异常的常量**，
 * 避免半年后有人顺手加一个跨 Agent 调用而无人察觉。
 */
export const V1_PROTOCOL_POLICY = {
  mcp: true,
  a2a: false,
  multiFramework: false
} as const;

export type ProtocolKey = keyof typeof V1_PROTOCOL_POLICY;

export class ProtocolPolicyViolation extends Error {
  readonly code = "A2A_POLICY_VIOLATION";
  constructor(readonly protocol: ProtocolKey, readonly stage: string) {
    super(`协议 ${protocol} 在当前阶段（${stage}）未启用：见 ADR-014 的分层纳入表`);
    this.name = "ProtocolPolicyViolation";
  }
}

/**
 * 任何跨 Agent 委派前调用。V1 下 a2a 直接抛 `A2A_POLICY_VIOLATION`。
 */
export function assertProtocolAllowed(protocol: ProtocolKey, stage: "V1" | "V2" | "V3" = "V1"): void {
  if (!V1_PROTOCOL_POLICY[protocol]) {
    throw new ProtocolPolicyViolation(protocol, stage);
  }
}

export interface A2AEnvelope {
  traceId: string;
  from: string;
  to: string;
  timeoutMs: number;
  retries: number;
  payload: unknown;
}

/**
 * A2A 任务信封：强制 trace_id / 超时 / 重试次数。
 * V1 下被闸门拒绝；升级到 V2 时才允许构造。
 */
export function buildA2AEnvelope(input: Omit<A2AEnvelope, "timeoutMs" | "retries"> & Partial<Pick<A2AEnvelope, "timeoutMs" | "retries">>, stage: "V1" | "V2" | "V3" = "V1"): A2AEnvelope {
  assertProtocolAllowed("a2a", stage);
  return { ...input, timeoutMs: input.timeoutMs ?? 15_000, retries: input.retries ?? 2 };
}
