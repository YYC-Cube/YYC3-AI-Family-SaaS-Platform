/**
 * 极简指标注册表（无外部依赖），按 Prometheus 文本格式导出。
 * 指标名与 docs/06-运维/11-devops-observability.md §7 对齐，改名等于告警失效。
 */
export const METRIC_NAMES = {
  publishTaskTotal: "publish_task_total",
  publishSuccessRate: "publish_success_rate",
  queueDepth: "queue_depth",
  taskStuckSeconds: "task_stuck_seconds",
  tokenRefreshTotal: "token_refresh_total",
  outboxLagSeconds: "outbox_lag_seconds",
  rlsMissingContextTotal: "rls_missing_context_total",
  kafkaConsumerLag: "kafka_consumer_lag",
  gpuOomTotal: "gpu_oom_total",
  httpRequestDurationSeconds: "http_request_duration_seconds",
  cacheHitRatio: "cache_hit_ratio"
} as const;

type Labels = Record<string, string>;
type MetricType = "counter" | "gauge";

interface Series {
  type: MetricType;
  help: string;
  values: Map<string, number>;
}

function seriesKey(labels: Labels): string {
  const entries = Object.entries(labels).sort(([a], [b]) => a.localeCompare(b));
  if (entries.length === 0) return "";
  return entries.map(([k, v]) => k + '="' + v + '"').join(",");
}

export class MetricsRegistry {
  private readonly series = new Map<string, Series>();

  private ensure(name: string, type: MetricType, help: string): Series {
    let s = this.series.get(name);
    if (!s) {
      s = { type, help, values: new Map() };
      this.series.set(name, s);
    }
    return s;
  }

  inc(name: string, labels: Labels = {}, value = 1): void {
    const s = this.ensure(name, "counter", name + " (counter)");
    const k = seriesKey(labels);
    s.values.set(k, (s.values.get(k) ?? 0) + value);
  }

  set(name: string, value: number, labels: Labels = {}): void {
    const s = this.ensure(name, "gauge", name + " (gauge)");
    s.values.set(seriesKey(labels), value);
  }

  get(name: string, labels: Labels = {}): number | undefined {
    return this.series.get(name)?.values.get(seriesKey(labels));
  }

  /** 某指标所有标签序列之和（用于派生成功率等比率） */
  sumOf(name: string, labelFilter: Labels = {}): number {
    const s = this.series.get(name);
    if (!s) return 0;
    let total = 0;
    for (const [labels, value] of s.values) {
      let match = true;
      for (const [k, v] of Object.entries(labelFilter)) {
        if (!labels.includes(k + '="' + v + '"')) {
          match = false;
          break;
        }
      }
      if (match) total += value;
    }
    return total;
  }

  reset(): void {
    this.series.clear();
  }

  /** Prometheus 文本格式（# HELP / # TYPE / series） */
  render(): string {
    const out: string[] = [];
    for (const [name, s] of [...this.series.entries()].sort(([a], [b]) => a.localeCompare(b))) {
      out.push("# HELP " + name + " " + s.help);
      out.push("# TYPE " + name + " " + s.type);
      if (s.values.size === 0) out.push(name + " 0");
      for (const [labels, value] of s.values) {
        out.push(labels ? name + "{" + labels + "} " + value : name + " " + value);
      }
    }
    return out.join("\n") + "\n";
  }
}

/** 全局注册表（进程内单例；测试可自行 new 隔离） */
export const metrics = new MetricsRegistry();
