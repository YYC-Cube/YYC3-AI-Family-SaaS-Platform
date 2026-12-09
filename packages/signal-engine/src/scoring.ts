import { keywordGate, type GateResult } from "./funnel";

/**
 * 阶段二：多因素语义评分。
 * 输出的是**分维度 + 证据**，不是一个黑盒总分（docs/10-ai-orchestration.md §3 阶段二）。
 */
export const DIMENSION_WEIGHTS = {
  purchase_signal: 0.3,
  fit: 0.25,
  urgency: 0.2,
  role: 0.15,
  negative_risk: 0.1
} as const;

export type DimensionName = keyof typeof DIMENSION_WEIGHTS;

export interface DimensionScore {
  name: DimensionName;
  score: number;
  evidence: string | null;
}

export interface ScoringInput {
  text: string;
  /** ICP 命中为 1，明确不匹配为 0 —— 硬门控，不是权重（docs/10-ai-orchestration.md §4） */
  icpGate: 0 | 1;
}

/** 阶段三：讽刺/隐含语气闸门——正面情感词与负面事件共现。 */
const POSITIVE_MARKERS = ["great", "love", "awesome", "perfect", "excellent", "nice"];
const NEGATIVE_EVENTS = ["broke", "fell apart", "returned", "refund", "leak", "stopped working", "died", "cheap"];

export function sarcasmGate(text: string): { suspicious: boolean; reason?: string } {
  const t = text.toLowerCase();
  const pos = POSITIVE_MARKERS.find((p) => t.includes(p));
  const neg = NEGATIVE_EVENTS.find((n) => t.includes(n));
  if (pos && neg) return { suspicious: true, reason: `正面词 "${pos}" 与负面事件 "${neg}" 共现` };
  return { suspicious: false };
}

/** 可解释的启发式打分（生产环境替换为 LLM 结构化输出，接口不变）。 */
export function scoreDimensions(input: ScoringInput, gate: GateResult = keywordGate(input.text)): DimensionScore[] {
  const t = input.text.toLowerCase();
  const purchase = Math.min(1, gate.matchedTerms.length / 3);
  const fit = input.icpGate === 1 ? Math.min(1, gate.matchedTerms.length / 2 || (t.includes("product") ? 0.5 : 0.2)) : 0.2;
  const urgency = ["next week", "before q3", "asap", "urgent", "by month"].some((u) => t.includes(u)) ? 0.9 : 0.3;
  const role = ["distributor", "buyer", "brand", "procurement", "we"].some((r) => t.includes(r)) ? 0.8 : 0.3;
  const sarcasm = sarcasmGate(input.text);
  const negativeRisk = sarcasm.suspicious ? 0.8 : 0.05;
  const scale = gate.weightFactor;

  return [
    { name: "purchase_signal", score: round(purchase * scale), evidence: gate.matchedTerms[0] ?? null },
    { name: "fit", score: round(fit), evidence: input.icpGate === 1 ? "ICP 命中" : "ICP 未命中" },
    { name: "urgency", score: round(urgency * scale), evidence: null },
    { name: "role", score: round(role), evidence: null },
    { name: "negative_risk", score: round(negativeRisk), evidence: sarcasm.reason ?? null }
  ];
}

export function baseScore(dimensions: DimensionScore[]): number {
  const weighted = dimensions.reduce((acc, d) => acc + d.score * DIMENSION_WEIGHTS[d.name], 0);
  return round(weighted * 100);
}

/**
 * 最终分：final = base × ICP_gate × exp(-λ·Δt)
 * 衰减是**乘性因子**，不是扣分（docs/10-ai-orchestration.md §4）。
 */
export function finalScore(params: {
  baseScore: number;
  icpGate: 0 | 1;
  decayLambda: number;
  deltaHours: number;
}): number {
  if (params.icpGate === 0) return 0;
  const decayed = params.baseScore * Math.exp(-params.decayLambda * Math.max(0, params.deltaHours));
  return round(decayed);
}

export function lambdaFromHalfLife(halfLifeHours: number): number {
  return Math.LN2 / halfLifeHours;
}

/** 半衰期表（docs/10-ai-orchestration.md §4）。 */
export const HALF_LIFE_HOURS = {
  price_moq_leadtime: 48,
  competitor_switch: 7 * 24,
  general_interest: 30 * 24
} as const;

export type ConfidenceBand = "auto_draft" | "lead_only" | "discard";

/** 置信度门控三档（docs/10-ai-orchestration.md §5）。 */
export function confidenceBand(confidence: number): ConfidenceBand {
  if (confidence >= 0.85) return "auto_draft";
  if (confidence >= 0.6) return "lead_only";
  return "discard";
}

function round(n: number): number {
  return Math.round(n * 10000) / 10000;
}
