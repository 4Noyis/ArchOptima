import type { Catalog, Pattern, Profile, Ref, Runtime, Slot, Stage } from "../schema";
import { matches, profileTags } from "./tags";
import { buildGraph } from "./topology";
import type {
  EnvStep,
  ExcludedPattern,
  PipelineStep,
  Reason,
  Recommendation,
  RecommendationResult,
  ResolvedRef,
  ToolUse,
} from "./types";

export const MIN_RECOMMENDATIONS = 3;
export const MAX_RECOMMENDATIONS = 5;

const CONTAINER_RUNTIMES = new Set<Runtime>(["kubernetes", "openshift", "managed-containers"]);
const GITOPS_RUNTIMES = new Set<Runtime>(["kubernetes", "openshift"]);
const CONTAINER_STAGES = new Set(["container-build", "image-scan"]);
const DEFAULT_APPROVAL_ENVS = ["uat", "preprod", "pre-prod", "prod", "production", "prd"];

type ConcreteRuntime = Exclude<Runtime, "undecided">;

/* ------------------------------------------------------------------ */
/* Yardımcılar                                                          */
/* ------------------------------------------------------------------ */

export function resolveRef(catalog: Catalog, ref: Ref): ResolvedRef {
  const r = catalog.resources[ref.resource];
  return {
    ...ref,
    title: r?.title ?? ref.resource,
    url: r?.url ?? "",
    type: r?.type ?? "article",
    access: r?.access ?? "open",
    publisher: r?.publisher,
    authors: r?.authors,
  };
}

const refFromId = (catalog: Catalog, id: string, why: string): ResolvedRef =>
  resolveRef(catalog, { resource: id, why });

/** Desenin "auto"/"current" çalışma ortamını profile göre somutlaştırır. */
export function resolveRuntime(
  pattern: Pattern,
  profile: Profile,
  tags: Set<string>,
): ConcreteRuntime {
  const want = pattern.delivery.runtime;
  if (want !== "auto" && want !== "current" && want !== "undecided") return want;

  if (want === "current") {
    if (tags.has("current:onprem-windows") || tags.has("windows-only")) return "windows-iis";
    return "vm-linux";
  }

  const r = profile.target.runtime;
  const fallback = pattern.delivery.defaultRuntime;
  if (r !== "undecided") {
    if (pattern.delivery.containerOnly && !CONTAINER_RUNTIMES.has(r)) return fallback ?? "kubernetes";
    return r;
  }
  if (fallback === "kubernetes" && tags.has("cd:openshift-gitops")) return "openshift";
  if (fallback) return fallback;
  if (tags.has("cd:openshift-gitops")) return "openshift";
  if (tags.has("gitops") || tags.has("progressive-delivery")) return "kubernetes";
  if (tags.has("windows-only") && tags.has("target:onprem-windows")) return "windows-iis";
  if (tags.has("target:cloud")) return "managed-containers";
  return "kubernetes";
}

export function runtimeLabel(runtime: ConcreteRuntime, profile: Profile): string {
  const h = profile.target.hosting[0];
  const by = (m: Partial<Record<string, string>>, fallback: string) => (h && m[h]) || fallback;
  switch (runtime) {
    case "kubernetes":
      return by({ aws: "Amazon EKS", azure: "Azure AKS", gcp: "Google GKE" }, "Kubernetes (on-prem)");
    case "openshift":
      return by({ aws: "ROSA (OpenShift on AWS)", azure: "Azure Red Hat OpenShift" }, "Red Hat OpenShift");
    case "managed-containers":
      return by({ aws: "Amazon ECS Fargate", azure: "Azure Container Apps", gcp: "Google Cloud Run" }, "Yönetilen konteyner");
    case "serverless":
      return by({ aws: "AWS Lambda", azure: "Azure Functions", gcp: "Cloud Run functions" }, "Sunucusuz");
    case "vm-linux":
      return by({ aws: "EC2 (Linux)", azure: "Azure VM (Linux)", gcp: "Compute Engine", "onprem-rhel": "RHEL sunucular" }, "Linux sunucular");
    case "windows-iis":
      return by({ aws: "EC2 Windows / IIS", azure: "Azure VM / IIS" }, "Windows Server / IIS");
  }
}

/* ------------------------------------------------------------------ */
/* Araç yerleştirme                                                     */
/* ------------------------------------------------------------------ */

export function fillSlot(
  slot: Slot,
  catalog: Catalog,
  profile: Profile,
  ctxTags: Set<string>,
  defaults: Stage["defaults"] = [],
): ToolUse[] {
  const owned = profile.technologies
    .map((id) => catalog.technologies[id])
    .filter((t) => t && t.slots.includes(slot));

  const isLangSlot = slot === "build" || slot === "unit-test";
  const primaries = isLangSlot
    ? owned.filter((t) => t.category === "language")
    : owned.filter((t) => t.primary === slot);
  const chosen = primaries.length ? primaries : owned;

  if (chosen.length) return chosen.map((t) => ({ id: t.id, name: t.name, owned: true }));

  const d = defaults.find((x) => !x.when || matches(x.when, ctxTags));
  return (d?.tools ?? [])
    .map((id) => catalog.technologies[id])
    .filter(Boolean)
    .map((t) => ({ id: t.id, name: t.name, owned: false }));
}

function ciTools(catalog: Catalog, profile: Profile, tags: Set<string>): ToolUse[] {
  const defaults = [
    { when: "scm:github", tools: ["github-actions"] },
    { when: "scm:gitlab", tools: ["gitlab-ci"] },
    { when: "scm:azure-repos", tools: ["azure-pipelines"] },
    { tools: ["jenkins"] },
  ];
  return fillSlot("ci", catalog, profile, tags, defaults);
}

/* ------------------------------------------------------------------ */
/* Aşama listesi ve ortamlar                                            */
/* ------------------------------------------------------------------ */

function planStages(pattern: Pattern, model: "push" | "pull-gitops", runtime: ConcreteRuntime): string[] {
  const containers = CONTAINER_RUNTIMES.has(runtime);
  let ids = pattern.delivery.stages.filter((id) => {
    if (model === "pull-gitops" && id === "deploy") return false;
    if (model === "push" && (id === "gitops-update" || id === "gitops-sync")) return false;
    if (!containers && CONTAINER_STAGES.has(id)) return false;
    if (containers && id === "package") return false;
    if (id === "canary-analysis" && !GITOPS_RUNTIMES.has(runtime)) return false;
    return true;
  });
  // Konteyner kullanılmayan hedefte paketleme aşaması yoksa ekle.
  if (!containers && !ids.includes("package")) {
    const at = ids.indexOf("publish");
    ids = [...ids.slice(0, at < 0 ? ids.length : at), "package", ...ids.slice(at < 0 ? ids.length : at)];
  }
  return ids;
}

function planEnvironments(pattern: Pattern, profile: Profile): EnvStep[] {
  const approval = (pattern.delivery.approvalEnvs ?? DEFAULT_APPROVAL_ENVS).map((e) => e.toLowerCase());
  const n = profile.environments.length;
  return profile.environments.map((name, i) => ({
    name,
    // İlk ortama geçiş her zaman otomatiktir (commit → dev).
    approval: i > 0 && approval.includes(name.toLowerCase()),
    isProd: i === n - 1,
  }));
}

/* ------------------------------------------------------------------ */
/* Puanlama                                                             */
/* ------------------------------------------------------------------ */

type Evaluated =
  | { ok: true; pattern: Pattern; raw: number; reasons: Reason[]; cautions: Reason[] }
  | { ok: false; excluded: ExcludedPattern };

export function evaluate(pattern: Pattern, catalog: Catalog, tags: Set<string>): Evaluated {
  const blockers: string[] = [];
  pattern.fit.requires.forEach((group) => {
    if (!group.some((t) => matches(t, tags))) {
      blockers.push(`Gerekli koşullardan hiçbiri sağlanmıyor: ${group.join(" | ")}`);
    }
  });
  pattern.fit.excludes.forEach((x) => {
    if (matches(x.when, tags)) blockers.push(x.reason);
  });
  if (blockers.length) {
    return { ok: false, excluded: { id: pattern.id, name: pattern.name, reasons: blockers } };
  }

  const reasons: Reason[] = [];
  const cautions: Reason[] = [];
  let raw = 0;
  for (const s of pattern.fit.signals) {
    if (!matches(s.when, tags)) continue;
    raw += s.weight;
    const reason: Reason = {
      text: s.reason,
      weight: s.weight,
      refs: s.refs.map((id) => refFromId(catalog, id, s.reason)),
    };
    (s.weight >= 0 ? reasons : cautions).push(reason);
  }
  reasons.sort((a, b) => b.weight - a.weight);
  cautions.sort((a, b) => a.weight - b.weight);
  return { ok: true, pattern, raw, reasons, cautions };
}

/** Ham puanı 1–99 aralığına sıkıştırır (0 → 50). */
export const toScore = (raw: number) =>
  Math.max(1, Math.min(99, Math.round(100 / (1 + Math.exp(-raw / 5)))));

/**
 * Çeşitlilik: önce her karakterden (archetype) en iyi deseni seç; en az 3
 * öneriye ulaşılamazsa kalan en iyi desenlerle tamamla.
 */
export function diversify<T extends { pattern: Pattern; raw: number }>(items: T[]): T[] {
  const sorted = [...items].sort((a, b) => b.raw - a.raw);
  const picked: T[] = [];
  const seen = new Set<string>();
  for (const it of sorted) {
    if (picked.length >= MAX_RECOMMENDATIONS) break;
    if (it.raw < 0 || seen.has(it.pattern.archetype)) continue;
    picked.push(it);
    seen.add(it.pattern.archetype);
  }
  for (const it of sorted) {
    if (picked.length >= MIN_RECOMMENDATIONS) break;
    if (!picked.includes(it)) picked.push(it);
  }
  return picked.sort((a, b) => b.raw - a.raw);
}

/* ------------------------------------------------------------------ */
/* Öneri üretimi                                                        */
/* ------------------------------------------------------------------ */

function build(
  ev: Extract<Evaluated, { ok: true }>,
  catalog: Catalog,
  profile: Profile,
  tags: Set<string>,
): Recommendation {
  const { pattern } = ev;
  const runtime = resolveRuntime(pattern, profile, tags);
  const wantModel = pattern.delivery.model;
  const model: "push" | "pull-gitops" =
    !GITOPS_RUNTIMES.has(runtime)
      ? "push"
      : wantModel === "auto"
        ? tags.has("gitops") || !tags.has("has:deploy")
          ? "pull-gitops"
          : "push"
        : wantModel;

  // Varsayılan araç seçiminde desenin somut çalışma ortamı esas alınır.
  const ctxTags = new Set([...tags].filter((t) => !t.startsWith("runtime:")));
  ctxTags.add(`runtime:${runtime}`);

  const steps: PipelineStep[] = planStages(pattern, model, runtime).flatMap((id): PipelineStep[] => {
    const st = catalog.stages[id];
    const tools = fillSlot(st.slot, catalog, profile, ctxTags, st.defaults);
    // Çalışma zamanı aşamaları yalnızca bir araç varsa (kullanıcının ya da önerilen) gösterilir.
    if (st.placement === "operate" && tools.length === 0) return [];
    return [{
      stageId: st.id,
      name: st.name,
      phase: st.phase,
      gate: st.gate,
      placement: st.placement,
      description: st.description,
      tools,
      references: st.references.map((r) => resolveRef(catalog, r)),
    }];
  });

  const scm = fillSlot("scm", catalog, profile, ctxTags);
  const ci = ciTools(catalog, profile, ctxTags);
  const environments = planEnvironments(pattern, profile);

  // Araç envanteri: korunan, önerilen, bu desende kullanılmayan.
  const allUses = [...scm, ...ci, ...steps.flatMap((s) => s.tools)];
  const usedIds = new Set(allUses.map((t) => t.id));
  const uniq = (list: ToolUse[]) => [...new Map(list.map((t) => [t.id, t])).values()];
  const kept = uniq(allUses.filter((t) => t.owned));
  const suggested = uniq(allUses.filter((t) => !t.owned));

  const migrationTools = fillSlot("migration", catalog, profile, ctxTags);
  const unused = profile.technologies
    .map((id) => catalog.technologies[id])
    .filter((t) => t && t.category !== "language" && t.category !== "migration" && !usedIds.has(t.id))
    .map((t) => ({ id: t.id, name: t.name, owned: true }));

  const migrating = tags.has("migrating");
  const migration =
    pattern.migration || migrating
      ? {
          strategy: pattern.migration?.strategy ?? (runtime === "windows-iis" || runtime === "vm-linux" ? "rehost" : "replatform"),
          from: profile.current.hosting,
          to: profile.target.hosting,
          steps: pattern.migration?.steps ?? [
            "Mevcut ortamdaki uygulama, bağımlılık ve veri envanterini çıkar.",
            `Hedef ortamı (${runtimeLabel(runtime, profile)}) altyapı kodu ile ${profile.environments[0]} ortamından başlayarak kur.`,
            "Yeni hattı önce alt ortamlarda çalıştır; eski ve yeni ortamı kısa süre paralel doğrula.",
            "Prod geçişini planlı pencerede yap; geri dönüş planını hazır tut.",
          ],
          tools: migrationTools.filter((t) => t.owned),
        }
      : undefined;

  const references = pattern.references.map((r) => resolveRef(catalog, r));
  const graph = buildGraph({ scm, ci, steps, environments, model, strategy: pattern.delivery.strategy, runtimeLabel: runtimeLabel(runtime, profile) });

  return {
    pattern: {
      id: pattern.id,
      name: pattern.name,
      archetype: pattern.archetype,
      tagline: pattern.tagline,
      summary: pattern.summary.trim(),
    },
    score: toScore(ev.raw),
    rawScore: ev.raw,
    reasons: ev.reasons,
    cautions: ev.cautions,
    delivery: { model, runtime, runtimeLabel: runtimeLabel(runtime, profile), strategy: pattern.delivery.strategy },
    steps,
    environments,
    graph,
    tools: { kept, suggested, unused },
    migration,
    pros: pattern.pros,
    cons: pattern.cons,
    references,
  };
}

export function recommend(profile: Profile, catalog: Catalog): RecommendationResult {
  const tags = profileTags(profile, catalog);
  const evaluated = catalog.patterns.map((p) => evaluate(p, catalog, tags));
  const ok = evaluated.filter((e): e is Extract<Evaluated, { ok: true }> => e.ok);
  const excluded = evaluated.flatMap((e) => (e.ok ? [] : [e.excluded]));
  const picked = diversify(ok);
  return {
    recommendations: picked.map((ev) => build(ev, catalog, profile, tags)),
    excluded,
    tags: [...tags].sort(),
  };
}
