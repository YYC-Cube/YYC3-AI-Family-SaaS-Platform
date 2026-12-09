/**
 * 发布任务队列抽象（docs/14 §4.2 断言 C · 冻结移交项 H-7 队列落地）。
 *
 *   - BullMQ 实现：按平台拆分队列 publish-{platform}（H-7 验收信号：按平台可观测积压），
 *     jobId = taskId（attempt>0 的重排 job 追加 :r{n} 后缀）利用 BullMQ 同 jobId 去重，
 *     抵御 api 重试造成的重复入队。
 *   - 内存实现：无 Redis 时骨架期降级（enqueue 即丢、仅保持接口面），与 repo/lock 的
 *     双实现降级链一致（factory.backendOf）。
 *
 * 分层纪律（R2）：本模块位于 publish-core，不感知环境变量与具体 app；
 * 连接由调用方（api/worker main）注入。
 */
import { Queue } from "bullmq";
import type { Platform } from "@yyc3/contracts";

/** api 事务提交后投递、worker 消费的 job 载荷。attempt 从 0 起，重排递增。 */
export interface PublishJobData {
  taskId: string;
  tenantId: string;
  platform: Platform;
  attempt: number;
}

export interface PublishQueueDepth {
  platform: Platform;
  depth: number;
}

export interface PublishQueue {
  /** 入队一个发布 job。delayMs 仅 BullMQ 实现生效（重排退避）；内存实现立即投递。 */
  enqueue(job: PublishJobData, delayMs?: number): Promise<void>;
  /** 按平台返回待处理积压（waiting + delayed）。 */
  depths(): Promise<PublishQueueDepth[]>;
  close(): Promise<void>;
}

export const PLATFORMS: Platform[] = ["tiktok", "youtube", "instagram"];

export const publishQueueName = (platform: Platform): string => "publish-" + platform;

/**
 * 内存实现：骨架期/单测降级。sinker 可注入以直连消费者（集成测试用），
 * 失败不抛 —— 与 api 侧 fire-and-forget 语义一致。
 */
export class InMemoryPublishQueue implements PublishQueue {
  readonly jobs: PublishJobData[] = [];

  constructor(private readonly sinker?: (job: PublishJobData) => Promise<void>) {}

  async enqueue(job: PublishJobData): Promise<void> {
    this.jobs.push(job);
    await this.sinker?.(job);
  }

  async depths(): Promise<PublishQueueDepth[]> {
    return PLATFORMS.map((platform) => ({
      platform,
      depth: this.jobs.filter((j) => j.platform === platform).length
    }));
  }

  async close(): Promise<void> {}
}

type BullConnection = ConstructorParameters<typeof Queue>[1] extends infer O
  ? O extends { connection?: infer C } ? C : never
  : never;

/** BullMQ 实现：连接由调用方注入（ioredis 实例或连接配置）。 */
export class BullMQPublishQueue implements PublishQueue {
  private readonly queues = new Map<Platform, Queue<PublishJobData>>();

  constructor(
    private readonly connection: BullConnection,
    private readonly defaultJobOptions = { removeOnComplete: { age: 3_600_000, count: 1000 }, removeOnFail: { age: 3_600_000 } }
  ) {}

  private queueFor(platform: Platform): Queue<PublishJobData> {
    let q = this.queues.get(platform);
    if (!q) {
      q = new Queue<PublishJobData>(publishQueueName(platform), { connection: this.connection });
      this.queues.set(platform, q);
    }
    return q;
  }

  async enqueue(job: PublishJobData, delayMs?: number): Promise<void> {
    // jobId 去重：初次 jobId = taskId；重排 job 携带 attempt 后缀
    //（bullmq 6 自定义 jobId 禁止含冒号，后缀用连字符）。
    const jobId = job.attempt > 0 ? job.taskId + "-r" + job.attempt : job.taskId;
    await this.queueFor(job.platform).add("publish", job, {
      jobId,
      ...(delayMs && delayMs > 0 ? { delay: delayMs } : {})
    });
  }

  async depths(): Promise<PublishQueueDepth[]> {
    return Promise.all(
      PLATFORMS.map(async (platform) => {
        const counts = await this.queueFor(platform).getJobCounts("waiting", "delayed");
        return { platform, depth: (counts.waiting ?? 0) + (counts.delayed ?? 0) };
      })
    );
  }

  async close(): Promise<void> {
    await Promise.all([...this.queues.values()].map((q) => q.close()));
  }
}
