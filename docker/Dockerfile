# YYC³ AI Family Agent · 运行镜像（api / gateway / worker 共用）
# 骨架期直接以 tsx 运行 TypeScript 源码；V1 上线前改为多阶段构建产出 dist（见 docs/05-部署/01-部署指南.md）
FROM node:20-alpine AS deps
RUN corepack enable && corepack prepare pnpm@10 --activate
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/*/package.json ./packages/
COPY apps/*/package.json ./apps/
COPY apps/workers/*/package.json ./apps/workers/
RUN pnpm install --frozen-lockfile

FROM node:20-alpine AS runtime
RUN corepack enable && corepack prepare pnpm@10 --activate
WORKDIR /app
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json tsconfig.json vitest.config.ts ./
COPY packages ./packages
COPY apps ./apps
COPY prisma ./prisma
COPY db ./db
COPY scripts ./scripts
# Prisma 客户端在镜像内生成（避免与宿主平台二进制不匹配）
RUN pnpm exec prisma generate

ARG APP_ENTRY=apps/api/src/main.ts
ENV APP_ENTRY=${APP_ENTRY}
EXPOSE 8787
CMD ["sh", "-c", "pnpm exec tsx \"$APP_ENTRY\""]
