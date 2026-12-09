import { describe, expect, it } from "vitest";
import {
  QuotaRegistryMissingError,
  StaticQuotaRegistry,
  dailyPublishLimit,
  requireQuota,
  youtubeUploadsPerDay
} from "./quota";

describe("配额注册表（docs/09 §2–§3）", () => {
  const registry = new StaticQuotaRegistry();

  it("YouTube 每日上传次数按项目级单位换算，不按账号线性放大", () => {
    expect(youtubeUploadsPerDay(registry)).toBe(6);
  });

  it("TikTok 日上限与 init 分钟级限流同时存在", () => {
    expect(requireQuota(registry, "tiktok", "publish_per_day").limitValue).toBe(15);
    expect(requireQuota(registry, "tiktok", "publish_init_per_minute").limitValue).toBe(6);
  });

  it("每条配额都应带来源与核验时间（否则无法审计平台变更）", () => {
    for (const e of registry.list()) {
      expect(e.sourceUrl).toMatch(/^https:\/\//);
      expect(e.verifiedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it("日上限解析必须按平台语义分流（非对称性）", () => {
    expect(dailyPublishLimit(registry, "youtube").limit).toBe(6);
    expect(dailyPublishLimit(registry, "youtube").entry.quotaKey).toBe("quota_units_per_day");
    expect(dailyPublishLimit(registry, "tiktok").limit).toBe(15);
    expect(dailyPublishLimit(registry, "instagram").limit).toBe(100);
  });

  it("未登记的配额必须显式失败，不得默认放行", () => {
    expect(() => requireQuota(registry, "instagram", "publish_per_minute")).toThrow(QuotaRegistryMissingError);
  });
});
