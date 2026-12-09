import type { Platform } from "@yyc3/contracts";

/**
 * 平台配额注册表。**禁止在代码里硬编码配额**（docs/09-platform-adapter.md §3、OQ-03）。
 * 这里的数值仅作为"带来源与核验时间"的默认值，运行期必须可由配置中心覆盖。
 */
export interface QuotaEntry {
  platform: Platform;
  quotaKey: string;
  limitValue: number;
  unit: "per_day" | "per_hour" | "per_minute" | "per_upload_unit";
  sourceUrl: string;
  verifiedAt: string;
}

export interface QuotaRegistry {
  get(platform: Platform, quotaKey: string): QuotaEntry | undefined;
  list(platform?: Platform): QuotaEntry[];
}

const V = "2026-11-30";

/** 来源：docs/09-platform-adapter.md §2 表格（数值以平台官方文档为准，须定期复核）。 */
export const DEFAULT_QUOTA_ENTRIES: readonly QuotaEntry[] = [
  { platform: "tiktok", quotaKey: "publish_per_day", limitValue: 15, unit: "per_day", sourceUrl: "https://developers.tiktok.com/doc/content-posting-api-reference-get-creator-info/", verifiedAt: V },
  { platform: "tiktok", quotaKey: "publish_init_per_minute", limitValue: 6, unit: "per_minute", sourceUrl: "https://developers.tiktok.com/doc/content-posting-api-get-started/", verifiedAt: V },
  { platform: "tiktok", quotaKey: "publish_status_per_minute", limitValue: 30, unit: "per_minute", sourceUrl: "https://developers.tiktok.com/doc/content-posting-api-get-started/", verifiedAt: V },
  { platform: "tiktok", quotaKey: "creator_info_per_minute", limitValue: 20, unit: "per_minute", sourceUrl: "https://developers.tiktok.com/doc/content-posting-api-get-started/", verifiedAt: V },
  { platform: "tiktok", quotaKey: "draft_inbox_max", limitValue: 5, unit: "per_day", sourceUrl: "https://developers.tiktok.com/doc/content-posting-api-get-started/", verifiedAt: V },
  { platform: "youtube", quotaKey: "quota_units_per_day", limitValue: 10000, unit: "per_day", sourceUrl: "https://developers.google.com/youtube/v3/determine_quota_cost", verifiedAt: V },
  { platform: "youtube", quotaKey: "quota_per_upload", limitValue: 1600, unit: "per_upload_unit", sourceUrl: "https://developers.google.com/youtube/v3/determine_quota_cost", verifiedAt: V },
  { platform: "instagram", quotaKey: "publish_per_day", limitValue: 100, unit: "per_day", sourceUrl: "https://developers.facebook.com/docs/instagram-platform/content-publishing", verifiedAt: V },
  { platform: "instagram", quotaKey: "api_per_hour", limitValue: 200, unit: "per_hour", sourceUrl: "https://developers.facebook.com/docs/instagram-platform/content-publishing", verifiedAt: V }
];

export class StaticQuotaRegistry implements QuotaRegistry {
  private readonly index = new Map<string, QuotaEntry>();

  constructor(entries: readonly QuotaEntry[] = DEFAULT_QUOTA_ENTRIES) {
    for (const e of entries) this.index.set(`${e.platform}::${e.quotaKey}`, e);
  }

  get(platform: Platform, quotaKey: string): QuotaEntry | undefined {
    return this.index.get(`${platform}::${quotaKey}`);
  }

  list(platform?: Platform): QuotaEntry[] {
    const all = [...this.index.values()];
    return platform ? all.filter((e) => e.platform === platform) : all;
  }
}

export class QuotaRegistryMissingError extends Error {
  constructor(platform: Platform, quotaKey: string) {
    super(`配额缺失：${platform}/${quotaKey} 未在注册表登记（fail_code=quota_registry_missing）`);
    this.name = "QuotaRegistryMissingError";
  }
}

export function requireQuota(registry: QuotaRegistry, platform: Platform, quotaKey: string): QuotaEntry {
  const entry = registry.get(platform, quotaKey);
  if (!entry) throw new QuotaRegistryMissingError(platform, quotaKey);
  return entry;
}

/**
 * 按平台解析"日发布上限"。三平台配额语义不同，**不得用同一个键去查**：
 *   - YouTube：单位制，日上限 = 每日单位 / 每次上传单位（项目级共享）
 *   - TikTok / Instagram：直接是条/24h（账号级或账号小时级另有约束）
 * 这正是 docs/09-platform-adapter.md §2 所说的"非对称性"。
 */
export function dailyPublishLimit(
  registry: QuotaRegistry,
  platform: Platform
): { limit: number; entry: QuotaEntry } {
  if (platform === "youtube") {
    const entry = requireQuota(registry, "youtube", "quota_units_per_day");
    return { limit: youtubeUploadsPerDay(registry), entry };
  }
  const entry = requireQuota(registry, platform, "publish_per_day");
  return { limit: entry.limitValue, entry };
}

/** YouTube 是项目级配额：多个账号共享同一 API key 时，日上限按项目计，不按账号线性放大。 */
export function youtubeUploadsPerDay(registry: QuotaRegistry): number {
  const units = requireQuota(registry, "youtube", "quota_units_per_day").limitValue;
  const perUpload = requireQuota(registry, "youtube", "quota_per_upload").limitValue;
  return Math.floor(units / perUpload);
}
