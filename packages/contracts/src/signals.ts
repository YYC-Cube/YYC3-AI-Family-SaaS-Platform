import { z } from "zod";
import { PlatformSchema, IntentLevelSchema, LeadStatusSchema } from "./enums";
import { PageQuerySchema, CursorQuerySchema } from "./common";

export const CommentSchema = z.object({
  comment_id: z.string(),
  platform: PlatformSchema,
  account_id: z.string(),
  external_id: z.string(),
  author_display: z.string().nullable(),
  text: z.string(),
  language: z.string().nullable(),
  intent: IntentLevelSchema.nullable(),
  sentiment: z.enum(["positive", "neutral", "negative", "mixed"]).nullable(),
  created_at_platform: z.string().datetime(),
  fetched_at: z.string().datetime()
});
export type Comment = z.infer<typeof CommentSchema>;

export const ReplyRequestSchema = z.object({
  text: z.string().min(1).max(500),
  ai_polished: z.boolean().default(false),
  approve: z.boolean().default(false)
});

export const ReplyResponseSchema = z.object({
  comment_id: z.string(),
  state: z.enum(["draft", "queued", "sent", "failed"]),
  text: z.string(),
  requires_approval: z.boolean(),
  sent_at: z.string().datetime().nullable()
});

export const LeadDimensionSchema = z.object({
  name: z.enum(["purchase_signal", "fit", "urgency", "role", "negative_risk"]),
  score: z.number().min(0).max(1),
  evidence: z.string().nullable()
});

/** 对应 docs/07-api-routes.md §3.3 线索详情样例 */
export const LeadSchema = z.object({
  lead_id: z.string(),
  source_comment_id: z.string(),
  signal_type: z.string(),
  confidence: z.number().min(0).max(1),
  icp_gate: z.union([z.literal(0), z.literal(1)]),
  decay_lambda: z.number().positive(),
  base_score: z.number().min(0).max(100),
  final_score: z.number().min(0).max(100),
  dimensions: z.array(LeadDimensionSchema).length(5),
  suggested_action: z.string(),
  cooldown_until: z.string().datetime().nullable(),
  model_version: z.string(),
  status: LeadStatusSchema.optional()
});
export type Lead = z.infer<typeof LeadSchema>;

export const LeadListQuerySchema = PageQuerySchema.extend({
  status: LeadStatusSchema.optional(),
  min_score: z.coerce.number().min(0).max(100).optional(),
  signal_type: z.string().optional()
});

export const LeadClaimResponseSchema = z.object({
  lead_id: z.string(),
  claimed_by: z.string(),
  cooldown_until: z.string().datetime(),
  reused: z.boolean()
});

export const CommentListQuerySchema = CursorQuerySchema.extend({
  platform: PlatformSchema.optional(),
  intent: IntentLevelSchema.optional()
});

export const KeywordRuleSchema = z.object({
  term: z.string().min(1),
  weight: z.number().min(0).max(1).default(1),
  locale: z.string().optional()
});

export const KeywordSetSchema = z.object({
  version: z.string(),
  terms: z.array(KeywordRuleSchema).default([]),
  negation_terms: z.array(z.string()).default([]),
  conditional_terms: z.array(z.string()).default([])
});
export type KeywordSet = z.infer<typeof KeywordSetSchema>;
