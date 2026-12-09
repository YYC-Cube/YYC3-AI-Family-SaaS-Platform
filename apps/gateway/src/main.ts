import { buildGateway } from "./server";

const port = Number(process.env.GATEWAY_PORT ?? 8788);
const upstream = process.env.UPSTREAM_BASE_URL ?? "http://127.0.0.1:8787";
const jwtSecret = process.env.JWT_SECRET ?? "dev-jwt-secret";
const internalSecret = process.env.INTERNAL_SECRET ?? "dev-internal-secret";
const demoTenant = "11111111-1111-4111-8111-111111111111";

const app = buildGateway({
  upstreamBaseUrl: upstream,
  jwtSecret,
  internalSecret,
  // 骨架期：任何主体都映射到演示租户；生产必须查 tenant_members（DOC-07 §1.2）
  resolveAuthoritativeTenant: async (userId) => (userId ? demoTenant : null)
});

const host = process.env.GATEWAY_HOST ?? "127.0.0.1"; // 容器内需 0.0.0.0
await app.listen({ port, host });
console.log("gateway listening on http://" + host + ":" + port + " -> " + upstream);
