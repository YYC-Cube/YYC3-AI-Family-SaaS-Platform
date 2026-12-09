import { describe, expect, it } from "vitest";
import { METRIC_NAMES, MetricsRegistry } from "./metrics";
import { TraceRecorder } from "./trace";

describe("指标注册表（docs/06-运维/11 §7）", () => {
  it("counter 按标签累积，sumOf 可聚合", () => {
    const reg = new MetricsRegistry();
    reg.inc(METRIC_NAMES.publishTaskTotal, { platform: "tiktok", status: "published" });
    reg.inc(METRIC_NAMES.publishTaskTotal, { platform: "tiktok", status: "published" });
    reg.inc(METRIC_NAMES.publishTaskTotal, { platform: "youtube", status: "failed" });

    expect(reg.get(METRIC_NAMES.publishTaskTotal, { platform: "tiktok", status: "published" })).toBe(2);
    expect(reg.sumOf(METRIC_NAMES.publishTaskTotal)).toBe(3);
    expect(reg.sumOf(METRIC_NAMES.publishTaskTotal, { status: "published" })).toBe(2);
  });

  it("导出 Prometheus 文本格式（含 HELP/TYPE 与标签）", () => {
    const reg = new MetricsRegistry();
    reg.inc(METRIC_NAMES.publishTaskTotal, { platform: "tiktok", status: "published" });
    reg.set(METRIC_NAMES.outboxLagSeconds, 3);
    const text = reg.render();
    expect(text).toContain("# TYPE " + METRIC_NAMES.publishTaskTotal + " counter");
    expect(text).toContain('publish_task_total{platform="tiktok",status="published"} 1');
    expect(text).toContain("# TYPE " + METRIC_NAMES.outboxLagSeconds + " gauge");
  });

  it("指标名集中定义，改名即在测试里暴露", () => {
    expect(METRIC_NAMES.publishSuccessRate).toBe("publish_success_rate");
    expect(METRIC_NAMES.rlsMissingContextTotal).toBe("rls_missing_context_total");
  });
});

describe("决策轨迹（docs/04-测试/01 §4.2 断言 6）", () => {
  it("可同时按 trace_id 与 task_id 反查", async () => {
    const rec = new TraceRecorder();
    const s1 = rec.start("tr-1", "task-1", "acquire_lock");
    await new Promise((r) => setTimeout(r, 2));
    s1.end({ ok: true });
    const s2 = rec.start("tr-1", "task-1", "init_publish");
    s2.end({ ok: true });

    expect(rec.byTraceId("tr-1")).toHaveLength(2);
    expect(rec.byTaskId("task-1").map((s) => s.step)).toEqual(["acquire_lock", "init_publish"]);
    expect(rec.byTaskId("task-1")[0]!.durationMs).toBeGreaterThanOrEqual(1);
  });
});
