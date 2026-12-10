import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * 可信租户上下文。**只能由网关创建**（docs/07-api-routes.md §1.2、docs/03-architecture.md §2.2）。
 * 业务服务只消费，不得从请求头自行解析。
 */
export interface TenantContext {
  tenantId: string;
  userId: string;
  roles: string[];
  requestId: string;
  apiVersion?: string;
}

export class TenantContextError extends Error {
  constructor(
    message: string,
    readonly reason: "missing" | "invalid" | "mismatch" | "forbidden"
  ) {
    super(message);
    this.name = "TenantContextError";
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function assertTenantId(tenantId: string): void {
  if (!UUID_RE.test(tenantId)) {
    throw new TenantContextError(`tenant_id 必须是 UUID，收到: ${tenantId}`, "invalid");
  }
}

/**
 * 生成 RLS 会话变量语句与绑定参数。必须与业务查询处于**同一事务**内执行，否则 RLS 静默失效
 * （docs/14-traceability-closure.md §7 S-1、docs/08-data-architecture.md §3.2）。
 *
 * 参数化实现：`SELECT set_config('app.tenant_id', $1, true)` —— set_config 第三参 true
 * 等价 SET LOCAL（事务作用域，提交/回滚自动还原）；租户值经 $1 绑定，杜绝拼接注入面。
 * assertTenantId 前置校验保留为纵深防御（防线 1），参数化绑定是防线 2。
 */
export function buildSetLocalSql(tenantId: string): { sql: string; values: string[] } {
  assertTenantId(tenantId);
  return { sql: "SELECT set_config('app.tenant_id', $1, true)", values: [tenantId] };
}

export function buildResetSql(): string {
  return "RESET app.tenant_id";
}

/**
 * 跨租户访问一律按"对象不存在"处理（返回 404 语义），避免存在性泄露。
 * 对应标准错误码 RESOURCE_NOT_FOUND。
 */
export function assertSameTenant(resourceTenantId: string, ctx: TenantContext): void {
  if (!ctx?.tenantId) throw new TenantContextError("缺少租户上下文", "missing");
  if (resourceTenantId !== ctx.tenantId) {
    throw new TenantContextError("对象不属于当前租户", "mismatch");
  }
}

export interface SignedContext {
  payload: string;
  signature: string;
}

/** 网关注入内部可信上下文：HMAC-SHA256(secret, payload)。 */
export function signTenantContext(ctx: TenantContext, secret: string): SignedContext {
  const payload = Buffer.from(JSON.stringify(ctx), "utf8").toString("base64url");
  const signature = createHmac("sha256", secret).update(payload).digest("base64url");
  return { payload, signature };
}

export function verifyTenantContext(signed: SignedContext, secret: string): TenantContext {
  const expected = createHmac("sha256", secret).update(signed.payload).digest("base64url");
  const a = Buffer.from(expected);
  const b = Buffer.from(signed.signature ?? "");
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    throw new TenantContextError("内部租户上下文验签失败", "invalid");
  }
  const parsed = JSON.parse(Buffer.from(signed.payload, "base64url").toString("utf8")) as TenantContext;
  assertTenantId(parsed.tenantId);
  return parsed;
}
