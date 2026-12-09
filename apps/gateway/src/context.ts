import { TenantContextError, signTenantContext, type TenantContext, type SignedContext } from "@yyc3/tenant-context";

export interface GatewayInput {
  path: string;
  authorization?: string;
  /** 公网传入的 X-Tenant-ID —— 只作路由辅助，**不得**作为授权依据 */
  claimedTenantId?: string;
  requestId: string;
  apiVersion?: string;
}

export const PUBLIC_PATH_PREFIXES = ["/api/v1/auth/login", "/api/v1/auth/refresh", "/api/v1/social/oauth/callback", "/api/v1/webhooks/"];
export const INTERNAL_PATH_PREFIX = "/api/v1/internal/";

/** 红线：/internal/* 必须由网关于公网返回 404（不是 403），避免被探测。 */
export function mustReturn404(path: string): boolean {
  return path.startsWith(INTERNAL_PATH_PREFIX);
}

export function isPublicPath(path: string): boolean {
  return PUBLIC_PATH_PREFIXES.some((p) => path.startsWith(p));
}

export interface VerifiedSubject {
  userId: string;
  /** 由主体 → 权威租户目录（tenant_members）查出的权威 tenant_id */
  authoritativeTenantId: string;
  roles: string[];
}

/**
 * 租户上下文编译：验凭证 → 查权威租户 → 与公网声明比对 → 不一致即拒绝。
 * 绝不向后端同时转发两个可能冲突的值（docs/07-api-routes.md §1.2）。
 */
export function compileTenantContext(
  input: GatewayInput,
  verified: VerifiedSubject,
  secret: string
): { context: TenantContext; signed: SignedContext } {
  if (input.claimedTenantId && input.claimedTenantId !== verified.authoritativeTenantId) {
    throw new TenantContextError("X-Tenant-ID 与权威租户不匹配，已拒绝", "mismatch");
  }
  const context: TenantContext = {
    tenantId: verified.authoritativeTenantId,
    userId: verified.userId,
    roles: verified.roles,
    requestId: input.requestId,
    ...(input.apiVersion ? { apiVersion: input.apiVersion } : {})
  };
  return { context, signed: signTenantContext(context, secret) };
}
