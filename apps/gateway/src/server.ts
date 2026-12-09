import Fastify from "fastify";
import { TenantContextError } from "@yyc3/tenant-context";
import { composeTenantHeaders, verifyBearer } from "./auth";
import { compileTenantContext, isPublicPath, mustReturn404 } from "./context";

export interface GatewayOptions {
  upstreamBaseUrl: string;
  jwtSecret: string;
  internalSecret: string;
  /** 骨架期：主体 → 权威租户目录的替身实现，生产替换为 tenant_members 查询 */
  resolveAuthoritativeTenant: (userId: string) => Promise<string | null>;
}

export function buildGateway(opts: GatewayOptions) {
  const app = Fastify({ logger: false });

  // 未认证/越权必须在网关就地返回 401/403，绝不能透传到后端变成 500
  app.setErrorHandler((rawErr, _req, reply) => {
    const err = rawErr as Error;
    if (err instanceof TenantContextError) {
      const status = err.reason === "mismatch" ? 403 : 401;
      return reply.status(status).send({
        code: status === 403 ? "AUTH_FORBIDDEN" : "AUTH_UNAUTHORIZED",
        message: err.message,
        retryable: false
      });
    }
    return reply.status(500).send({ code: "INTERNAL_ERROR", message: err.message, retryable: true });
  });

  app.all("/*", async (req, reply) => {
    const path = req.url.split("?")[0] ?? req.url;

    // 红线一：/internal/* 对公网 404
    if (mustReturn404(path)) {
      return reply.status(404).send({ code: "RESOURCE_NOT_FOUND", message: "Not Found", retryable: false });
    }

    const requestId = (req.headers["x-request-id"] as string | undefined) ?? crypto.randomUUID();
    const upstream = new URL(path, opts.upstreamBaseUrl);
    const headers: Record<string, string> = { "x-request-id": requestId, "content-type": "application/json" };

    if (!isPublicPath(path)) {
      const verified = await verifyBearer(req.headers.authorization, opts.jwtSecret);
      const tenantId = await opts.resolveAuthoritativeTenant(verified.userId);
      if (!tenantId) {
        return reply.status(401).send({ code: "AUTH_UNAUTHORIZED", message: "主体未关联租户", retryable: false });
      }
      const { signed } = compileTenantContext(
        {
          path,
          requestId,
          ...(req.headers.authorization ? { authorization: req.headers.authorization } : {}),
          ...(req.headers["x-tenant-id"] ? { claimedTenantId: String(req.headers["x-tenant-id"]) } : {})
        },
        { userId: verified.userId, authoritativeTenantId: tenantId, roles: verified.roles },
        opts.internalSecret
      );
      Object.assign(headers, composeTenantHeaders(signed));
    }

    const res = await fetch(upstream, {
      method: req.method,
      headers,
      ...(req.method === "GET" || req.method === "HEAD" ? {} : { body: JSON.stringify(req.body ?? {}) })
    });
    const text = await res.text();

    // 透传上游响应头（幂等标记、限流余量、Retry-After 等），排除逐跳头与长度相关头
    const hopByHop = new Set(["content-length", "content-encoding", "transfer-encoding", "connection", "keep-alive"]);
    for (const [k, v] of res.headers) {
      if (hopByHop.has(k.toLowerCase()) || v === null) continue;
      reply.header(k, v);
    }

    return reply.status(res.status).send(text);
  });

  return app;
}
