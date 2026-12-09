/**
 * 路由真相源的代码镜像。必须与 docs/07-api-routes.md §2 逐行对应。
 * 契约测试 test/contract/routes.test.ts 会解析文档表格并与本数组比对，缺一即失败。
 */
export type HttpMethod = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";

export type RouteTag =
  | "identity"
  | "social"
  | "ai"
  | "publish"
  | "analytics"
  | "signals"
  | "knowledge"
  | "webhooks"
  | "internal";

export interface RouteDef {
  id: string;
  method: HttpMethod;
  path: string;
  tag: RouteTag;
  /** 是否要求 Idempotency-Key（docs/07-api-routes.md §1.2、§5） */
  idempotent: boolean;
  /** 是否需要租户会话（false = 公开路由，但仍需验签或验 state） */
  authenticated: boolean;
  /** 网关对公网必须返回 404（§2.9 红线） */
  internal: boolean;
}

export const ROUTES: readonly RouteDef[] = [
  // §2.1 认证与租户
  { id: "auth.login", method: "POST", path: "/api/v1/auth/login", tag: "identity", idempotent: false, authenticated: false, internal: false },
  { id: "auth.refresh", method: "POST", path: "/api/v1/auth/refresh", tag: "identity", idempotent: false, authenticated: false, internal: false },
  { id: "auth.logout", method: "POST", path: "/api/v1/auth/logout", tag: "identity", idempotent: true, authenticated: true, internal: false },
  { id: "auth.me", method: "GET", path: "/api/v1/auth/me", tag: "identity", idempotent: false, authenticated: true, internal: false },
  { id: "tenant.get", method: "GET", path: "/api/v1/tenants/{tenantId}", tag: "identity", idempotent: false, authenticated: true, internal: false },
  { id: "tenant.update", method: "PATCH", path: "/api/v1/tenants/{tenantId}", tag: "identity", idempotent: true, authenticated: true, internal: false },
  { id: "tenant.members.list", method: "GET", path: "/api/v1/tenants/{tenantId}/members", tag: "identity", idempotent: false, authenticated: true, internal: false },
  { id: "tenant.members.invite", method: "POST", path: "/api/v1/tenants/{tenantId}/members", tag: "identity", idempotent: true, authenticated: true, internal: false },
  { id: "member.update", method: "PATCH", path: "/api/v1/members/{memberId}", tag: "identity", idempotent: true, authenticated: true, internal: false },

  // §2.2 社媒账号
  { id: "social.oauth.start", method: "POST", path: "/api/v1/social/oauth/{platform}/start", tag: "social", idempotent: true, authenticated: true, internal: false },
  { id: "social.oauth.callback", method: "POST", path: "/api/v1/social/oauth/callback", tag: "social", idempotent: true, authenticated: false, internal: false },
  { id: "social.accounts.list", method: "GET", path: "/api/v1/social/accounts", tag: "social", idempotent: false, authenticated: true, internal: false },
  { id: "social.accounts.get", method: "GET", path: "/api/v1/social/accounts/{accountId}", tag: "social", idempotent: false, authenticated: true, internal: false },
  { id: "social.accounts.update", method: "PATCH", path: "/api/v1/social/accounts/{accountId}", tag: "social", idempotent: true, authenticated: true, internal: false },
  { id: "social.accounts.delete", method: "DELETE", path: "/api/v1/social/accounts/{accountId}", tag: "social", idempotent: true, authenticated: true, internal: false },
  { id: "social.accounts.health", method: "GET", path: "/api/v1/social/accounts/{accountId}/health", tag: "social", idempotent: false, authenticated: true, internal: false },
  { id: "social.accounts.reauthorize", method: "POST", path: "/api/v1/social/accounts/{accountId}/reauthorize", tag: "social", idempotent: true, authenticated: true, internal: false },
  { id: "social.groups.list", method: "GET", path: "/api/v1/social/groups", tag: "social", idempotent: false, authenticated: true, internal: false },

  // §2.3 内容生成与素材
  { id: "ai.parseUrl", method: "POST", path: "/api/v1/ai/parse-url", tag: "ai", idempotent: true, authenticated: true, internal: false },
  { id: "ai.generateCopy", method: "POST", path: "/api/v1/ai/generate-copy", tag: "ai", idempotent: true, authenticated: true, internal: false },
  { id: "ai.imageGenerate", method: "POST", path: "/api/v1/ai/image-generate", tag: "ai", idempotent: true, authenticated: true, internal: false },
  { id: "ai.videoRecreate.create", method: "POST", path: "/api/v1/ai/video-recreate", tag: "ai", idempotent: true, authenticated: true, internal: false },
  { id: "ai.videoRecreate.get", method: "GET", path: "/api/v1/ai/video-recreate/{jobId}", tag: "ai", idempotent: false, authenticated: true, internal: false },
  { id: "ai.videoRecreate.review", method: "POST", path: "/api/v1/ai/video-recreate/{jobId}/scenes/{sceneId}/review", tag: "ai", idempotent: true, authenticated: true, internal: false },
  { id: "ai.videoRecreate.cancel", method: "POST", path: "/api/v1/ai/video-recreate/{jobId}/cancel", tag: "ai", idempotent: true, authenticated: true, internal: false },
  { id: "media.upload", method: "POST", path: "/api/v1/media/upload", tag: "ai", idempotent: true, authenticated: true, internal: false },
  { id: "media.get", method: "GET", path: "/api/v1/media/{mediaId}", tag: "ai", idempotent: false, authenticated: true, internal: false },

  // §2.4 发布
  { id: "publish.tasks.create", method: "POST", path: "/api/v1/publish/tasks", tag: "publish", idempotent: true, authenticated: true, internal: false },
  { id: "publish.tasks.list", method: "GET", path: "/api/v1/publish/tasks", tag: "publish", idempotent: false, authenticated: true, internal: false },
  { id: "publish.tasks.get", method: "GET", path: "/api/v1/publish/tasks/{taskId}", tag: "publish", idempotent: false, authenticated: true, internal: false },
  { id: "publish.tasks.retry", method: "POST", path: "/api/v1/publish/tasks/{taskId}/retry", tag: "publish", idempotent: true, authenticated: true, internal: false },
  { id: "publish.tasks.cancel", method: "POST", path: "/api/v1/publish/tasks/{taskId}/cancel", tag: "publish", idempotent: true, authenticated: true, internal: false },
  { id: "publish.calendar", method: "GET", path: "/api/v1/publish/calendar", tag: "publish", idempotent: false, authenticated: true, internal: false },
  { id: "publish.quota", method: "GET", path: "/api/v1/publish/quota", tag: "publish", idempotent: false, authenticated: true, internal: false },

  // §2.5 数据分析
  { id: "analytics.overview", method: "GET", path: "/api/v1/analytics/overview", tag: "analytics", idempotent: false, authenticated: true, internal: false },
  { id: "analytics.traffic", method: "GET", path: "/api/v1/analytics/traffic", tag: "analytics", idempotent: false, authenticated: true, internal: false },
  { id: "analytics.works", method: "GET", path: "/api/v1/analytics/works", tag: "analytics", idempotent: false, authenticated: true, internal: false },
  { id: "analytics.sources", method: "GET", path: "/api/v1/analytics/sources", tag: "analytics", idempotent: false, authenticated: true, internal: false },
  { id: "analytics.funnel", method: "GET", path: "/api/v1/analytics/funnel", tag: "analytics", idempotent: false, authenticated: true, internal: false },
  { id: "analytics.bestTime", method: "GET", path: "/api/v1/analytics/best-time", tag: "analytics", idempotent: false, authenticated: true, internal: false },
  { id: "analytics.benchmarks", method: "GET", path: "/api/v1/analytics/benchmarks", tag: "analytics", idempotent: false, authenticated: true, internal: false },

  // §2.6 评论与线索
  { id: "signals.comments.list", method: "GET", path: "/api/v1/signals/comments", tag: "signals", idempotent: false, authenticated: true, internal: false },
  { id: "signals.comments.reply", method: "POST", path: "/api/v1/signals/comments/{commentId}/reply", tag: "signals", idempotent: true, authenticated: true, internal: false },
  { id: "signals.comments.translate", method: "POST", path: "/api/v1/signals/comments/{commentId}/translate", tag: "signals", idempotent: true, authenticated: true, internal: false },
  { id: "signals.comments.reanalyze", method: "POST", path: "/api/v1/signals/comments/{commentId}/reanalyze", tag: "signals", idempotent: true, authenticated: true, internal: false },
  { id: "signals.leads.list", method: "GET", path: "/api/v1/signals/leads", tag: "signals", idempotent: false, authenticated: true, internal: false },
  { id: "signals.leads.get", method: "GET", path: "/api/v1/signals/leads/{leadId}", tag: "signals", idempotent: false, authenticated: true, internal: false },
  { id: "signals.leads.claim", method: "POST", path: "/api/v1/signals/leads/{leadId}/claim", tag: "signals", idempotent: true, authenticated: true, internal: false },
  { id: "signals.leads.update", method: "PATCH", path: "/api/v1/signals/leads/{leadId}", tag: "signals", idempotent: true, authenticated: true, internal: false },
  { id: "signals.keywords.get", method: "GET", path: "/api/v1/signals/keywords", tag: "signals", idempotent: false, authenticated: true, internal: false },
  { id: "signals.keywords.put", method: "PUT", path: "/api/v1/signals/keywords", tag: "signals", idempotent: true, authenticated: true, internal: false },

  // §2.7 知识库
  { id: "knowledge.bases.list", method: "GET", path: "/api/v1/knowledge/bases", tag: "knowledge", idempotent: false, authenticated: true, internal: false },
  { id: "knowledge.bases.create", method: "POST", path: "/api/v1/knowledge/bases", tag: "knowledge", idempotent: true, authenticated: true, internal: false },
  { id: "knowledge.bases.update", method: "PATCH", path: "/api/v1/knowledge/bases/{kbId}", tag: "knowledge", idempotent: true, authenticated: true, internal: false },
  { id: "knowledge.documents.create", method: "POST", path: "/api/v1/knowledge/bases/{kbId}/documents", tag: "knowledge", idempotent: true, authenticated: true, internal: false },
  { id: "knowledge.documents.list", method: "GET", path: "/api/v1/knowledge/bases/{kbId}/documents", tag: "knowledge", idempotent: false, authenticated: true, internal: false },
  { id: "knowledge.documents.delete", method: "DELETE", path: "/api/v1/knowledge/documents/{docId}", tag: "knowledge", idempotent: true, authenticated: true, internal: false },
  { id: "knowledge.search", method: "POST", path: "/api/v1/knowledge/search", tag: "knowledge", idempotent: true, authenticated: true, internal: false },

  // §2.8 Webhook 入站
  { id: "webhooks.comments", method: "POST", path: "/api/v1/webhooks/{platform}/comments", tag: "webhooks", idempotent: true, authenticated: false, internal: false },
  { id: "webhooks.publishStatus", method: "POST", path: "/api/v1/webhooks/{platform}/publish-status", tag: "webhooks", idempotent: true, authenticated: false, internal: false },
  { id: "webhooks.payments", method: "POST", path: "/api/v1/webhooks/payments/{provider}", tag: "webhooks", idempotent: true, authenticated: false, internal: false },

  // §2.9 内部路由（公网 404）
  { id: "internal.token.refreshCallback", method: "POST", path: "/api/v1/internal/token/refresh-callback", tag: "internal", idempotent: true, authenticated: false, internal: true },
  { id: "internal.publish.status", method: "POST", path: "/api/v1/internal/publish/status", tag: "internal", idempotent: true, authenticated: false, internal: true },
  { id: "internal.metrics.ingest", method: "POST", path: "/api/v1/internal/metrics/ingest", tag: "internal", idempotent: true, authenticated: false, internal: true },
  { id: "internal.signals.analyze", method: "POST", path: "/api/v1/internal/signals/analyze", tag: "internal", idempotent: true, authenticated: false, internal: true },
  { id: "internal.tenants.verify", method: "POST", path: "/api/v1/internal/tenants/verify", tag: "internal", idempotent: true, authenticated: false, internal: true }
];

export const ROUTES_BY_ID: Readonly<Record<string, RouteDef>> = Object.fromEntries(
  ROUTES.map((r) => [r.id, r])
);

export function isInternalPath(path: string): boolean {
  return path.startsWith("/api/v1/internal/");
}
