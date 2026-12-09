import { METRIC_NAMES, type MetricsRegistry } from "@yyc3/observability";
import type { OutboxEvent } from "@yyc3/publish-core";

/**
 * 指标采集器：消费 outbox 的 `task.published` 事件，把作品指标写入分析存储。
 * 骨架期用内存 sink 模拟 ClickHouse `work_metrics_raw`；
 * 断言口径见 docs/04-测试/01-测试指南.md §4.2 第 5 条：published 后 3 分钟内出现 raw 行。
 */
export interface MetricRow {
  tenantId: string;
  workId: string;
  platform: string;
  statDate: string;
  publishedAt: number;
}

export interface MetricSink {
  insert(row: MetricRow): void;
  rows(): MetricRow[];
}

export class InMemoryMetricSink implements MetricSink {
  private readonly store: MetricRow[] = [];
  insert(row: MetricRow): void {
    this.store.push(row);
  }
  rows(): MetricRow[] {
    return [...this.store];
  }
}

export interface CollectorDeps {
  sink: MetricSink;
  metrics?: MetricsRegistry;
  /** 可注入时钟，便于断言"3 分钟内"而不真的等 */
  now?: () => number;
}

export interface CollectResult {
  consumed: number;
  rowsWritten: number;
  lagMs: number;
}

export function collectPublishedMetrics(events: OutboxEvent[], deps: CollectorDeps): CollectResult {
  const now = deps.now ?? (() => Date.now());
  let rowsWritten = 0;
  let consumed = 0;
  let oldestLag = 0;

  for (const ev of events) {
    if (ev.type !== "task.published") continue;
    consumed += 1;
    const publishedAt = typeof ev.payload["published_at_ms"] === "number" ? (ev.payload["published_at_ms"] as number) : now();
    const lagMs = Math.max(0, now() - publishedAt);
    oldestLag = Math.max(oldestLag, lagMs);

    deps.sink.insert({
      tenantId: ev.tenantId,
      workId: String(ev.payload["work_id"] ?? ev.aggregateId),
      platform: String(ev.payload["platform"] ?? "unknown"),
      statDate: new Date(publishedAt).toISOString().slice(0, 10),
      publishedAt
    });
    rowsWritten += 1;
  }

  deps.metrics?.set(METRIC_NAMES.outboxLagSeconds, Math.round(oldestLag / 1000));
  return { consumed, rowsWritten, lagMs: oldestLag };
}
