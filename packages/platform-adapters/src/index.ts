import type { Platform } from "@yyc3/contracts";
import { classifyError, type ClassifiedError, type PlatformErrorInput } from "./classify";

export * from "./classify";
export * from "./webhook-signature";

export interface CreatorInfo {
  creatorId: string;
  nickname: string;
  privacyLevelOptions: string[];
  maxVideoDurationSec: number;
  appReviewPassed: boolean;
}

export interface InitPublishInput {
  mediaUrl: string;
  caption: string;
  privacyLevel: string;
}

export interface PollResult {
  state: "processing" | "published" | "failed" | "inbox_draft";
  postId?: string;
  raw?: Record<string, unknown>;
}

/**
 * 平台适配器统一接口（docs/09-platform-adapter.md §1）。
 * 适配器**不得**处理租户授权、配额统计与调度，只处理平台差异。
 */
export interface PlatformAdapter {
  readonly platform: Platform;
  readonly adapterVersion: string;
  authorize(input: { redirectUri: string; state: string }): Promise<{ authorizeUrl: string }>;
  refreshToken(input: { refreshToken: string }): Promise<{ accessToken: string; refreshToken: string; expiresAt: string }>;
  validateCreator(input: { accessToken: string }): Promise<CreatorInfo>;
  initPublish(input: InitPublishInput & { accessToken: string }): Promise<{ publishId: string }>;
  pollStatus(input: { accessToken: string; publishId: string }): Promise<PollResult>;
  classifyError(error: PlatformErrorInput): ClassifiedError;
  fetchMetrics(input: { accessToken: string; workId: string; statDate: string }): Promise<Record<string, number>>;
  fetchComments(input: { accessToken: string; cursor?: string }): Promise<{ comments: unknown[]; nextCursor?: string }>;
}

/**
 * 隐私级别必须来自 creator_info 返回项，禁止硬编码（docs/09-platform-adapter.md §5.1）。
 * 缺失即 PUBLISH_PRIVACY_OPTION_UNAVAILABLE，不得降级猜测。
 */
export function assertPrivacyLevel(info: CreatorInfo, requested: string): void {
  if (!info.privacyLevelOptions.includes(requested)) {
    throw new Error(`privacy_level 不可用: ${requested}（可选: ${info.privacyLevelOptions.join(", ")}）`);
  }
}

export interface MockAdapterOptions {
  /** 依次返回的轮询结果；默认 processing → published */
  pollScript?: PollResult[];
  creatorInfo?: Partial<CreatorInfo>;
  initError?: PlatformErrorInput;
}

export function createMockAdapter(platform: Platform, options: MockAdapterOptions = {}): PlatformAdapter {
  const script: PollResult[] = options.pollScript ?? [{ state: "processing" }, { state: "published", postId: `${platform}_post_1` }];
  let pollIndex = 0;
  const creatorInfo: CreatorInfo = {
    creatorId: `${platform}_creator`,
    nickname: "demo creator",
    privacyLevelOptions: ["PUBLIC_TO_EVERYONE", "FOLLOWER_OF_CREATOR"],
    maxVideoDurationSec: 600,
    appReviewPassed: true,
    ...options.creatorInfo
  };

  return {
    platform,
    adapterVersion: "0.1.0-mock",
    async authorize({ redirectUri, state }) {
      return { authorizeUrl: `https://auth.example/${platform}?redirect_uri=${encodeURIComponent(redirectUri)}&state=${state}` };
    },
    async refreshToken() {
      return {
        accessToken: `${platform}_access_new`,
        refreshToken: `${platform}_refresh_new`,
        expiresAt: new Date(Date.now() + 3600_000).toISOString()
      };
    },
    async validateCreator() {
      return creatorInfo;
    },
    async initPublish({ privacyLevel }) {
      if (options.initError) {
        const classified = classifyError(platform, options.initError);
        throw Object.assign(new Error(classified.errorClass), { classified });
      }
      assertPrivacyLevel(creatorInfo, privacyLevel);
      return { publishId: `${platform}_publish_${Date.now()}` };
    },
    async pollStatus() {
      const next = script[Math.min(pollIndex, script.length - 1)] ?? { state: "processing" as const };
      pollIndex += 1;
      return next;
    },
    classifyError(error) {
      return classifyError(platform, error);
    },
    async fetchMetrics() {
      return { plays: 1200, impressions: 3400, likes: 88, comments: 12, shares: 5 };
    },
    async fetchComments() {
      return { comments: [] };
    }
  };
}
