import { describe, expect, it } from "vitest";
import { DEFAULT_NEGATIONS, DEFAULT_TERMS, keywordGate } from "./funnel";
import {
  DIMENSION_WEIGHTS,
  HALF_LIFE_HOURS,
  baseScore,
  confidenceBand,
  finalScore,
  lambdaFromHalfLife,
  sarcasmGate,
  scoreDimensions
} from "./scoring";

describe("阶段一：关键词门控（docs/10 §3）", () => {
  it("命中意图词才放行", () => {
    const r = keywordGate("What is your MOQ for 500 units?");
    expect(r.passed).toBe(true);
    expect(r.matchedTerms).toContain("moq");
    expect(r.weightFactor).toBe(1);
  });

  it("否定句命中但降权，而不是被判为高意向", () => {
    const r = keywordGate("I wouldn't buy this even if it was free, price for bulk is irrelevant");
    expect(r.passed).toBe(true);
    expect(r.negated).toBe(true);
    expect(r.weightFactor).toBeLessThan(0.5);
  });

  it("条件句降权但不是否定", () => {
    const r = keywordGate("I would buy it if it came in black, sample first");
    expect(r.conditional).toBe(true);
    expect(r.negated).toBe(false);
    expect(r.weightFactor).toBeGreaterThan(0.5);
  });

  it("无意图词直接结束（省算力）", () => {
    expect(keywordGate("🔥🔥 nice").passed).toBe(false);
  });

  it("否定词表与意图词表非空且小写", () => {
    for (const t of [...DEFAULT_NEGATIONS, ...DEFAULT_TERMS]) expect(t).toBe(t.toLowerCase());
  });
});

describe("阶段三 + 评分（docs/10 §3–§5）", () => {
  it("正面词 + 负面事件共现 → 疑似讽刺", () => {
    const r = sarcasmGate("Great, another flimsy handle that fell apart after two days");
    expect(r.suspicious).toBe(true);
  });

  it("维度权重之和为 1", () => {
    const sum = Object.values(DIMENSION_WEIGHTS).reduce((a, b) => a + b, 0);
    expect(Math.abs(sum - 1)).toBeLessThan(1e-9);
  });

  it("ICP 门控为 0 时最终分归零（不是扣分）", () => {
    expect(finalScore({ baseScore: 88, icpGate: 0, decayLambda: 0.0144, deltaHours: 0 })).toBe(0);
  });

  it("衰减是乘性因子：一个半衰期后剩一半", () => {
    const lambda = lambdaFromHalfLife(HALF_LIFE_HOURS.price_moq_leadtime);
    const score = finalScore({ baseScore: 100, icpGate: 1, decayLambda: lambda, deltaHours: 48 });
    expect(Math.round(score)).toBe(50);
  });

  it("半衰期表：价格 48h / 竞品切换 7–14d / 一般兴趣 14–30d 的取值在区间内", () => {
    expect(HALF_LIFE_HOURS.price_moq_leadtime).toBe(48);
    expect(HALF_LIFE_HOURS.competitor_switch).toBeGreaterThanOrEqual(7 * 24);
    expect(HALF_LIFE_HOURS.general_interest).toBeLessThanOrEqual(30 * 24);
  });

  it("置信度三档门控", () => {
    expect(confidenceBand(0.91)).toBe("auto_draft");
    expect(confidenceBand(0.7)).toBe("lead_only");
    expect(confidenceBand(0.59)).toBe("discard");
  });

  it("维度分输出带证据，且不返回黑盒总分", () => {
    const dims = scoreDimensions({ text: "We are a distributor, what is the MOQ? before Q3 please", icpGate: 1 });
    expect(dims).toHaveLength(5);
    expect(dims.some((d) => d.evidence !== null)).toBe(true);
    expect(baseScore(dims)).toBeGreaterThan(0);
    expect(baseScore(dims)).toBeLessThanOrEqual(100);
  });
});
