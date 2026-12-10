import { buildSetLocalSql, assertTenantId } from "@yyc3/tenant-context";

/**
 * 最小可用的 Prisma 事务客户端形状。不直接依赖 @prisma/client 类型，
 * 以便同一套代码在内存实现与 Prisma 实现之间切换。
 */
export interface TenantTxClient {
  $executeRawUnsafe(sql: string, ...values: unknown[]): Promise<number>;
}

export interface TenantTxRunner extends TenantTxClient {
  $transaction<T>(fn: (tx: TenantTxClient) => Promise<T>): Promise<T>;
}

/**
 * 租户事务包装器 —— RLS 的**唯一正确用法**。
 *
 * 关键点（docs/14-traceability-closure.md §7 S-1）：
 *   Prisma 没有原生 RLS 支持，`SET LOCAL app.tenant_id` 必须与业务查询**同事务**执行；
 *   若放在事务外或走连接池 session 模式，RLS 会静默失效（返回空集或越权）。
 */
export async function withTenantTx<T>(
  prisma: TenantTxRunner,
  tenantId: string,
  fn: (tx: TenantTxClient) => Promise<T>
): Promise<T> {
  assertTenantId(tenantId);
  return prisma.$transaction(async (tx) => {
    const { sql, values } = buildSetLocalSql(tenantId);
    await tx.$executeRawUnsafe(sql, ...values);
    return fn(tx);
  });
}
