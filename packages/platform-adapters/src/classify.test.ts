import { describe, expect, it } from "vitest";
import { classifyError } from "./classify";

describe("错误分类契约（docs/09 §6）", () => {
  it("TikTok init 429 → 限流且不可自动重试", () => {
    const r = classifyError("tiktok", { httpStatus: 429, code: "rate_limited", retryAfterSeconds: 600 });
    expect(r.errorClass).toBe("RATE_LIMITED");
    expect(r.failCode).toBe("PUBLISH_RATE_LIMITED_NO_RETRY");
    expect(r.retryable).toBe(false);
  });

  it("YouTube 配额耗尽可等次日，但错误类为 QUOTA_EXHAUSTED", () => {
    const r = classifyError("youtube", { code: "quotaExceeded" });
    expect(r.errorClass).toBe("QUOTA_EXHAUSTED");
    expect(r.failCode).toBe("PUBLISH_QUOTA_EXHAUSTED");
  });

  it("Instagram 容器超时走非重试的恢复路径", () => {
    const r = classifyError("instagram", { message: "container processing timeout" });
    expect(r.errorClass).toBe("NON_RETRIABLE");
    expect(r.failCode).toBe("PUBLISH_CONTAINER_TIMEOUT");
  });

  it("隐私级别失效必须中止而不是降级", () => {
    const r = classifyError("tiktok", { code: "invalid_privacy_level" });
    expect(r.failCode).toBe("PUBLISH_PRIVACY_OPTION_UNAVAILABLE");
    expect(r.retryable).toBe(false);
  });

  it("401 / invalid_grant → 令牌失效", () => {
    const r = classifyError("tiktok", { httpStatus: 401, code: "invalid_grant" });
    expect(r.errorClass).toBe("INVALID_GRANT");
    expect(r.failCode).toBe("ACCOUNT_TOKEN_INVALID");
  });

  it("5xx 与网络错误可重试，但结果未知的错误不可重试", () => {
    expect(classifyError("youtube", { httpStatus: 503 }).errorClass).toBe("RETRIABLE");
    expect(classifyError("youtube", { httpStatus: 400, code: "weird" }).errorClass).toBe("RESULT_UNKNOWN");
  });
});
