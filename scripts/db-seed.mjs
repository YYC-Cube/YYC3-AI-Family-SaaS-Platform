#!/usr/bin/env node
/**
 * 种子数据（docs/01-架构/08-data-architecture.md §9.3）。
 * 只播种演示租户、演示成员与一个演示账号；
 * **绝不播种任何社媒令牌** —— 真实令牌只能通过 OAuth 流程生成。
 */
import { PrismaClient } from "@prisma/client";

const url = process.env.MIGRATE_DATABASE_URL ?? process.env.DATABASE_URL;
if (!url) {
  console.error("缺少 DATABASE_URL（种子数据用超级用户连接）");
  process.exit(1);
}

const DEMO_TENANT = "11111111-1111-4111-8111-111111111111";
const DEMO_USER = "22222222-2222-4222-8222-222222222222";
const DEMO_ACCOUNT_TIKTOK = "33333333-3333-4333-8333-333333333333";
const DEMO_ACCOUNT_YOUTUBE = "44444444-4444-4444-8444-444444444444";

const prisma = new PrismaClient({ datasources: { db: { url } } });

await prisma.tenant.upsert({
  where: { id: DEMO_TENANT },
  update: {},
  create: { id: DEMO_TENANT, slug: "demo", plan: "free" }
});

await prisma.tenantMember.upsert({
  where: { tenantId_userId: { tenantId: DEMO_TENANT, userId: DEMO_USER } },
  update: {},
  create: { tenantId: DEMO_TENANT, userId: DEMO_USER, role: "owner" }
});

for (const [id, platform] of [
  [DEMO_ACCOUNT_TIKTOK, "tiktok"],
  [DEMO_ACCOUNT_YOUTUBE, "youtube"]
]) {
  await prisma.socialAccount.upsert({
    where: { id },
    update: {},
    create: {
      id,
      tenantId: DEMO_TENANT,
      platform,
      displayName: "demo-" + platform,
      groupName: "core",
      status: "active",
      appReviewPassed: true,
      scopeSnapshot: ["publish"],
      proxyRegion: "us-west",
      timezone: "UTC"
    }
  });
}

const counts = {
  tenants: await prisma.tenant.count(),
  members: await prisma.tenantMember.count(),
  accounts: await prisma.socialAccount.count()
};
console.log("seed done:", JSON.stringify(counts));
await prisma.$disconnect();
