import { z } from "zod";

/** 平台标识。新增平台必须先改 docs/09-platform-adapter.md 与 docs/07-api-routes.md。 */
export const PlatformSchema = z.enum(["tiktok", "youtube", "instagram"]);
export type Platform = z.infer<typeof PlatformSchema>;

/**
 * publish_tasks.status —— 库表五值枚举，与 docs/08-data-architecture.md §5.1 DDL 的 CHECK 完全一致。
 * 禁止在此增加 TIMEOUT / UNKNOWN：超时与未知属于 stage + fail_code。
 */
export const TaskStatusSchema = z.enum([
  "pending",
  "processing",
  "published",
  "failed",
  "cancelled"
]);
export type TaskStatus = z.infer<typeof TaskStatusSchema>;

/** 运行时阶段（不占用 status 值），见 docs/06-functional-chain.md §2.3。 */
export const TaskStageSchema = z.enum([
  "created",
  "queued",
  "initializing",
  "polling",
  "poll_timeout",
  "inbox_draft"
]);
export type TaskStage = z.infer<typeof TaskStageSchema>;

export const FailCodeSchema = z.enum([
  "PUBLISH_RATE_LIMITED_NO_RETRY",
  "PUBLISH_QUOTA_EXHAUSTED",
  "PUBLISH_POLL_TIMEOUT",
  "PUBLISH_CONTENT_REMOVED",
  "PUBLISH_CONTAINER_TIMEOUT",
  "PUBLISH_PRIVACY_OPTION_UNAVAILABLE",
  "ACCOUNT_TOKEN_INVALID",
  "VIDEO_REVIEW_GATE_BLOCKED",
  "INTERNAL_ERROR"
]);
export type FailCode = z.infer<typeof FailCodeSchema>;

export const LeadStatusSchema = z.enum([
  "unhandled",
  "assigned",
  "contacted",
  "converted",
  "rejected",
  "closed"
]);
export type LeadStatus = z.infer<typeof LeadStatusSchema>;

export const IntentLevelSchema = z.enum(["high", "medium", "low", "negative"]);
export type IntentLevel = z.infer<typeof IntentLevelSchema>;

export const AccountStatusSchema = z.enum([
  "active",
  "expired",
  "revoked",
  "reauthorization_required",
  "disabled"
]);
export type AccountStatus = z.infer<typeof AccountStatusSchema>;
