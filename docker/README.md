# 容器化说明

| 文件 | 用途 |
| --- | --- |
| `docker/Dockerfile` | api / gateway / worker 共用镜像，通过 build-arg `APP_ENTRY` 切换入口 |
| `docker-compose.yml` | 完整运行栈：postgres + redis + migrate + api + gateway |
| `docker-compose.dev.yml` | 只起开发依赖（PG + Redis），供本机 `pnpm verify` / 集成测试使用 |

## 构建

```bash
# api
docker build -f docker/Dockerfile -t yyc3-platform-api:dev \
  --build-arg APP_ENTRY=apps/api/src/main.ts .

# gateway
docker build -f docker/Dockerfile -t yyc3-platform-gateway:dev \
  --build-arg APP_ENTRY=apps/gateway/src/main.ts .

# worker（一次性任务）
docker build -f docker/Dockerfile -t yyc3-platform-worker:dev \
  --build-arg APP_ENTRY=apps/workers/publish-worker/src/main.ts .
```

## 起全栈

```bash
docker compose up -d --build
curl http://127.0.0.1:8787/api/v1/healthz
curl http://127.0.0.1:8787/metrics
```

## 两个已踩过的坑

1. **容器内必须监听 `0.0.0.0`**：默认 `127.0.0.1` 只在容器 loopback 生效，宿主端口映射不可达 → 用 `API_HOST` / `GATEWAY_HOST` 环境变量切换。
2. **Prisma 客户端必须在镜像内生成**（`prisma generate`），否则宿主的二进制与容器平台不匹配。

> 骨架期镜像直接以 `tsx` 运行 TypeScript 源码；V1 上线前改为多阶段构建产出 `dist`，见 [部署指南](../docs/05-部署/01-部署指南.md)。
