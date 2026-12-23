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
    message: m("expert-reviewed için reviewer ve date gerekli"),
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
  /**
   * Aracın çalışabildiği somut çalışma ortamları. Boşsa kısıt yok. Örn. Helm yalnızca
   * Kubernetes/OpenShift kümesine kurar; ECS hedefinde beyan edilse bile dağıtıma konmaz.
   */
  runtimes: z.array(z.string()).default([]),
  /** Sağlayıcıya özgü araç (ör. ECS servis güncellemesi yalnız AWS). Boşsa kısıt yok. */
  hosting: z.array(z.string()).default([]),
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

/**
 * Uyumluluk kuralı: `when` etiketlerinin hepsi profilde varsa seçimler birlikte çalışmaz (error)
 * ya da doğrulama gerektirir (warning). Formda bir seçeneği işaretlemek yeni bir "error"
 * doğuracaksa o seçenek kapatılır ve nedeni gösterilir.
 * Araçların `runtimes` / `hosting` kısıtlarından türeyen kurallar ayrıca otomatik üretilir.
 */
export const CompatRuleSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  severity: z.enum(["error", "warning"]),
  when: z.array(z.string()).min(2),
  title: z.string(),
  why: z.string().min(10),
  fix: z.string().optional(),
  refs: z.array(RefSchema).min(1),
  review: ReviewSchema,
});
export type CompatRule = z.infer<typeof CompatRuleSchema>;

/** Sistem tasarımı yapı taşı (catalog/system-design.yaml). */
export const DesignBlockSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string(),
  /** Şemadaki yeri: istemci kenarı, giriş, uygulama, veri, asenkron. */
  tier: z.enum(["edge", "entry", "app", "data", "async"]),
  summary: z.string().min(20),
  /** Bir kural eşleşirse önerilir; neden metni o kuraldan gelir. */
  rules: z.array(z.object({ when: TagExprSchema, why: z.string().min(10) })).min(1),
  benefits: z.array(z.string()).min(1),
  tradeoffs: z.array(z.string()).min(1),
  /** Yaygın gerçekleştirmeler (yalnız ad; katalog aracı değildir). */
  options: z.array(z.string()).default([]),
  refs: z.array(RefSchema).min(1),
  /** Kamuya açık yazılarda bu yapı taşını kullandığı belirtilen şirketler. */
  seenAt: z.array(z.object({ company: z.string(), year: z.number().int(), note: z.string(), resource: z.string() })).default([]),
  review: ReviewSchema,
});
export type DesignBlock = z.infer<typeof DesignBlockSchema>;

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
    .array(z.object({ when: TagExprSchema.optional(), tools: z.array(z.string()) }))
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

/**
 * Uygulamanın (backend) iş yükü özellikleri: sistem tasarımı yapı taşlarını
 * (kuyruk, önbellek, CDN, bölümleme …) önermek için. Seçilmeyen özellik "yok" demek değildir.
 */
export const designTraits = [
  "async-jobs",
  "read-heavy",
  "high-write",
  "realtime",
  "spiky",
  "global",
  "large-files",
  "search",
  "event-stream",
  "public-api",
] as const;
export type DesignTrait = (typeof designTraits)[number];
export const designScales = ["small", "medium", "large", "unknown"] as const;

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
  design: z
    .object({
      traits: z.array(z.enum(designTraits)).default([]),
      scale: z.enum(designScales).default("unknown"),
    })
    .default({ traits: [], scale: "unknown" }),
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
  compat: CompatRule[];
  design: DesignBlock[];
  sdTools: Record<string, SdTool>;
  sdDesigns: SdDesign[];
  /** Kural ve kaynakların içerik özeti; sonuçla birlikte kaydedilir (karar neden değişti?). */
  version?: string;
  /** Motorun ürettiği metinlerin çevirisi; verilmezse Türkçe. Üretilen JSON'da yoktur. */
  t?: import("../i18n/core").T;
};
