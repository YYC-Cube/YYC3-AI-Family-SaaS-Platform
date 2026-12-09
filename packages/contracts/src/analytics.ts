import { z } from "zod";
import { PlatformSchema } from "./enums";
import { PageQuerySchema } from "./common";

export const RangeQuerySchema = z.object({
  from: z.string().datetime(),
  to: z.string().datetime(),
  platform: PlatformSchema.optional(),
  account_id: z.string().optional(),
  granularity: z.enum(["day", "hour"]).default("day")
});

export const MetricPointSchema = z.object({
  ts: z.string().datetime(),
  plays: z.number().int().min(0),
  impressions: z.number().int().min(0),
  likes: z.number().int().min(0),
  comments: z.number().int().min(0),
  shares: z.number().int().min(0),
  engagement_rate: z.number().min(0)
});

export const OverviewResponseSchema = z.object({
  cards: z.object({
    plays: z.number().int().min(0),
    impressions: z.number().int().min(0),
    engagement_rate: z.number().min(0),
    publish_success_rate: z.number().min(0).max(1)
  }),
  trend: z.array(MetricPointSchema)
});

export const TrafficResponseSchema = z.object({
  sources: z.array(
    z.object({
      source: z.enum(["recommend", "search", "external", "profile", "other"]),
      plays: z.number().int().min(0),
      share: z.number().min(0).max(1)
    })
  ),
  funnel: z.array(
    z.object({ stage: z.string(), value: z.number().int().min(0), rate: z.number().min(0).max(1) })
  )
});

export const WorksQuerySchema = PageQuerySchema.extend({
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  platform: PlatformSchema.optional()
});

export const WorkMetricSchema = z.object({
  work_id: z.string(),
  platform: PlatformSchema,
  title: z.string(),
  stat_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  plays: z.number().int().min(0),
  impressions: z.number().int().min(0),
  likes: z.number().int().min(0),
  engagement_rate: z.number().min(0),
  publish_task_id: z.string().nullable()
});

export const BestTimeResponseSchema = z.object({
  matrix: z.array(
    z.object({
      weekday: z.number().int().min(0).max(6),
      hour: z.number().int().min(0).max(23),
      score: z.number().min(0)
    })
  )
});
