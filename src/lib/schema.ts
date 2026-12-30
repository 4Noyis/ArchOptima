import { m } from "../i18n/core";
import { z } from "zod";

/* ------------------------------------------------------------------ */
/* Kaynaklar (resources/*.yaml)                                        */
/* ------------------------------------------------------------------ */

export const resourceTypes = [
  "book",
  "framework",
  "reference-architecture",
  "standard",
  "guide",
  "tool-doc",
  "article",
  "engineering-blog",
  "whitepaper",
  "ebook",
  "research",
  "methodology",
  "pattern",
] as const;

export const ResourceSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().min(1),
  type: z.enum(resourceTypes),
  authors: z.array(z.string()).optional(),
  publisher: z.string().optional(),
  year: z.number().int().optional(),
  url: z.string().url().startsWith("https://"),
  access: z.enum(["open", "free-online", "proprietary"]),
  license: z.string().optional(),
  topics: z.array(z.string()).min(1),
  summary: z.string().min(20),
  keyPoints: z
    .array(z.object({ section: z.string(), note: z.string() }))
    .optional(),
});
export type Resource = z.infer<typeof ResourceSchema>;

export const ResourceFileSchema = z.object({
  category: z.string(),
  items: z.array(ResourceSchema),
});

/**
 * İnceleme kaydı: bir tasarım şablonunun kimin sorumluluğunda olduğu,
 * en son ne zaman ve kim tarafından gözden geçirildiği.
 *   draft            → katkıcı yazdı, alan uzmanı incelemedi
 *   expert-reviewed  → alan uzmanı inceledi (reviewer ve date zorunlu)
 */
export const ReviewSchema = z
  .object({
    status: z.enum(["draft", "expert-reviewed"]).default("draft"),
    owner: z.string().default("archoptima-maintainers"),
    reviewer: z.string().optional(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  })
  .refine((r) => r.status === "draft" || (r.reviewer && r.date), {
    message: m("expert-reviewed için reviewer ve date gerekli"),
  })
  .default({ status: "draft", owner: "archoptima-maintainers" });

/** Bir tasarımın kaynağa bağlantısı. */
export const RefSchema = z.object({
  resource: z.string(),
  section: z.string().optional(),
  why: z.string().min(5),
});

/* ------------------------------------------------------------------ */
/* Sistem tasarımı (çalışma zamanı mimarisi) şablonları ve araçları    */
/* ------------------------------------------------------------------ */

/** Sistem tasarımı bileşen türleri (C4 "container" ve altyapı düğümleri). */
export const sdKinds = [
  "client",
  "dns",
  "cdn",
  "lb",
  "gateway",
  "web",
  "service",
  "worker",
  "cache",
  "sql",
  "nosql",
  "object",
  "queue",
  "stream",
  "search",
  "coord",
  "monitor",
  "ops",
  "external",
] as const;
export type SdKind = (typeof sdKinds)[number];

/** Bağlantı türü: istek/yanıt, asenkron mesaj, veri / toplu akış, replikasyon, yönetim (provisioning). */
export const sdEdgeKinds = ["sync", "async", "data", "replication", "manage"] as const;
export type SdEdgeKind = (typeof sdEdgeKinds)[number];

/** Tasarıma yerleştirilebilen gerçek araç (HAProxy, RabbitMQ, Kafka, Ansible …). */
export const SdToolSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string(),
  /** Hangi bileşen türlerinde kullanılabilir. */
  kinds: z.array(z.enum(sdKinds)).min(1),
  summary: z.string().min(10),
  benefits: z.array(z.string()).min(1),
  openSource: z.boolean().default(false),
  docs: z.array(z.string()).default([]),
});
export type SdTool = z.infer<typeof SdToolSchema>;

export const sdCategories = ["temel", "veri", "iletisim", "medya", "konum", "altyapi", "finans"] as const;

export const SdNodeSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  kind: z.enum(sdKinds),
  label: z.string(),
  /** Yaygın gerçekleştirmeler (sd-tools kimlikleri). */
  tools: z.array(z.string()).default([]),
  /** Izgara konumu [sütun, satır]; 2D ve 3D aynı yerleşimi kullanır. */
  at: z.tuple([z.number(), z.number()]),
  note: z.string().optional(),
  /** Aynı türden kaç örnek (ölçeklenen katman). */
  replicas: z.number().int().min(1).max(9).optional(),
});
export type SdNode = z.infer<typeof SdNodeSchema>;

export const SdEdgeSchema = z.object({
  from: z.string(),
  to: z.string(),
  kind: z.enum(sdEdgeKinds).default("sync"),
  label: z.string().optional(),
});
export type SdEdge = z.infer<typeof SdEdgeSchema>;

export const SdDesignSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string(),
  category: z.enum(sdCategories),
  summary: z.string().min(20),
  requirements: z.object({ functional: z.array(z.string()).min(1), nonFunctional: z.array(z.string()).min(1) }),
  nodes: z.array(SdNodeSchema).min(3),
  edges: z.array(SdEdgeSchema).min(2),
  /** Kilit tasarım kararları ve ödünleşimler (kendi cümlelerimizle). */
  decisions: z.array(z.object({ title: z.string(), why: z.string().min(10) })).min(1),
  refs: z.array(RefSchema).min(1),
  seenAt: z.array(z.object({ company: z.string(), year: z.number().int(), note: z.string(), resource: z.string() })).default([]),
  review: ReviewSchema,
});
export type SdDesign = z.infer<typeof SdDesignSchema>;

/* ------------------------------------------------------------------ */
/* Derlenmiş katalog                                                   */
/* ------------------------------------------------------------------ */

export type Catalog = {
  resources: Record<string, Resource & { category: string }>;
  sdTools: Record<string, SdTool>;
  sdDesigns: SdDesign[];
  /** Kataloğun içerik özeti: iki derlemenin aynı içerikten çıkıp çıkmadığını gösterir. */
  version?: string;
  /** Etkin dilin çevirisi (src/i18n/server.ts ekler). Üretilen JSON'da yoktur. */
  t?: import("../i18n/core").T;
};
