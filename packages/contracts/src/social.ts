import { z } from "zod";
import { PlatformSchema, AccountStatusSchema } from "./enums";

export const OAuthStartRequestSchema = z.object({
  platform: PlatformSchema,
  redirect_uri: z.string().url()
});

export const OAuthStartResponseSchema = z.object({
  authorize_url: z.string().url(),
  state: z.string().min(16)
});

export const OAuthCallbackRequestSchema = z.object({
  platform: PlatformSchema,
  code: z.string().min(1),
  state: z.string().min(16)
});

export const SocialAccountSchema = z.object({
  account_id: z.string(),
  platform: PlatformSchema,
  display_name: z.string(),
  group_name: z.enum(["core", "growth", "matrix"]).nullable(),
  status: AccountStatusSchema,
  scope_snapshot: z.array(z.string()).default([]),
  app_review_passed: z.boolean(),
  proxy_region: z.string().nullable(),
  timezone: z.string().nullable(),
  created_at: z.string().datetime()
});
export type SocialAccount = z.infer<typeof SocialAccountSchema>;

export const AccountHealthSchema = z.object({
  account_id: z.string(),
  token_expires_at: z.string().datetime().nullable(),
  refresh_failures: z.number().int().min(0),
  publish_failures_24h: z.number().int().min(0),
  rate_limited: z.boolean(),
  last_checked_at: z.string().datetime()
});

export const UpdateAccountRequestSchema = z
  .object({
    group_name: z.enum(["core", "growth", "matrix"]).optional(),
    proxy_region: z.string().optional(),
    timezone: z.string().optional(),
    note: z.string().max(500).optional()
  })
  .refine(
    (v) => !(v.proxy_region && !v.timezone) && !(v.timezone && !v.proxy_region),
    { message: "proxy_region 与 timezone 必须联动更新（docs/09-platform-adapter.md §9）" }
  );
