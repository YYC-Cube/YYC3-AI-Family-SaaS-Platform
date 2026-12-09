import { z } from "zod";

export const UuidSchema = z.string().uuid();
export const Rfc3339Schema = z.string().datetime({ offset: false });

export const MetaSchema = z.object({
  page: z.number().int().positive().optional(),
  page_size: z.number().int().min(1).max(100).optional(),
  total: z.number().int().nonnegative().optional(),
  next_cursor: z.string().nullable().optional()
});
export type Meta = z.infer<typeof MetaSchema>;

export const PageQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  page_size: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.string().regex(/^[a-z_]+:(asc|desc)$/).optional(),
  fields: z.string().optional()
});
export type PageQuery = z.infer<typeof PageQuerySchema>;

export const CursorQuerySchema = z.object({
  cursor: z.string().optional(),
  page_size: z.coerce.number().int().min(1).max(100).default(50)
});
