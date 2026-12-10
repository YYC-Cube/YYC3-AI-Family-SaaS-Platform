import { buildGateway } from "./server";

const port = Number(process.env.GATEWAY_PORT ?? 8788);
const upstream = process.env.UPSTREAM_BASE_URL ?? "http://127.0.0.1:8787";
const jwtSecret = process.env.JWT_SECRET ?? "dev-jwt-secret";
const internalSecret = process.env.INTERNAL_SECRET ?? "dev-internal-secret";

// 租户解析端点：启动时由环境配置一次性构造的静态 URL（非请求期用户输入），
// 仅指向内部 api 服务 —— 不构成 SSRF 面（无用户可控 host）。
const tenantResolveUrl = upstream.replace(/\/$/, "") + "/api/v1/internal/tenants/verify";

const app = buildGateway({
  upstreamBaseUrl: upstream,
  jwtSecret,
  internalSecret,
  // 权威租户解析（DOC-07 §1.2）：gateway 不持 DB，经 api 的 internal.tenants.verify
  // 查 tenant_members（契约 routes.ts:114）。未命中/解析失败一律 null → 401 语义，
  // 不再使用骨架期的 demo 全映射。
  resolveAuthoritativeTenant: async (userId) => {
    try {
      const res = await fetch(tenantResolveUrl, {
        method: "POST",
        headers: { "content-type": "application/json", "x-internal-secret": internalSecret },
        body: JSON.stringify({ user_id: userId })
      });
      if (!res.ok) return null;
      const j = (await res.json()) as { data?: { verified?: boolean; tenant_id?: string } };
      return j.data?.verified && j.data.tenant_id ? j.data.tenant_id : null;
    } catch {
      return null; // 上游不可达按未认证处理（fail closed）
    }
  }
});

const host = process.env.GATEWAY_HOST ?? "127.0.0.1"; // 容器内需 0.0.0.0
await app.listen({ port, host });
console.log("gateway listening on http://" + host + ":" + port + " -> " + upstream + " (tenant resolve via internal.tenants.verify)");
