import { describe, expect, it } from "vitest";
import { SignJWT } from "jose";
import { buildGateway } from "../../apps/gateway/src/server";
import { compileTenantContext, isPublicPath, mustReturn404 } from "../../apps/gateway/src/context";
import { TenantContextError } from "@yyc3/tenant-context";

/**
 * 网关边界断言：这些用例若失败，说明「可信租户上下文」这条防线已经不成立。
 * 背景缺陷 B-5：曾出现未认证请求被透传到后端从而返回 500，必须由网关就地返回 401。
 */
const JWT_SECRET = "test-jwt-secret";
const INTERNAL_SECRET = "test-internal-secret";
const TENANT = "11111111-1111-4111-8111-111111111111";

function gateway(resolve: (userId: string) => Promise<string | null> = async () => TENANT) {
  return buildGateway({
    upstreamBaseUrl: "http://127.0.0.1:1", // 不可达：认证失败的用例不应走到 fetch
    jwtSecret: JWT_SECRET,
    internalSecret: INTERNAL_SECRET,
    resolveAuthoritativeTenant: resolve
  });
}

async function token(userId = "u-1") {
  return new SignJWT({ roles: ["owner"] })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(new TextEncoder().encode(JWT_SECRET));
}

describe("网关红线：/internal/* 对公网必须 404", () => {
  it("mustReturn404 只匹配 internal 前缀", () => {
    expect(mustReturn404("/api/v1/internal/publish/status")).toBe(true);
    expect(mustReturn404("/api/v1/publish/tasks")).toBe(false);
  });

  it("实际请求返回 404（不是 401/403，避免被探测）", async () => {
    const app = gateway();
    const res = await app.inject({ method: "POST", url: "/api/v1/internal/publish/status", payload: {} });
    expect(res.statusCode).toBe(404);
    expect(res.json().code).toBe("RESOURCE_NOT_FOUND");
  });
});

describe("网关认证：缺失/非法凭证必须 401，越权 403（缺陷 B-5 回归）", () => {
  it("无 Authorization → 401", async () => {
    const res = await gateway().inject({ method: "GET", url: "/api/v1/publish/quota" });
    expect(res.statusCode).toBe(401);
    expect(res.json().code).toBe("AUTH_UNAUTHORIZED");
  });

  it("非法令牌 → 401", async () => {
    const res = await gateway().inject({
      method: "GET",
      url: "/api/v1/publish/quota",
      headers: { authorization: "Bearer not-a-real-token" }
    });
    expect(res.statusCode).toBe(401);
  });

  it("主体未关联租户 → 401", async () => {
    const res = await gateway(async () => null).inject({
      method: "GET",
      url: "/api/v1/publish/quota",
      headers: { authorization: `Bearer ${await token()}` }
    });
    expect(res.statusCode).toBe(401);
    expect(res.json().code).toBe("AUTH_UNAUTHORIZED");
  });

  it("公网 X-Tenant-ID 与权威租户不一致 → 403（不得直传后端）", async () => {
    const res = await gateway().inject({
      method: "GET",
      url: "/api/v1/publish/quota",
      headers: { authorization: `Bearer ${await token()}`, "x-tenant-id": "99999999-9999-4999-8999-999999999999" }
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().code).toBe("AUTH_FORBIDDEN");
  });
});

describe("租户上下文编译（纯函数）", () => {
  it("公开路径识别", () => {
    expect(isPublicPath("/api/v1/auth/login")).toBe(true);
    expect(isPublicPath("/api/v1/webhooks/tiktok/comments")).toBe(true);
    expect(isPublicPath("/api/v1/publish/tasks")).toBe(false);
  });

  it("主体 ID 一致时正常编译并出具签名", () => {
    const { context, signed } = compileTenantContext(
      { path: "/api/v1/publish/quota", requestId: "r1", claimedTenantId: TENANT },
      { userId: "u-1", authoritativeTenantId: TENANT, roles: ["owner"] },
      INTERNAL_SECRET
    );
    expect(context.tenantId).toBe(TENANT);
    expect(signed.payload.length).toBeGreaterThan(10);
    expect(signed.signature.length).toBeGreaterThan(10);
  });

  it("不一致时抛 TenantContextError(mismatch)", () => {
    expect(() =>
      compileTenantContext(
        { path: "/x", requestId: "r2", claimedTenantId: "99999999-9999-4999-8999-999999999999" },
        { userId: "u-1", authoritativeTenantId: TENANT, roles: [] },
        INTERNAL_SECRET
      )
    ).toThrow(TenantContextError);
  });
});
