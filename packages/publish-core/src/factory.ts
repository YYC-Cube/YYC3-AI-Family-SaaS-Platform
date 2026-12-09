import { PrismaPublishRepository, type PrismaLike } from "./prisma-repository";
import { InMemoryAccountLock, type AccountLock } from "./lock";
import { RedisAccountLock, type RedisLike } from "./redis-lock";
import { InMemoryPublishRepository, type PublishRepository } from "./repo";

export interface FactoryEnv {
  DATABASE_URL?: string;
  REDIS_URL?: string;
}

export interface FactoryClients {
  prisma?: PrismaLike;
  redis?: RedisLike;
}

/**
 * 仓储工厂：有 DATABASE_URL 且注入 Prisma 客户端 → Prisma 实现；否则内存实现。
 * 调用方（api/worker）不感知实现差异 —— 仓储接口签名两者一致。
 */
export function createPublishRepository(env: FactoryEnv, clients: FactoryClients = {}): PublishRepository {
  if (env.DATABASE_URL && clients.prisma) return new PrismaPublishRepository(clients.prisma);
  return new InMemoryPublishRepository();
}

export function createAccountLock(env: FactoryEnv, clients: FactoryClients = {}): AccountLock {
  if (env.REDIS_URL && clients.redis) return new RedisAccountLock(clients.redis);
  return new InMemoryAccountLock();
}

export function backendOf(env: FactoryEnv, clients: FactoryClients = {}): {
  repository: "prisma" | "memory";
  lock: "redis" | "memory";
} {
  return {
    repository: env.DATABASE_URL && clients.prisma ? "prisma" : "memory",
    lock: env.REDIS_URL && clients.redis ? "redis" : "memory"
  };
}
