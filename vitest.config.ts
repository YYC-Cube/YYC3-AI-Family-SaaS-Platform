import path from "node:path";
import { defineConfig } from "vitest/config";

const aliases = {
      "@yyc3/contracts": path.resolve(__dirname, "packages/contracts/src/index.ts"),
      "@yyc3/tenant-context": path.resolve(__dirname, "packages/tenant-context/src/index.ts"),
      "@yyc3/publish-core": path.resolve(__dirname, "packages/publish-core/src/index.ts"),
      "@yyc3/platform-adapters": path.resolve(__dirname, "packages/platform-adapters/src/index.ts"),
      "@yyc3/signal-engine": path.resolve(__dirname, "packages/signal-engine/src/index.ts"),
      "@yyc3/observability": path.resolve(__dirname, "packages/observability/src/index.ts")
};

export default defineConfig({
  resolve: { alias: aliases },
  test: {
    projects: [
      {
        resolve: { alias: aliases },
        test: { name: "unit", include: ["packages/*/src/**/*.test.ts"], environment: "node" }
      },
      {
        resolve: { alias: aliases },
        test: { name: "contract", include: ["packages/contracts/test/**/*.test.ts", "test/contract/**/*.test.ts"], environment: "node" }
      },
      {
        resolve: { alias: aliases },
        test: {
          name: "integration",
          include: ["test/integration/**/*.test.ts"],
          environment: "node",
          testTimeout: 30_000
        }
      }
    ]
  }
});
