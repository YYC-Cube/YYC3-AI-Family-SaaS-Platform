/**
 * 决策轨迹记录器（docs/04-测试/01-测试指南.md §4.2 断言 6：每步都有 trace_id，可按任务号反查）。
 * 生产接入 OpenTelemetry 时替换实现，调用点不变。
 */
export interface SpanRecord {
  traceId: string;
  taskId: string;
  step: string;
  startedAt: number;
  durationMs: number;
  attrs: Record<string, unknown>;
}

export class TraceRecorder {
  private readonly spans: SpanRecord[] = [];

  start(traceId: string, taskId: string, step: string, attrs: Record<string, unknown> = {}) {
    const startedAt = Date.now();
    const self = this;
    return {
      end(extra: Record<string, unknown> = {}) {
        self.spans.push({
          traceId,
          taskId,
          step,
          startedAt,
          durationMs: Date.now() - startedAt,
          attrs: { ...attrs, ...extra }
        });
      }
    };
  }

  all(): SpanRecord[] {
    return [...this.spans];
  }

  byTaskId(taskId: string): SpanRecord[] {
    return this.spans.filter((s) => s.taskId === taskId);
  }

  byTraceId(traceId: string): SpanRecord[] {
    return this.spans.filter((s) => s.traceId === traceId);
  }

  clear(): void {
    this.spans.length = 0;
  }
}

export const traceRecorder = new TraceRecorder();

export function newTraceId(): string {
  return globalThis.crypto?.randomUUID?.() ?? String(Date.now()) + "-" + Math.random().toString(16).slice(2);
}
