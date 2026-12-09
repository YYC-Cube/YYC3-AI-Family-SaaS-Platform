import { describe, expect, it } from "vitest";
import {
  ProtocolPolicyViolation,
  V1_PROTOCOL_POLICY,
  assertProtocolAllowed,
  buildA2AEnvelope
} from "./protocol-policy";

describe("协议闸门（ADR-014 T1、docs/01-架构/15 §5.3）", () => {
  it("V1 策略：MCP 开、A2A 关、多框架并存关", () => {
    expect(V1_PROTOCOL_POLICY.mcp).toBe(true);
    expect(V1_PROTOCOL_POLICY.a2a).toBe(false);
    expect(V1_PROTOCOL_POLICY.multiFramework).toBe(false);
  });

  it("V1 下调用 A2A 抛 A2A_POLICY_VIOLATION（把架构承诺写成会抛异常的代码）", () => {
    expect(() => assertProtocolAllowed("a2a")).toThrow(ProtocolPolicyViolation);
    try {
      assertProtocolAllowed("a2a");
    } catch (e) {
      expect((e as ProtocolPolicyViolation).code).toBe("A2A_POLICY_VIOLATION");
    }
  });

  it("MCP 在 V1 允许", () => {
    expect(() => assertProtocolAllowed("mcp")).not.toThrow();
  });

  it("A2A 信封在 V1 不可构造（强制 trace_id / 超时 / 重试的前提是先允许）", () => {
    expect(() =>
      buildA2AEnvelope({ traceId: "t", from: "a", to: "b", payload: {} })
    ).toThrow(ProtocolPolicyViolation);
  });

  it("演进到 V2/V3 后的行为由 stage 参数显式声明（V1 常量不变，避免悄悄放开）", () => {
    expect(V1_PROTOCOL_POLICY.a2a).toBe(false);
  });
});
