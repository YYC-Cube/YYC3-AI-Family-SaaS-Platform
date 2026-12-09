import { PrismaPublishRepository, type PrismaLike } from "./prisma-repository";
import { InMemoryAccountLock, type AccountLock } from "./lock";
import { RedisAccountLock, type RedisLike } from "./redis-lock";
import { InMemoryPublishRepository, type PublishRepository } from "./repo";
import { BullMQPublishQueue, InMemoryPublishQueue, type PublishQueue } from "./queue";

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

/**
 * 队列工厂：有 REDIS_URL 且注入 Redis 连接 → BullMQ（按平台拆分队列，H-7）；
 * 否则内存降级（enqueue 即丢，保持骨架期接口面）。
 */
export function createPublishQueue(env: FactoryEnv, clients: FactoryClients = {}): PublishQueue {
  if (env.REDIS_URL && clients.redis) return new BullMQPublishQueue(clients.redis as never);
  return new InMemoryPublishQueue();
}

export function backendOf(env: FactoryEnv, clients: FactoryClients = {}): {
  repository: "prisma" | "memory";
  lock: "redis" | "memory";
  queue: "bullmq" | "memory";
} {
  return {
    repository: env.DATABASE_URL && clients.prisma ? "prisma" : "memory",
    lock: env.REDIS_URL && clients.redis ? "redis" : "memory",
    queue: env.REDIS_URL && clients.redis ? "bullmq" : "memory"
  };
}
