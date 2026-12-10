import { z } from "zod";
import { ROUTES, type RouteDef } from "./routes";
import { okEnvelope, errorEnvelope } from "./envelope";
import { API_ERROR_CODES } from "./errors";

import {
  CreatePublishTaskRequestSchema,
  CreatePublishTaskResponseSchema,
  PublishTaskSchema,
  PublishQuotaItemSchema
} from "./publish";
import { OAuthStartRequestSchema, OAuthStartResponseSchema, SocialAccountSchema } from "./social";
import { LeadSchema, ReplyRequestSchema, ReplyResponseSchema, LeadClaimResponseSchema } from "./signals";
import { OverviewResponseSchema, TrafficResponseSchema, WorkMetricSchema } from "./analytics";
import { KnowledgeSearchRequestSchema, KnowledgeSearchResponseSchema, KnowledgeBaseSchema } from "./knowledge";
import {
  InternalPublishStatusRequestSchema,
  InternalTokenRefreshCallbackSchema,
  InternalMetricIngestRequestSchema,
  InternalSignalAnalyzeRequestSchema
} from "./internal";
import {
  AccountHealthResponseSchema,
  CommentListResponseSchema,
  FunnelResponseSchema,
  KnowledgeBaseListResponseSchema,
  KnowledgeDocumentListResponseSchema,
  LeadListResponseSchema,
  LoginRequestSchema,
  LoginResponseSchema,
  MeResponseSchema,
  OAuthCallbackResponseSchema,
  PublishTaskListResponseSchema,
  ReanalyzeResponseSchema,
  RefreshRequestSchema,
  RefreshResponseSchema,
  RetryResponseSchema,
  CalendarResponseSchema,
  SocialAccountDetailResponseSchema,
  SocialGroupsResponseSchema,
  SourcesResponseSchema,
  TenantResponseSchema,
  TranslateResponseSchema,
  UpdateKnowledgeBaseRequestSchema,
  UpdateLeadRequestSchema,
  UpdateSocialAccountRequestSchema,
  WebhookCommentsAckSchema,
  KeywordSetEchoSchema
} from "./contracts-batch2";
import { OAuthCallbackRequestSchema } from "./social";
import { BestTimeResponseSchema } from "./analytics";

interface RouteIo {
  status?: number;
  requestBody?: z.ZodTypeAny;
  responseData?: z.ZodTypeAny;
}

/** 已具备完整请求/响应契约的路由；其余路由在 OpenAPI 中以占位描述出现（§2 契约待补）。 */
const ROUTE_IO: Readonly<Record<string, RouteIo>> = {
  "publish.tasks.create": {
    status: 202,
    requestBody: CreatePublishTaskRequestSchema,
    responseData: CreatePublishTaskResponseSchema
  },
  "publish.tasks.get": { responseData: PublishTaskSchema },
  "publish.quota": { responseData: z.array(PublishQuotaItemSchema) },
  "social.oauth.start": { requestBody: OAuthStartRequestSchema, responseData: OAuthStartResponseSchema },
  "social.accounts.list": { responseData: z.array(SocialAccountSchema) },
  "signals.leads.get": { responseData: LeadSchema },
  "signals.leads.claim": { responseData: LeadClaimResponseSchema },
  "signals.comments.reply": { requestBody: ReplyRequestSchema, responseData: ReplyResponseSchema },
  "analytics.overview": { responseData: OverviewResponseSchema },
  "analytics.traffic": { responseData: TrafficResponseSchema },
  "analytics.works": { responseData: z.array(WorkMetricSchema) },
  "knowledge.bases.create": { requestBody: KnowledgeBaseSchema, responseData: KnowledgeBaseSchema },
  "knowledge.search": { requestBody: KnowledgeSearchRequestSchema, responseData: KnowledgeSearchResponseSchema },
  "internal.publish.status": { requestBody: InternalPublishStatusRequestSchema },
  "internal.token.refreshCallback": { requestBody: InternalTokenRefreshCallbackSchema },
  "internal.metrics.ingest": { requestBody: InternalMetricIngestRequestSchema },

  // ---- 批次 2（T1-1：契约覆盖 16 → 43/66）----
  // identity
  "auth.login": { requestBody: LoginRequestSchema, responseData: LoginResponseSchema },
  "auth.refresh": { requestBody: RefreshRequestSchema, responseData: RefreshResponseSchema },
  "auth.me": { responseData: MeResponseSchema },
  "tenant.get": { responseData: TenantResponseSchema },
  // social
  "social.accounts.get": { responseData: SocialAccountDetailResponseSchema },
  "social.accounts.update": { requestBody: UpdateSocialAccountRequestSchema, responseData: SocialAccountDetailResponseSchema },
  "social.accounts.health": { responseData: AccountHealthResponseSchema },
  "social.groups.list": { responseData: SocialGroupsResponseSchema },
  "social.oauth.callback": { requestBody: OAuthCallbackRequestSchema, responseData: OAuthCallbackResponseSchema },
  // publish
  "publish.tasks.list": { responseData: PublishTaskListResponseSchema },
  "publish.tasks.retry": { responseData: RetryResponseSchema },
  "publish.calendar": { responseData: CalendarResponseSchema },
  // signals
  "signals.comments.list": { responseData: CommentListResponseSchema },
  "signals.comments.translate": { responseData: TranslateResponseSchema },
  "signals.comments.reanalyze": { responseData: ReanalyzeResponseSchema },
  "signals.leads.list": { responseData: LeadListResponseSchema },
  "signals.leads.update": { requestBody: UpdateLeadRequestSchema, responseData: LeadSchema },
  "signals.keywords.get": { responseData: KeywordSetEchoSchema },
  "signals.keywords.put": { requestBody: KeywordSetEchoSchema, responseData: KeywordSetEchoSchema },
  // analytics
  "analytics.sources": { responseData: SourcesResponseSchema },
  "analytics.funnel": { responseData: FunnelResponseSchema },
  "analytics.bestTime": { responseData: BestTimeResponseSchema },
  // knowledge
  "knowledge.bases.list": { responseData: KnowledgeBaseListResponseSchema },
  "knowledge.bases.update": { requestBody: UpdateKnowledgeBaseRequestSchema, responseData: KnowledgeBaseListResponseSchema },
  "knowledge.documents.list": { responseData: KnowledgeDocumentListResponseSchema },
  // internal / webhooks
  "internal.signals.analyze": { requestBody: InternalSignalAnalyzeRequestSchema },
  "webhooks.comments": { responseData: WebhookCommentsAckSchema }
};

export const CONTRACT_COVERAGE = {
  total: ROUTES.length,
  covered: Object.keys(ROUTE_IO).length,
  uncovered: ROUTES.filter((r) => !(r.id in ROUTE_IO)).map((r) => r.id)
};

export function buildOpenApiDocument() {
  // schema 组件收集：zod 4 原生 z.toJSONSchema(draft-2020-12) 转换。
  // 历史（v7/zod-to-openapi）：裸 zod schema 被 JSON.stringify 进产物，泄漏 _def 内部
  // 结构（冻结基线即存在的缺陷）；v9 的 registry.register 又依赖 extendZodWithOpenApi
  // 的 prototype 挂载，在 pnpm ESM/CJS 双 zod 实例下失灵 —— 故改用原生转换 + $ref。
  const schemas: Record<string, object> = {};
  const refOf = (id: string) => ({ $ref: "#/components/schemas/" + id });

  const pathItems = new Map<string, Record<string, unknown>>();

  for (const route of ROUTES) {
    const io = ROUTE_IO[route.id];
    const status = io?.status ?? 200;
    const responses: Record<string, unknown> = {};

    if (io?.responseData) {
      const id = "Ok_" + route.id;
      schemas[id] = z.toJSONSchema(okEnvelope(io.responseData), { target: "draft-2020-12" });
      responses[String(status)] = {
        description: "成功响应（统一包络）",
        content: { "application/json": { schema: refOf(id) } }
      };
    } else {
      responses[String(status)] = { description: "成功响应（契约待补：见 docs/07-api-routes.md §2）" };
    }
    if (!schemas["ErrorEnvelope"]) {
      schemas["ErrorEnvelope"] = z.toJSONSchema(errorEnvelope, { target: "draft-2020-12" });
    }
    responses["4XX"] = {
      description: `业务错误。错误码见 docs/07-api-routes.md §4.3（共 ${API_ERROR_CODES.length} 个）`,
      content: { "application/json": { schema: refOf("ErrorEnvelope") } }
    };

    const operation: Record<string, unknown> = {
      operationId: route.id,
      summary: route.id,
      tags: [route.tag],
      responses,
      "x-idempotent": route.idempotent,
      "x-authenticated": route.authenticated,
      "x-internal": route.internal
    };
    if (io?.requestBody) {
      const id = "Req_" + route.id;
      // 请求体按 input 语义（校验发生在入口）；响应按 output 语义
      schemas[id] = z.toJSONSchema(io.requestBody, { target: "draft-2020-12", io: "input" });
      operation["requestBody"] = {
        required: true,
        content: { "application/json": { schema: refOf(id) } }
      };
    }

    const item = pathItems.get(route.path) ?? {};
    item[route.method.toLowerCase()] = operation;
    pathItems.set(route.path, item);
  }

  const doc: Record<string, unknown> = {
    openapi: "3.1.0",
    info: {
      title: "YYC³ AI Family Agent · Public API",
      version: "1.0.0",
      description: "契约真相源为 packages/contracts；文档真相源为 docs/07-api-routes.md"
    },
    servers: [{ url: "https://{tenantSlug}.app.example.com", variables: { tenantSlug: { default: "demo" } } }],
    components: { schemas },
    paths: Object.fromEntries([...pathItems.entries()].sort((a, b) => a[0].localeCompare(b[0]))),
    "x-contract-coverage": CONTRACT_COVERAGE
  };
  return doc;
}

export function routeOf(id: string): RouteDef | undefined {
  return ROUTES.find((r) => r.id === id);
}
