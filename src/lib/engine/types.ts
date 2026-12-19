import type { Archetype, Hosting, Phase, Ref, Resource, Runtime } from "../schema";

export type ResolvedRef = Ref & Pick<Resource, "title" | "url" | "type" | "access"> & {
  publisher?: string;
  authors?: string[];
};

export type ToolUse = {
  id: string;
  name: string;
  /** Kullanıcı bu aracı zaten kullanıyor mu? false → ArchOptima öneriyor. */
  owned: boolean;
};

export type PipelineStep = {
  stageId: string;
  name: string;
  phase: Phase;
  gate: boolean;
  placement: "ci" | "env-gate" | "pre-prod" | "operate";
  description: string;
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
  };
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

export type ExcludedPattern = { id: string; name: string; reasons: string[] };

export type RecommendationResult = {
  recommendations: Recommendation[];
  excluded: ExcludedPattern[];
  tags: string[];
};
