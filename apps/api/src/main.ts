import { PrismaClient } from "@prisma/client";
import Redis from "ioredis";
import {
  StaticQuotaRegistry,
  backendOf,
  createAccountLock,
  createPublishQueue,
  createPublishRepository
} from "@yyc3/publish-core";
import { PublishService } from "./service";
import { buildApiServer } from "./server";

const port = Number(process.env.API_PORT ?? 8787);
const internalSecret = process.env.INTERNAL_SECRET ?? "dev-internal-secret";

// 后端选择（docs/10-附录/06-会话压缩与交接.md T0-1/T0-2）：
//   有 DATABASE_URL + REDIS_URL → Prisma + Redis + BullMQ 队列（H-7）；
//   否则退回内存实现（骨架期行为不变）
const prisma = process.env.DATABASE_URL ? new PrismaClient() : undefined;
const redis = process.env.REDIS_URL ? new Redis(process.env.REDIS_URL, { maxRetriesPerRequest: 2 }) : undefined;
// BullMQ 要求独立连接且 maxRetriesPerRequest: null（与锁连接分离）
const queueRedis = process.env.REDIS_URL ? new Redis(process.env.REDIS_URL, { maxRetriesPerRequest: null }) : undefined;

const repo = createPublishRepository(process.env, { prisma: prisma as never, redis: redis as never });
const lock = createAccountLock(process.env, { prisma: prisma as never, redis: redis as never });
const queue = createPublishQueue(process.env, { redis: queueRedis as never });

console.log(
  "api backend:",
  JSON.stringify(backendOf(process.env, { prisma: prisma as never, redis: redis as never }))
);

const service = new PublishService({ repo, quota: new StaticQuotaRegistry(), lock, queue });

const app = buildApiServer({
  service,
  repo,
  internalSecret,
  devTenantContext: {
    tenantId: "11111111-1111-4111-8111-111111111111",
    userId: "22222222-2222-4222-8222-222222222222",
    roles: ["owner"],
    requestId: "dev"
  }
});

const shutdown = async () => {
  await app.close();
  await queue.close();
  await prisma?.$disconnect();
  redis?.disconnect();
  queueRedis?.disconnect();
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

// 容器内必须监听 0.0.0.0，否则宿主端口映射不可达（本机开发默认 127.0.0.1 更安全）
const host = process.env.API_HOST ?? "127.0.0.1";
await app.listen({ port, host });
console.log("api listening on http://" + host + ":" + port);
