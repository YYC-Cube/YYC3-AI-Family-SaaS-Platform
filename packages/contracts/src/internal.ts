import { z } from "zod";
import { PlatformSchema, TaskStatusSchema, TaskStageSchema, FailCodeSchema } from "./enums";

/** 仅内部服务调用；网关对公网一律 404（docs/07-api-routes.md §2.9）。 */
export const InternalPublishStatusRequestSchema = z.object({
  tenant_id: z.string(),
  task_id: z.string(),
  platform: PlatformSchema,
  status: TaskStatusSchema,
  stage: TaskStageSchema,
  platform_ref: z.string().nullable(),
  poll_attempts: z.number().int().min(0),
  fail_code: FailCodeSchema.nullable(),
  retryable: z.boolean()
});

export const InternalTokenRefreshCallbackSchema = z.object({
  tenant_id: z.string(),
  account_id: z.string(),
  token_version: z.number().int().min(1),
  expires_at: z.string().datetime(),
  outcome: z.enum(["refreshed", "invalid_grant", "transient_error"])
});

export const InternalMetricRowSchema = z.object({
  tenant_id: z.string(),
  work_id: z.string(),
  platform: PlatformSchema,
  stat_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  plays: z.number().int().min(0),
  impressions: z.number().int().min(0),
  likes: z.number().int().min(0),
  comments: z.number().int().min(0),
  shares: z.number().int().min(0)
});

export const InternalMetricIngestRequestSchema = z.object({
  rows: z.array(InternalMetricRowSchema).min(1).max(5000)
});

export const InternalSignalAnalyzeRequestSchema = z.object({
  tenant_id: z.string(),
  comment_id: z.string(),
  raw_payload: z.record(z.string(), z.unknown())
});
