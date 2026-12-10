import { z } from "zod";
import type { ApiErrorCode } from "./errors";
import { MetaSchema } from "./common";

export const okEnvelope = <T extends z.ZodTypeAny>(data: T) =>
  z.object({
    code: z.literal("OK"),
    data,
    meta: MetaSchema.optional(),
    request_id: z.string().optional(),
    server_time: z.string().optional()
  });

export const errorEnvelope = z.object({
  code: z.string(),
  message: z.string(),
  retryable: z.boolean(),
  details: z.record(z.string(), z.unknown()).optional(),
  request_id: z.string().optional(),
  server_time: z.string().optional()
});
export type ErrorEnvelope = z.infer<typeof errorEnvelope>;

export function ok<T>(data: T, extra?: { request_id?: string; meta?: unknown }) {
  return {
    code: "OK" as const,
    data,
    ...(extra?.meta ? { meta: extra.meta } : {}),
    ...(extra?.request_id ? { request_id: extra.request_id } : {})
  };
}

export function fail(code: ApiErrorCode, message: string, retryable: boolean, details?: Record<string, unknown>) {
  return { code, message, retryable, ...(details ? { details } : {}) };
}
