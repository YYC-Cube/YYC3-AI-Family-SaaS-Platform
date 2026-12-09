import { z } from "zod";
import { PlatformSchema, TaskStatusSchema, TaskStageSchema, FailCodeSchema } from "./enums";
import { UuidSchema, PageQuerySchema } from "./common";

export const MediaRefSchema = z.object({
  media_id: z.string().min(1),
  type: z.enum(["video", "image"])
});
export type MediaRef = z.infer<typeof MediaRefSchema>;

export const PublishContentSchema = z.object({
  title: z.string().min(1).max(200),
  caption: z.string().max(5000).optional(),
  hashtags: z.array(z.string().regex(/^#\S+$/)).max(30).default([]),
  media: z.array(MediaRefSchema).min(1).max(10)
});
export type PublishContent = z.infer<typeof PublishContentSchema>;

export const PublishTargetSchema = z.object({
  account_id: z.string().min(1),
  platform: PlatformSchema
});

export const ScheduleSchema = z
  .object({
    mode: z.enum(["now", "scheduled"]),
    at: z.string().datetime().optional(),
    jitter_seconds: z.number().int().min(0).max(1800).default(0)
  })
  .refine((v) => v.mode === "now" || Boolean(v.at), {
    message: "mode=scheduled 时 at 必填",
    path: ["at"]
  });

export const CreatePublishTaskRequestSchema = z.object({
  idempotency_key: z.string().min(8).max(200),
  content: PublishContentSchema,
  targets: z.array(PublishTargetSchema).min(1).max(20),
  schedule: ScheduleSchema
});
export type CreatePublishTaskRequest = z.infer<typeof CreatePublishTaskRequestSchema>;

export const QuotaPrecheckSchema = z.object({
  platform: PlatformSchema,
  remaining_today: z.number().int().min(0),
  reset_at: z.string().datetime()
});

export const CreatePublishTaskResponseSchema = z.object({
  task_ids: z.array(UuidSchema.or(z.string().min(1))).min(1),
  status: TaskStatusSchema,
  quota_precheck: z.array(QuotaPrecheckSchema).default([]),
  deferred_reason: z.string().nullable().optional()
});

/** GET /api/v1/publish/tasks/{taskId} 的 data 字段（对应 docs/07-api-routes.md §3.2 样例） */
export const PublishTaskSchema = z.object({
  task_id: z.string(),
  platform: PlatformSchema,
  account_id: z.string(),
  status: TaskStatusSchema,
  stage: TaskStageSchema,
  platform_ref: z.string().nullable(),
  poll_attempts: z.number().int().min(0),
  next_poll_at: z.string().datetime().nullable().optional(),
  fail_code: FailCodeSchema.nullable(),
  retryable: z.boolean(),
  created_at: z.string().datetime()
});
export type PublishTask = z.infer<typeof PublishTaskSchema>;

export const PublishTaskListQuerySchema = PageQuerySchema.extend({
  status: TaskStatusSchema.optional(),
  platform: PlatformSchema.optional(),
  account_id: z.string().optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional()
});

export const PublishQuotaItemSchema = z.object({
  platform: PlatformSchema,
  quota_key: z.string(),
  limit_value: z.number().int().min(0),
  used_value: z.number().int().min(0),
  remaining: z.number().int().min(0),
  reset_at: z.string().datetime(),
  source_url: z.string().url(),
  verified_at: z.string().datetime()
});
export type PublishQuotaItem = z.infer<typeof PublishQuotaItemSchema>;

export const CalendarQuerySchema = z.object({
  from: z.string().datetime(),
  to: z.string().datetime(),
  account_id: z.string().optional()
});

