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
 * Kural yönetişimi: bir desenin / öneri kuralının kimin sorumluluğunda olduğu,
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
    /** Kuralın geçerli olduğu araç / platform sürümleri veya koşullar. */
    appliesTo: z.string().optional(),
  })
  .refine((r) => r.status === "draft" || (r.reviewer && r.date), {
    message: "expert-reviewed için reviewer ve date gerekli",
  })
  .default({ status: "draft", owner: "archoptima-maintainers" });
export type Review = z.infer<typeof ReviewSchema>;

/** Bir desenin / aşamanın / sinyalin kaynağa bağlantısı. */
export const RefSchema = z.object({
  resource: z.string(),
  section: z.string().optional(),
  why: z.string().min(5),
});
export type Ref = z.infer<typeof RefSchema>;

/** Etiket ifadesi: "etiket", "!etiket" ya da hepsi gereken liste. */
export const TagExprSchema = z.union([z.string(), z.array(z.string())]);

/**
 * Koşullu metin. Düz metin her zaman geçerlidir; `{ text, when }` yalnızca
 * profil/öneri bağlamı `when` ifadesini sağlarsa kullanılır.
 * Metinlerde {artifact}, {envs}, {env}, {runtime} yer tutucuları doldurulur.
 */
export const TextVariantSchema = z.union([z.string(), z.object({ text: z.string(), when: TagExprSchema })]);
export type TextVariant = z.infer<typeof TextVariantSchema>;
/** Tek metin: liste verilirse koşulu sağlayan ilk seçenek kullanılır. */
export const ConditionalTextSchema = z.union([z.string(), z.array(TextVariantSchema).min(1)]);
export type ConditionalText = z.infer<typeof ConditionalTextSchema>;

/* ------------------------------------------------------------------ */
/* Teknolojiler (catalog/technologies.yaml)                            */
/* ------------------------------------------------------------------ */

/** Bir aracın hatta doldurabileceği yuva. */
export const slots = [
  "scm",
  "ci",
  "build",
  "unit-test",
  "quality-gate",
  "secrets-scan",
  "sast",
  "sca",
  "container-build",
  "package",
  "image-scan",
  "sbom",
  "sign",
  "artifact-registry",
  "iac",
  "gitops-update",
  "gitops-sync",
  "deploy",
  "dast",
  "progressive-delivery",
  "runtime-security",
  "observability",
  "migration",
] as const;
export type Slot = (typeof slots)[number];

export const techCategories = [
  "language",
  "scm",
  "ci",
  "quality-security",
  "build-package",
  "registry",
  "cd",
  "iac",
  "observability",
  "migration",
] as const;
export type TechCategory = (typeof techCategories)[number];

export const TechnologySchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string(),
  category: z.enum(techCategories),
  /** Aracın asıl görevi; aynı yuvaya birden fazla araç adayken öncelik verir. */
  primary: z.enum(slots).optional(),
  slots: z.array(z.enum(slots)).default([]),
  tags: z.array(z.string()).default([]),
  description: z.string().optional(),
  /** İlgili kaynak id'leri. */
  docs: z.array(z.string()).default([]),
  openSource: z.boolean().optional(),
  /** Aracın faydaları (catalog/tech-guidance.yaml'dan birleştirilir). */
  benefits: z.array(z.string()).default([]),
});
export type Technology = z.infer<typeof TechnologySchema>;

/**
 * Teknoloji önerisi kuralı: profil etiketleri `when` koşulunu sağlarsa
 * `recommend` içindeki araçlar formda ★ ile önerilir.
 */
export const TechRuleSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  /** Hepsi gereken etiketler ("!etiket" olumsuzlar). */
  when: z.array(z.string()).min(1),
  /** Bu etiketlerden biri varsa kural çalışmaz (ör. kullanıcı yuvayı zaten doldurmuş). */
  unless: z.array(z.string()).default([]),
  recommend: z.array(z.string()).min(1),
  reason: z.string(),
  refs: z.array(RefSchema).default([]),
  review: ReviewSchema,
});
export type TechRule = z.infer<typeof TechRuleSchema>;

export const TechGuidanceSchema = z.object({
  benefits: z.record(z.string(), z.array(z.string()).min(1)),
  rules: z.array(TechRuleSchema),
});

/* ------------------------------------------------------------------ */
/* Ortam / barındırma seçenekleri                                      */
/* ------------------------------------------------------------------ */

export const hostingOptions = [
  "aws",
  "azure",
  "gcp",
  "onprem-linux",
  "onprem-rhel",
  "onprem-windows",
] as const;
export type Hosting = (typeof hostingOptions)[number];

export const runtimeOptions = [
  "kubernetes",
  "openshift",
  "managed-containers",
  "vm-linux",
  "windows-iis",
  "serverless",
  "undecided",
] as const;
export type Runtime = (typeof runtimeOptions)[number];

export const complianceOptions = [
  "pci-dss",
  "iso27001",
  "soc2",
  "kvkk",
  "gdpr",
  "bddk",
  "hipaa",
] as const;

/* ------------------------------------------------------------------ */
/* Aşamalar (catalog/stages.yaml)                                      */
/* ------------------------------------------------------------------ */

export const phases = [
  "source",
  "build",
  "verify",
  "secure",
  "package",
  "release",
  "deploy",
  "operate",
] as const;
export type Phase = (typeof phases)[number];

export const StageSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string(),
  phase: z.enum(phases),
  slot: z.enum(slots),
  description: ConditionalTextSchema,
  /** Aşamanın üzerinde çalıştığı girdi ve ürettiği çıktı ({artifact}, {env} yer tutucuları). */
  input: z.string().optional(),
  output: z.string().optional(),
  /** Başarısızsa hattı durduran kapı mı? */
  gate: z.boolean().default(false),
  /**
   * ci        → CI hattının içinde, sırayla
   * env-gate  → belirli bir ortamdan sonra, bir sonraki ortama geçmeden önce
   * pre-prod  → prod ortamına çıkışın hemen önünde (ör. canary analizi)
   * operate   → çalışma zamanında ortamları izler
   */
  placement: z.enum(["ci", "env-gate", "pre-prod", "operate"]).default("ci"),
  /** placement=env-gate için hangi ortam(lar)dan sonra çalışacağı. */
  afterEnv: z.array(z.string()).optional(),
  /** Kullanıcının bu yuvada aracı yoksa önerilecek araçlar (etikete göre). */
  defaults: z
    .array(z.object({ when: z.string().optional(), tools: z.array(z.string()) }))
    .default([]),
  references: z.array(RefSchema).default([]),
});
export type Stage = z.infer<typeof StageSchema>;

/* ------------------------------------------------------------------ */
/* Desenler (catalog/patterns/*.yaml)                                  */
/* ------------------------------------------------------------------ */

export const archetypes = [
  "minimal-change",
  "cloud-native",
  "security-compliance",
  "cost-optimized",
  "modernization",
  "enterprise-platform",
] as const;
export type Archetype = (typeof archetypes)[number];

export const SignalSchema = z.object({
  /** Etiket ifadesi: "cd:argocd", ya da hepsi gereken liste ["a","b"], ya da "!etiket". */
  when: z.union([z.string(), z.array(z.string())]),
  weight: z.number(),
  reason: z.string(),
  refs: z.array(z.string()).default([]),
});
export type Signal = z.infer<typeof SignalSchema>;

export const PatternSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string(),
  archetype: z.enum(archetypes),
  tagline: ConditionalTextSchema,
  summary: ConditionalTextSchema,
  fit: z.object({
    /** Her grup için en az bir etiket eşleşmeli. */
    requires: z.array(z.array(z.string())).default([]),
    /** Herhangi biri eşleşirse desen elenir. */
    excludes: z
      .array(z.object({ when: z.string(), reason: z.string() }))
      .default([]),
    signals: z.array(SignalSchema).default([]),
  }),
  delivery: z.object({
    /** auto: kullanıcıda GitOps aracı varsa pull, yoksa push. */
    model: z.enum(["push", "pull-gitops", "auto"]),
    /** auto: profildeki hedef çalışma ortamı; current: mevcut ortamdaki sunucu tipi (rehost). */
    runtime: z.enum([...runtimeOptions, "auto", "current"]),
    /** Profilde çalışma ortamı "undecided" ise (veya containerOnly ve profil konteyner değilse) kullanılacak ortam. */
    defaultRuntime: z.enum(["kubernetes", "openshift", "managed-containers"]).optional(),
    /** Desen yalnızca konteyner platformlarında anlamlı. */
    containerOnly: z.boolean().default(false),
    strategy: z.enum(["rolling", "blue-green", "canary", "recreate"]),
    stages: z.array(z.string()).min(1),
    /** Ortam adı → bu ortama geçişte onay gerekir. Varsayılan: uat, preprod, prod. */
    approvalEnvs: z.array(z.string()).optional(),
  }),
  migration: z
    .object({
      strategy: z.enum(["rehost", "replatform", "refactor", "relocate", "repurchase"]),
      steps: z.array(TextVariantSchema).min(1),
    })
    .optional(),
  pros: z.array(TextVariantSchema).min(1),
  cons: z.array(TextVariantSchema).min(1),
  references: z.array(RefSchema).min(1),
  review: ReviewSchema,
});
export type Pattern = z.infer<typeof PatternSchema>;

/* ------------------------------------------------------------------ */
/* Kullanıcı profili (sihirbaz girdisi)                                */
/* ------------------------------------------------------------------ */

export const ProfileSchema = z.object({
  name: z.string().default(""),
  /** Teknoloji id'leri (dil, CI, güvenlik, registry, CD ...). */
  technologies: z.array(z.string()).default([]),
  current: z.object({ hosting: z.array(z.enum(hostingOptions)).default([]) }),
  target: z.object({
    hosting: z.array(z.enum(hostingOptions)).min(1),
    runtime: z.enum(runtimeOptions).default("undecided"),
    /**
     * Birden fazla hedef seçildiğinde anlamı: alternatifler (birini seç)
     * ya da birlikte (hibrit). Bilinmiyorsa öneride doğrulama sorusu çıkar.
     */
    mode: z.enum(["alternatives", "hybrid", "unknown"]).default("unknown"),
  }),
  /** Mevcut altyapı hakkında bilinenler. "unknown" hiçbir zaman "yok" sayılmaz. */
  existing: z
    .object({
      cluster: z.enum(["yes", "no", "unknown"]).default("unknown"),
    })
    .default({ cluster: "unknown" }),
  environments: z.array(z.string().min(1)).min(1),
  constraints: z.object({
    compliance: z.array(z.enum(complianceOptions)).default([]),
    teamSize: z.enum(["small", "medium", "large"]).default("medium"),
    availability: z.enum(["standard", "high", "mission-critical"]).default("standard"),
    budget: z.enum(["low", "medium", "high"]).default("medium"),
    releaseFrequency: z.enum(["monthly", "weekly", "daily", "on-demand"]).default("weekly"),
  }),
});
export type Profile = z.infer<typeof ProfileSchema>;
export type ProfileInput = z.input<typeof ProfileSchema>;

/* ------------------------------------------------------------------ */
/* Derlenmiş katalog                                                   */
/* ------------------------------------------------------------------ */

export type Catalog = {
  resources: Record<string, Resource & { category: string }>;
  technologies: Record<string, Technology>;
  stages: Record<string, Stage>;
  patterns: Pattern[];
  techRules: TechRule[];
  /** Kural ve kaynakların içerik özeti; sonuçla birlikte kaydedilir (karar neden değişti?). */
  version?: string;
};
