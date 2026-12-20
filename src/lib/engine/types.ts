import type { Review, Archetype, Hosting, Phase, Ref, Resource, Runtime } from "../schema";

export type ResolvedRef = Ref & Pick<Resource, "title" | "url" | "type" | "access"> & {
  publisher?: string;
  authors?: string[];
};

export type ToolUse = {
  id: string;
  name: string;
  /** Kullanıcı bu aracı zaten kullanıyor mu? false → ArchOptima öneriyor. */
  owned: boolean;
  /** Araç bu aşamayı yan yeteneğiyle dolduruyor; yapılandırıldığı varsayıldı, doğrulanmalı. */
  assumed?: boolean;
};

export type PipelineStep = {
  stageId: string;
  name: string;
  phase: Phase;
  gate: boolean;
  placement: "ci" | "env-gate" | "pre-prod" | "operate";
  description: string;
  /** Aşamanın üzerinde çalıştığı girdi ve ürettiği çıktı (aynı artefakt adlarıyla). */
  input?: string;
  output?: string;
  /** env-gate aşamaları için hangi ortamdan sonra çalıştığı. */
  env?: string;
  tools: ToolUse[];
  references: ResolvedRef[];
};

export type EnvStep = {
  name: string;
  approval: boolean;
  isProd: boolean;
};

export type Reason = {
  text: string;
  weight: number;
  /** Bu etkiyi tetikleyen girdiler, kullanıcı dilinde (girdi → etki → kaynak). */
  inputs: string[];
  /** Ham kural ifadesi; yalnızca "ayrıntı" görünümünde gösterilir. */
  rule: string;
  refs: ResolvedRef[];
};

/**
 * Önerinin dayandığı önkoşul ve varsayımlar.
 *   met      → girdilerle doğrulandı
 *   unmet    → girdiye göre sağlanmıyor (maliyeti/işi öneriye eklenmeli)
 *   unknown  → bilinmiyor; "yok" sayılmadı, doğrulanmalı
 *   info     → bilgi / sınır notu
 */
export type Check = {
  id: string;
  kind: "prerequisite" | "assumption";
  status: "met" | "unmet" | "unknown" | "info";
  text: string;
  /** Kullanıcının cevaplayarak durumu netleştirebileceği soru. */
  question?: string;
  refs: ResolvedRef[];
};

export type NodeKind =
  | "source"
  | "ci"
  | "stage"
  | "registry"
  | "repo"
  | "cd"
  | "gate"
  | "env"
  | "operate";

export type GraphNode = {
  id: string;
  kind: NodeKind;
  label: string;
  sublabel?: string;
  phase?: Phase;
  gate?: boolean;
  tools: ToolUse[];
  stageId?: string;
  /** Akış simülasyonunda düğümün sırası (0'dan başlar). */
  order: number;
};

export type EdgeKind = "flow" | "promote" | "sync" | "commit" | "monitor";

export type GraphEdge = {
  id: string;
  source: string;
  target: string;
  kind: EdgeKind;
  label?: string;
};

export type Graph = { nodes: GraphNode[]; edges: GraphEdge[] };

export type Recommendation = {
  pattern: {
    id: string;
    name: string;
    archetype: Archetype;
    tagline: string;
    summary: string;
    /** Bu desenin kural yönetişimi (taslak / uzman incelemeli, sorumlu, tarih). */
    review: Review;
  };
  /** 1–99 arası uyum puanı. */
  score: number;
  rawScore: number;
  reasons: Reason[];
  cautions: Reason[];
  delivery: {
    model: "push" | "pull-gitops";
    runtime: Exclude<Runtime, "undecided">;
    runtimeLabel: string;
    strategy: "rolling" | "blue-green" | "canary" | "recreate";
    /** Hattın taşıdığı artefakt; tarama, imza ve dağıtım hep buna bağlıdır. */
    artifact: { kind: "image" | "package"; label: string };
  };
  checks: Check[];
  steps: PipelineStep[];
  environments: EnvStep[];
  graph: Graph;
  tools: { kept: ToolUse[]; suggested: ToolUse[]; unused: ToolUse[] };
  migration?: {
    strategy: string;
    from: Hosting[];
    to: Hosting[];
    steps: string[];
    tools: ToolUse[];
  };
  pros: string[];
  cons: string[];
  references: ResolvedRef[];
};

export type ExcludedPattern = {
  id: string;
  name: string;
  /** Kullanıcı dilinde elenme nedenleri. */
  reasons: string[];
  /** Ham kural ifadeleri (isteğe bağlı ayrıntı). */
  rules: string[];
};

export type RecommendationResult = {
  /** Sonucu üreten katalog sürümü (kural + kaynak içerik özeti). */
  catalogVersion: string;
  recommendations: Recommendation[];
  excluded: ExcludedPattern[];
  tags: string[];
};
