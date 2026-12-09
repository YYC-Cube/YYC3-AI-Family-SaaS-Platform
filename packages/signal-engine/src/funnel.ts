import type { KeywordSet } from "@yyc3/contracts";

/**
 * 阶段一：关键词门控（高召回、低精度）。
 * 关键工程细节：必须识别**否定词**与**条件连词**，否则
 * "I wouldn't buy this even if it was free" 会被误判为购买意图。
 * 真相源：docs/10-ai-orchestration.md §3。
 */
export const DEFAULT_NEGATIONS = ["not", "n't", "never", "no longer", "wouldn't", "don't", "doesn't", "won't", "cant", "can't"];
export const DEFAULT_CONDITIONALS = ["if", "unless", "provided that", "in case", "when it"];

export interface GateResult {
  passed: boolean;
  matchedTerms: string[];
  negated: boolean;
  conditional: boolean;
  /** 命中但带否定/条件时，降权系数（0.3），不直接丢弃，交由后续阶段复核 */
  weightFactor: number;
}

function normalize(text: string): string {
  return ` ${text.toLowerCase().replace(/\s+/g, " ")} `;
}

export function keywordGate(text: string, keywordSet?: Partial<KeywordSet>): GateResult {
  const haystack = normalize(text);
  const rawTerms: Array<string | { term: string }> = keywordSet?.terms ?? DEFAULT_TERMS;
  const terms = rawTerms.map((t) => (typeof t === "string" ? t : t.term).toLowerCase());
  const matched = terms.filter((t) => t.length > 0 && haystack.includes(t));
  if (matched.length === 0) {
    return { passed: false, matchedTerms: [], negated: false, conditional: false, weightFactor: 1 };
  }
  const negations = (keywordSet?.negation_terms ?? DEFAULT_NEGATIONS).map((t) => t.toLowerCase());
  const conditionals = (keywordSet?.conditional_terms ?? DEFAULT_CONDITIONALS).map((t) => t.toLowerCase());
  const negated = negations.some((n) => haystack.includes(n));
  const conditional = conditionals.some((c) => ` ${haystack}`.includes(` ${c} `));
  const weightFactor = negated ? 0.3 : conditional ? 0.6 : 1;
  return { passed: true, matchedTerms: matched, negated, conditional, weightFactor };
}

export const DEFAULT_TERMS = [
  "moq",
  "minimum order",
  "ship to",
  "shipping",
  "lead time",
  "price for bulk",
  "wholesale",
  "sample",
  "stainless steel",
  "custom logo",
  "oem",
  "distributor",
  "bulk order"
];
