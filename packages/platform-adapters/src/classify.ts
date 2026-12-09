import type { Platform, FailCode } from "@yyc3/contracts";

/**
 * 错误分类结果。**编排层只消费分类结果，不写平台 if-else**
 * （docs/09-platform-adapter.md §1、§6）。
 */
export const ERROR_CLASSES = [
  "RETRIABLE",
  "RATE_LIMITED",
  "QUOTA_EXHAUSTED",
  "NON_RETRIABLE",
  "INVALID_GRANT",
  "RESULT_UNKNOWN"
] as const;
export type ErrorClass = (typeof ERROR_CLASSES)[number];

export interface PlatformErrorInput {
  httpStatus?: number;
  code?: string;
  message?: string;
  retryAfterSeconds?: number;
}

export interface ClassifiedError {
  errorClass: ErrorClass;
  failCode: FailCode | null;
  retryable: boolean;
  retryAfterSeconds?: number;
}

const UNKNOWN: ClassifiedError = { errorClass: "RESULT_UNKNOWN", failCode: null, retryable: false };

/**
 * TikTok：init 端点的 rate_limited **不可自动重试**（会产生重复帖子）。
 * YouTube：配额耗尽返回 quotaExceeded，可等次日重置，但当日不可重试。
 * Instagram：容器创建超时走不同恢复路径，不得重新 init。
 */
export function classifyError(platform: Platform, input: PlatformErrorInput): ClassifiedError {
  const status = input.httpStatus ?? 0;
  const code = (input.code ?? "").toLowerCase();
  const msg = (input.message ?? "").toLowerCase();

  if (status === 401 || code.includes("invalid_grant") || msg.includes("invalid_grant")) {
    return { errorClass: "INVALID_GRANT", failCode: "ACCOUNT_TOKEN_INVALID", retryable: false };
  }

  if (platform === "youtube" && (code.includes("quotaexceeded") || msg.includes("quota"))) {
    return { errorClass: "QUOTA_EXHAUSTED", failCode: "PUBLISH_QUOTA_EXHAUSTED", retryable: true };
  }
  if (platform === "tiktok" && (code.includes("spam_risk") || msg.includes("daily"))) {
    return { errorClass: "QUOTA_EXHAUSTED", failCode: "PUBLISH_QUOTA_EXHAUSTED", retryable: true };
  }
  if (platform === "instagram" && (code.includes("limit") || msg.includes("rate limit"))) {
    return {
      errorClass: "QUOTA_EXHAUSTED",
      failCode: "PUBLISH_QUOTA_EXHAUSTED",
      retryable: true,
      retryAfterSeconds: input.retryAfterSeconds
    };
  }

  if (status === 429 || code.includes("rate_limited") || code.includes("rate_limit")) {
    return {
      errorClass: "RATE_LIMITED",
      failCode: "PUBLISH_RATE_LIMITED_NO_RETRY",
      retryable: false,
      retryAfterSeconds: input.retryAfterSeconds
    };
  }

  if (platform === "instagram" && (msg.includes("container") || code.includes("container"))) {
    return { errorClass: "NON_RETRIABLE", failCode: "PUBLISH_CONTAINER_TIMEOUT", retryable: false };
  }

  if (code.includes("privacy") || msg.includes("privacy_level")) {
    return { errorClass: "NON_RETRIABLE", failCode: "PUBLISH_PRIVACY_OPTION_UNAVAILABLE", retryable: false };
  }
  if (code.includes("content") || msg.includes("violat") || msg.includes("removed")) {
    return { errorClass: "NON_RETRIABLE", failCode: "PUBLISH_CONTENT_REMOVED", retryable: false };
  }

  if (status === 0 || status >= 500) {
    return { errorClass: "RETRIABLE", failCode: null, retryable: true };
  }

  return UNKNOWN;
}
