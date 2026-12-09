/**
 * 契约批次 2（T1-1：契约覆盖 16 → 43/66）。
 *
 * 组织约定：本文件按域分段追加，与既有 publish/social/signals/analytics/knowledge 文件同构；
 * 之所以单独成篇，是为了让"覆盖率补齐"这件事有一处可追溯的落点，
 * 而不是散落在多个既有文件里无法 review。稳定后可按域合并回各自文件。
 *
 * 真值来源：docs/03-API/07-api-routes.md §2 路由表 + 各接口的请求/响应字段说明。
 */
import { z } from "zod";
import { AccountStatusSchema, LeadStatusSchema, PlatformSchema, TaskStatusSchema } from "./enums";
import { MetaSchema, PageQuerySchema } from "./common";
import { PublishTaskSchema, PublishContentSchema } from "./publish";
import { LeadSchema } from "./signals";

// ----------------------------------------------------------------- 认证与租户
export const LoginRequestSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128)
});
export const LoginResponseSchema = z.object({
  access_token: z.string().min(10),
  refresh_token: z.string().min(10),
  expires_in: z.number().int().positive(),
  token_type: z.literal("Bearer").default("Bearer")
});

export const RefreshRequestSchema = z.object({ refresh_token: z.string().min(10) });
export const RefreshResponseSchema = LoginResponseSchema;

export const MeResponseSchema = z.object({
  user_id: z.string(),
  email: z.string().email(),
  tenant_id: z.string(),
  tenant_slug: z.string(),
  roles: z.array(z.string()).min(1)
});

export const TenantResponseSchema = z.object({
  tenant_id: z.string(),
  slug: z.string(),
  plan: z.enum(["free", "pro", "enterprise"]),
  timezone: z.string(),
  default_proxy_region: z.string().nullable(),
  member_count: z.number().int().min(0)
});

// ----------------------------------------------------------------- 社媒账号
export const SocialAccountDetailResponseSchema = z.object({
  account_id: z.string(),
  platform: PlatformSchema,
  display_name: z.string(),
  status: AccountStatusSchema,
  group_name: z.enum(["core", "growth", "matrix"]).nullable(),
  app_review_passed: z.boolean(),
  scope_snapshot: z.array(z.string()),
  proxy_region: z.string().nullable(),
  timezone: z.string().nullable(),
  env_template_version: z.number().int().min(1).optional(),
  created_at: z.string().datetime()
});

export const UpdateSocialAccountRequestSchema = z
  .object({
    group_name: z.enum(["core", "growth", "matrix"]).optional(),
    proxy_region: z.string().optional(),
    timezone: z.string().optional(),
    note: z.string().max(500).optional()
  })
  .refine((v) => !(v.proxy_region && !v.timezone) && !(v.timezone && !v.proxy_region), {
    message: "proxy_region 与 timezone 必须联动更新（docs/01-架构/09-platform-adapter.md §9）"
  });

export const AccountHealthResponseSchema = z.object({
  account_id: z.string(),
  token_expires_at: z.string().datetime().nullable(),
  refresh_failures: z.number().int().min(0),
  publish_failures_24h: z.number().int().min(0),
  rate_limited: z.boolean(),
  last_checked_at: z.string().datetime()
});

export const SocialGroupsResponseSchema = z.array(
  z.object({
    group_name: z.enum(["core", "growth", "matrix"]),
    account_count: z.number().int().min(0)
  })
);

export const OAuthCallbackResponseSchema = z.object({
  account_id: z.string(),
  platform: PlatformSchema,
  status: AccountStatusSchema,
  app_review_passed: z.boolean()
});

// ----------------------------------------------------------------- 发布
export const PublishTaskListResponseSchema = z.object({
  items: z.array(PublishTaskSchema),
  meta: MetaSchema
});

export const PublishListQuerySchema = PageQuerySchema.extend({
  status: TaskStatusSchema.optional(),
  platform: PlatformSchema.optional(),
  account_id: z.string().optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional()
});

export const RetryResponseSchema = z.object({
  task_id: z.string(),
  status: TaskStatusSchema,
  retryable: z.boolean(),
  note: z.string().optional()
});

export const CalendarResponseSchema = z.object({
  entries: z.array(
    z.object({
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      account_id: z.string(),
      platform: PlatformSchema,
      task_id: z.string(),
      scheduled_at: z.string().datetime(),
      status: TaskStatusSchema
    })
  )
});

// ----------------------------------------------------------------- 评论与线索
export const CommentListResponseSchema = z.object({
  items: z.array(
    z.object({
      comment_id: z.string(),
      platform: PlatformSchema,
      account_id: z.string(),
      text: z.string(),
      language: z.string().nullable(),
      intent: z.enum(["high", "medium", "low", "negative"]).nullable(),
      sentiment: z.enum(["positive", "neutral", "negative", "mixed"]).nullable(),
      created_at_platform: z.string().datetime()
    })
  ),
  meta: MetaSchema
});

export const LeadListResponseSchema = z.object({
  items: z.array(LeadSchema),
  meta: MetaSchema
});

export const UpdateLeadRequestSchema = z.object({
  status: LeadStatusSchema,
  note: z.string().max(1000).optional()
});

export const TranslateResponseSchema = z.object({
  comment_id: z.string(),
  source_language: z.string(),
  target_language: z.string(),
  translated_text: z.string(),
  cached: z.boolean()
});

export const ReanalyzeResponseSchema = z.object({
  comment_id: z.string(),
  queued: z.boolean(),
  model_version: z.string()
});

export const KeywordSetEchoSchema = z.object({
  version: z.string(),
  terms: z.array(z.object({ term: z.string().min(1), weight: z.number().min(0).max(1) })),
  negation_terms: z.array(z.string()),
  conditional_terms: z.array(z.string()),
  updated_at: z.string().datetime()
});

// ----------------------------------------------------------------- 分析
export const SourcesResponseSchema = z.object({
  sources: z.array(
    z.object({
      source: z.enum(["recommend", "search", "external", "profile", "other"]),
      plays: z.number().int().min(0),
      share: z.number().min(0).max(1)
    })
  )
});

export const FunnelResponseSchema = z.object({
  stages: z.array(
    z.object({
      stage: z.enum(["comment", "high_intent", "lead", "contacted", "converted"]),
      value: z.number().int().min(0),
      conversion_from_previous: z.number().min(0).max(1)
    })
  )
});

// 注意：analytics.ts 已导出 BestTimeResponseSchema（matrix 形态），此处复用不重复定义

// ----------------------------------------------------------------- 知识库
export const KnowledgeBaseListResponseSchema = z.array(
  z.object({
    kb_id: z.string(),
    name: z.string(),
    chunk_strategy: z.enum(["fixed", "recursive", "semantic"]),
    top_k: z.number().int().min(1).max(50),
    doc_count: z.number().int().min(0)
  })
);

export const UpdateKnowledgeBaseRequestSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  chunk_strategy: z.enum(["fixed", "recursive", "semantic"]).optional(),
  top_k: z.number().int().min(1).max(50).optional()
});

export const KnowledgeDocumentListResponseSchema = z.array(
  z.object({
    doc_id: z.string(),
    kb_id: z.string(),
    filename: z.string(),
    status: z.enum(["pending", "indexing", "indexed", "failed"]),
    chunk_count: z.number().int().min(0)
  })
);

// ----------------------------------------------------------------- Webhook 入站
export const WebhookCommentsAckSchema = z.object({
  accepted: z.boolean(),
  deduped: z.boolean(),
  event_id: z.string()
});

// ----------------------------------------------------------------- 预览用：发布内容回显
export const PublishContentEchoSchema = PublishContentSchema;
