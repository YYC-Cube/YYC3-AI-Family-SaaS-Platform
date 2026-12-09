import { z } from "zod";

export const KnowledgeBaseSchema = z.object({
  kb_id: z.string(),
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
  chunk_strategy: z.enum(["fixed", "recursive", "semantic"]).default("recursive"),
  top_k: z.number().int().min(1).max(50).default(5),
  doc_count: z.number().int().min(0).default(0),
  created_at: z.string().datetime()
});

export const CreateKnowledgeBaseRequestSchema = KnowledgeBaseSchema.pick({
  name: true,
  description: true,
  chunk_strategy: true,
  top_k: true
}).partial({ description: true, chunk_strategy: true, top_k: true });

export const KnowledgeDocumentSchema = z.object({
  doc_id: z.string(),
  kb_id: z.string(),
  filename: z.string(),
  status: z.enum(["pending", "indexing", "indexed", "failed"]),
  chunk_count: z.number().int().min(0),
  indexed_at: z.string().datetime().nullable()
});

export const KnowledgeSearchRequestSchema = z.object({
  kb_id: z.string(),
  query: z.string().min(1).max(1000),
  top_k: z.number().int().min(1).max(50).default(5)
});

export const KnowledgeSearchHitSchema = z.object({
  chunk_id: z.string(),
  doc_id: z.string(),
  text: z.string(),
  score: z.number().min(0).max(1),
  tenant_id: z.string()
});

export const KnowledgeSearchResponseSchema = z.object({
  hits: z.array(KnowledgeSearchHitSchema),
  tenant_scoped: z.literal(true)
});
