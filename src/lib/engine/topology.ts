import { m, mAll, tTr, type T } from "../../i18n/core";
import type { EdgeKind, EnvStep, Graph, GraphEdge, GraphNode, PipelineStep, ToolUse } from "./types";

type Input = {
  scm: ToolUse[];
  ci: ToolUse[];
  steps: PipelineStep[];
  environments: EnvStep[];
  model: "push" | "pull-gitops";
  strategy: "rolling" | "blue-green" | "canary" | "recreate";
  runtimeLabel: string;
  t?: T;
};

const STRATEGY_LABEL = mAll({
  rolling: "Rolling update",
  "blue-green": "Blue-Green",
  canary: m("Canary %10 → %50 → %100"),
  recreate: "Recreate",
} as const);

/**
 * Önerinin topolojisini yönlü, döngüsüz bir çizge olarak kurar:
 *
 *   kaynak → CI → aşamalar → registry → (GitOps: ortam deposu → Argo CD | push: dağıtım)
 *          → dev → [env-gate] → [onay] → … → [canary] → prod → izleme
 */
export function buildGraph(input: Input): Graph {
  const t = input.t ?? tTr;
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  const add = (n: Omit<GraphNode, "order">) => {
    nodes.push({ ...n, order: 0 });
    return n.id;
  };
  const link = (source: string, target: string, kind: EdgeKind, label?: string) =>
    edges.push({ id: `e${edges.length}-${source}-${target}`, source, target, kind, label });

  const stageNode = (s: PipelineStep, kind: GraphNode["kind"] = "stage") =>
    add({
      id: `stage-${s.stageId}`,
      kind,
      label: s.name,
      phase: s.phase,
      gate: s.gate,
      tools: s.tools,
      stageId: s.stageId,
    });

  /* --- Kaynak ve CI ------------------------------------------------ */
  let prev = add({ id: "source", kind: "source", label: t("Kaynak kod"), sublabel: "commit / PR", tools: input.scm });
  const ci = add({ id: "ci", kind: "ci", label: t("CI hattı"), sublabel: "pipeline as code", tools: input.ci });
  link(prev, ci, "flow", t("tetikler"));
  prev = ci;

  const ciSteps = input.steps.filter((s) => s.placement === "ci" && !["gitops-sync", "deploy"].includes(s.stageId));
  for (const s of ciSteps) {
    const id = stageNode(s, s.stageId === "publish" ? "registry" : "stage");
    link(prev, id, "flow");
    prev = id;
  }

  /* --- Dağıtım mekanizması ---------------------------------------- */
  let deployer: string;
  if (input.model === "pull-gitops") {
    const repo = add({ id: "env-repo", kind: "repo", label: t("Ortam deposu (Git)"), sublabel: t("istenen durum · manifestler"), tools: [] });
    link(prev, repo, "commit", t("imaj etiketi"));
    const sync = input.steps.find((s) => s.stageId === "gitops-sync");
    deployer = sync ? stageNode(sync, "cd") : add({ id: "cd", kind: "cd", label: t("GitOps denetleyicisi"), tools: [] });
    link(repo, deployer, "flow", t("çeker"));
  } else {
    const dep = input.steps.find((s) => s.stageId === "deploy");
    deployer = dep ? stageNode(dep, "cd") : add({ id: "cd", kind: "cd", label: t("Dağıtım"), tools: [] });
    link(prev, deployer, "flow");
  }

  /* --- Ortamlar ---------------------------------------------------- */
  const envs = input.environments;
  const envIds = envs.map((e, i) =>
    add({
      id: `env-${i}`,
      kind: "env",
      label: e.name,
      sublabel: e.isProd ? `${input.runtimeLabel} · ${t(STRATEGY_LABEL[input.strategy])}` : input.runtimeLabel,
      tools: [],
    }),
  );
  envIds.forEach((id, i) => link(deployer, id, "sync", i === 0 ? (input.model === "pull-gitops" ? "sync" : t("dağıtır")) : undefined));

  // env-gate aşamalarını hangi ortamın arkasına koyacağımızı belirle.
  const gateAfter = new Map<number, PipelineStep[]>();
  for (const s of input.steps.filter((x) => x.placement === "env-gate")) {
    // Motor (recommend.ts → gateEnv) aşamanın ortamını zaten seçti; çizge aynı kararı kullanır.
    const idx = envs.findIndex((e) => e.name === s.env);
    if (idx < 0) continue;
    gateAfter.set(idx, [...(gateAfter.get(idx) ?? []), s]);
  }
  const preProd = input.steps.filter((s) => s.placement === "pre-prod");

  for (let i = 0; i < envIds.length; i++) {
    let cur = envIds[i];
    const after = gateAfter.get(i) ?? [];
    const isLast = i === envIds.length - 1;
    for (const s of after) {
      const id = stageNode(s, "gate");
      link(cur, id, "promote");
      cur = id;
    }
    if (isLast) break;
    const next = envs[i + 1];
    if (next.approval) {
      const g = add({
        id: `approval-${i + 1}`,
        kind: "gate",
        label: t("{env} onayı", { env: next.name }),
        sublabel: input.model === "pull-gitops" ? t("PR onayı") : t("Manuel onay"),
        gate: true,
        tools: [],
      });
      link(cur, g, "promote", input.model === "pull-gitops" ? t("PR ile terfi") : t("terfi"));
      cur = g;
    }
    if (next && i + 1 === envIds.length - 1) {
      for (const s of preProd) {
        const id = stageNode(s, "gate");
        link(cur, id, "promote");
        cur = id;
      }
    }
    link(cur, envIds[i + 1], "promote", next.approval ? undefined : t("otomatik"));
  }

  /* --- Çalışma zamanı ---------------------------------------------- */
  const prod = envIds[envIds.length - 1];
  for (const s of input.steps.filter((x) => x.placement === "operate")) {
    const id = add({
      id: `stage-${s.stageId}`,
      kind: "operate",
      label: s.name,
      sublabel: t("tüm ortamlar"),
      phase: s.phase,
      tools: s.tools,
      stageId: s.stageId,
    });
    link(prod, id, "monitor", s.stageId === "observability" ? t("telemetri") : undefined);
  }

  assignOrder(nodes, edges);
  return { nodes, edges };
}

/** Her düğüme en uzun yol derinliğini sıra olarak atar (simülasyon adımları). */
function assignOrder(nodes: GraphNode[], edges: GraphEdge[]) {
  const incoming = new Map<string, string[]>();
  edges.forEach((e) => incoming.set(e.target, [...(incoming.get(e.target) ?? []), e.source]));
  const memo = new Map<string, number>();
  const depth = (id: string, stack = new Set<string>()): number => {
    if (memo.has(id)) return memo.get(id)!;
    if (stack.has(id)) return 0;
    stack.add(id);
    const d = Math.max(-1, ...(incoming.get(id) ?? []).map((p) => depth(p, stack))) + 1;
    stack.delete(id);
    memo.set(id, d);
    return d;
  };
  nodes.forEach((n) => (n.order = depth(n.id)));
}
