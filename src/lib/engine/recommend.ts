import type { Catalog, Pattern, Profile, Ref, Runtime, Slot, Stage } from "../schema";
import { matches, profileTags } from "./tags";
import { buildGraph } from "./topology";
import { complianceLabels, hostingLabels } from "../labels";
import { describeAnyOf, describeExpr, fillVars, resolveList, resolveText, type TextVars } from "./explain";
import type {
  Check,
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

  if (chosen.length)
    return chosen.map((t) => ({
      id: t.id,
      name: t.name,
      owned: true,
      // Asıl görevi bu yuva olmayan araç: yeteneğin yapılandırıldığı varsayılıyor.
      ...(!isLangSlot && t.primary !== slot && t.slots.length > 1 ? { assumed: true } : {}),
    }));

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
/* Karar bağlamı: çalışma ortamı, model, artefakt                       */
/* ------------------------------------------------------------------ */

const TEST_LIKE = ["test", "qa", "sit", "staging", "stage", "uat", "preprod", "pre-prod"];

export type PatternContext = {
  runtime: ConcreteRuntime;
  model: "push" | "pull-gitops";
  artifact: { kind: "image" | "package"; label: string };
  /** Profil etiketleri + resolved:<runtime>, artifact:<kind>, model:<m>. Metin ve sinyal koşulları buna bakar. */
  tags: Set<string>;
  vars: TextVars;
};

function artifactLabel(runtime: ConcreteRuntime): string {
  switch (runtime) {
    case "windows-iis":
      return "ZIP/NuGet paketi";
    case "vm-linux":
      return "RPM/arşiv paketi";
    case "serverless":
      return "fonksiyon paketi";
    default:
      return "OCI imajı";
  }
}

export function patternContext(pattern: Pattern, profile: Profile, tags: Set<string>): PatternContext {
  const runtime = resolveRuntime(pattern, profile, tags);
  const want = pattern.delivery.model;
  const model: "push" | "pull-gitops" = !GITOPS_RUNTIMES.has(runtime)
    ? "push"
    : want === "auto"
      ? tags.has("gitops") || !tags.has("has:deploy")
        ? "pull-gitops"
        : "push"
      : want;
  const kind = CONTAINER_RUNTIMES.has(runtime) ? "image" : "package";
  const artifact = { kind, label: artifactLabel(runtime) } as const;
  const ctx = new Set(tags);
  ctx.add(`resolved:${runtime}`);
  ctx.add(`artifact:${kind}`);
  ctx.add(`model:${model}`);
  return {
    runtime,
    model,
    artifact,
    tags: ctx,
    vars: { artifact: artifact.label, envs: profile.environments.join(" → "), runtime: runtimeLabel(runtime, profile) },
  };
}

/* ------------------------------------------------------------------ */
/* Aşama listesi ve ortamlar                                            */
/* ------------------------------------------------------------------ */

function planStages(pattern: Pattern, model: "push" | "pull-gitops", runtime: ConcreteRuntime): string[] {
  const containers = CONTAINER_RUNTIMES.has(runtime);
  const original = pattern.delivery.stages;
  let ids = original.filter((id) => {
    if (model === "pull-gitops" && id === "deploy") return false;
    if (model === "push" && (id === "gitops-update" || id === "gitops-sync")) return false;
    if (!containers && CONTAINER_STAGES.has(id)) return false;
    if (containers && id === "package") return false;
    if (id === "canary-analysis" && !GITOPS_RUNTIMES.has(runtime)) return false;
    return true;
  });
  // Konteyner kullanılmayan hedefte artefaktı üreten paketleme aşaması, artefakt üzerinde
  // çalışan ilk aşamadan (SBOM, imza, depo) önce gelmelidir.
  if (!containers && !ids.includes("package")) {
    const consumers = ["sbom", "sign", "publish", "deploy"];
    const at = ids.findIndex((id) => consumers.includes(id));
    ids = at < 0 ? [...ids, "package"] : [...ids.slice(0, at), "package", ...ids.slice(at)];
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

/** env-gate aşamasının çalışacağı ortam. Uygun ortam yoksa sessizce varsayılmaz: not düşülür. */
function gateEnv(stage: Stage, envs: string[]): { env?: string; note?: "fallback" | "none" } {
  const nonProd = envs.slice(0, -1);
  const wanted = (stage.afterEnv ?? TEST_LIKE).map((x) => x.toLowerCase());
  const hit = nonProd.find((e) => wanted.includes(e.toLowerCase()));
  if (hit) return { env: hit };
  if (nonProd.length) return { env: nonProd[nonProd.length - 1], note: "fallback" };
  return { note: "none" };
}

/* ------------------------------------------------------------------ */
/* Puanlama                                                             */
/* ------------------------------------------------------------------ */

type Evaluated =
  | { ok: true; pattern: Pattern; ctx: PatternContext; raw: number; reasons: Reason[]; cautions: Reason[] }
  | { ok: false; excluded: ExcludedPattern };

const exprText = (e: string | string[]) => (Array.isArray(e) ? e.join(" & ") : e);

export function evaluate(pattern: Pattern, catalog: Catalog, tags: Set<string>, profile: Profile): Evaluated {
  // 1) Uygunluk filtresi: zorunlu koşullar puandan önce değerlendirilir.
  const reasons: string[] = [];
  const rules: string[] = [];
  pattern.fit.requires.forEach((group) => {
    if (!group.some((t) => matches(t, tags))) {
      reasons.push(describeAnyOf(group, catalog, profile));
      rules.push(`requires: ${group.join(" | ")}`);
    }
  });
  pattern.fit.excludes.forEach((x) => {
    if (matches(x.when, tags)) {
      reasons.push(x.reason);
      rules.push(`excludes: ${x.when}`);
    }
  });
  if (reasons.length) return { ok: false, excluded: { id: pattern.id, name: pattern.name, reasons, rules } };

  // 2) Sıralama: sinyaller önerinin somut bağlamına (çalışma ortamı, artefakt) göre değerlendirilir.
  const ctx = patternContext(pattern, profile, tags);
  const plus: Reason[] = [];
  const minus: Reason[] = [];
  const push = (r: Reason) => (r.weight >= 0 ? plus : minus).push(r);
  for (const s of pattern.fit.signals) {
    if (!matches(s.when, ctx.tags)) continue;
    const text = fillVars(s.reason, ctx.vars);
    push({
      text,
      weight: s.weight,
      inputs: describeExpr(s.when, catalog, profile),
      rule: exprText(s.when),
      refs: s.refs.map((id) => refFromId(catalog, id, text)),
    });
  }
  // Mevcut küme bilgisi: yalnız açıkça "var/yok" dendiğinde puanı etkiler; "bilinmiyor" etkilemez.
  if (GITOPS_RUNTIMES.has(ctx.runtime)) {
    if (tags.has("cluster:yes"))
      push({
        text: "Kullanılabilir bir küme mevcut; yeni platform kurulumu gerekmez.",
        weight: 1,
        inputs: ["Mevcut küme: var"],
        rule: "cluster:yes",
        refs: [refFromId(catalog, "kubernetes-docs", "Mevcut kümeye dağıtım.")],
      });
    if (tags.has("cluster:no"))
      push({
        text: "Kullanılabilir küme yok; kurulum ve işletim yükü bu önerinin maliyetine eklenir.",
        weight: -2,
        inputs: ["Mevcut küme: yok"],
        rule: "cluster:no",
        refs: [refFromId(catalog, "kubernetes-docs", "Küme kurulumu ve işletimi.")],
      });
  }
  plus.sort((a, b) => b.weight - a.weight);
  minus.sort((a, b) => a.weight - b.weight);
  const raw = [...plus, ...minus].reduce((n, r) => n + r.weight, 0);
  return { ok: true, pattern, ctx, raw, reasons: plus, cautions: minus };
}

/** Ham puanı 1–99 aralığına sıkıştırır (0 → 50). Göreli uygunluktur; olasılık değildir. */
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
/* Önkoşullar ve varsayımlar                                            */
/* ------------------------------------------------------------------ */

function buildChecks(
  ctx: PatternContext,
  profile: Profile,
  catalog: Catalog,
  steps: PipelineStep[],
  dastNote: { env?: string; note?: "fallback" | "none" } | undefined,
  dastWanted: boolean,
): Check[] {
  const out: Check[] = [];
  const label = runtimeLabel(ctx.runtime, profile);
  const ref = (id: string, why: string) => refFromId(catalog, id, why);

  if (GITOPS_RUNTIMES.has(ctx.runtime)) {
    const c = profile.existing.cluster;
    out.push({
      id: "cluster",
      kind: "prerequisite",
      status: c === "yes" ? "met" : c === "no" ? "unmet" : "unknown",
      text:
        c === "yes"
          ? `Kullanılabilir bir küme var (${label}).`
          : c === "no"
            ? `Küme yok: ${label} kurulumu ve işletimi bu önerinin işine ve maliyetine dahildir.`
            : `Çalışır durumda bir ${label} kümesi gerekir; var olup olmadığı bilinmiyor.`,
      question: c === "unknown" ? "Kullanabileceğiniz bir Kubernetes/OpenShift kümesi var mı?" : undefined,
      refs: [ref("kubernetes-docs", "Küme gereksinimleri.")],
    });
    if (ctx.tags.has("windows-only"))
      out.push({
        id: "windows-nodes",
        kind: "prerequisite",
        status: "unknown",
        text: "Windows'a bağlı bileşenler yalnız Windows node'larda çalışır; kümede uyumlu sürümde Windows node bulunmalı.",
        question: "Kümenizde Windows node'u (ve uyumlu Windows Server sürümü) var mı?",
        refs: [ref("kubernetes-windows", "Windows node gereksinimi ve sınırlamaları.")],
      });
  }

  if (ctx.runtime === "windows-iis" || ctx.runtime === "vm-linux") {
    const want = ctx.runtime === "windows-iis" ? "onprem-windows" : ["onprem-linux", "onprem-rhel"];
    const reuse = profile.current.hosting.some((h) => (Array.isArray(want) ? want.includes(h) : h === want));
    out.push({
      id: "servers",
      kind: "prerequisite",
      status: reuse ? "met" : "unknown",
      text: reuse
        ? `Mevcut sunucular kullanılır (${label}).`
        : `Hedef sunucuların (${label}) hazırlanması ve sürümünün doğrulanması gerekir.`,
      refs: [],
    });
  }

  if (dastWanted && dastNote?.note === "fallback")
    out.push({
      id: "dast-env",
      kind: "assumption",
      status: "unknown",
      text: `Test/staging ortamı tanımlı değil; DAST "${dastNote.env}" ortamında çalıştırılıyor. Ayrı bir test ortamı eklemek önerilir.`,
      question: "Hattınıza bir test veya staging ortamı ekleyebilir misiniz?",
      refs: [ref("owasp-devsecops-guideline", "DAST'ın çalışan uygulamaya karşı prod öncesinde yapılması.")],
    });
  if (dastWanted && dastNote?.note === "none")
    out.push({
      id: "dast-env",
      kind: "assumption",
      status: "unmet",
      text: "Prod öncesi bir ortam olmadığı için DAST aşaması hattan çıkarıldı.",
      question: "Prod öncesine bir test ortamı ekleyebilir misiniz?",
      refs: [ref("owasp-devsecops-guideline", "DAST'ın prod öncesinde yapılması.")],
    });

  for (const s of steps)
    for (const t of s.tools.filter((x) => x.assumed))
      out.push({
        id: `capability-${s.stageId}-${t.id}`,
        kind: "assumption",
        status: "unknown",
        text: `${t.name}, "${s.name}" aşamasında kullanılacak varsayıldı; bu yeteneğin lisanslı ve yapılandırılmış olduğu doğrulanmalı.`,
        refs: [],
      });

  if (steps.some((s) => s.stageId === "sign"))
    out.push({
      id: "signed-artifact",
      kind: "assumption",
      status: "info",
      text:
        ctx.artifact.kind === "image"
          ? "İmzalanan nesne OCI imajıdır; imza kontrolü kümede kabul politikası yapılandırıldığında etkili olur."
          : `İmzalanan nesne ${ctx.artifact.label}dir; imza, dağıtım aracında kurulum öncesi doğrulanmalıdır. Konteyner kabul politikası bu hatta uygulanmaz.`,
      refs: [ref("slsa", "Artefakt bütünlüğü ve köken.")],
    });

  if (profile.target.hosting.length > 1) {
    const [first, ...rest] = profile.target.hosting.map((h) => hostingLabels[h]);
    const mode = profile.target.mode;
    out.push({
      id: "targets",
      kind: "assumption",
      status: mode === "alternatives" ? "met" : mode === "hybrid" ? "info" : "unknown",
      text:
        mode === "alternatives"
          ? `Birden fazla hedef alternatif olarak seçildi; öneri ${first} için etiketlendi (alternatifler: ${rest.join(", ")}).`
          : mode === "hybrid"
            ? `Hibrit hedef: ${[first, ...rest].join(" + ")}. Her hedef için ayrı dağıtım hedefi ve ağ bağlantısı gerekir; öneri ${first} için etiketlendi.`
            : `Birden fazla hedef seçildi (${[first, ...rest].join(", ")}); öneri ${first} için etiketlendi. Bunlar alternatif mi, birlikte mi?`,
      question: mode === "unknown" ? "Seçtiğiniz hedefler birbirinin alternatifi mi, yoksa birlikte mi (hibrit) kullanılacak?" : undefined,
      refs: [],
    });
  }

  if (profile.constraints.compliance.length)
    out.push({
      id: "compliance-scope",
      kind: "assumption",
      status: "info",
      text: `Bu hat ${profile.constraints.compliance.map((c) => complianceLabels[c] ?? c).join(", ")} için gereken bazı kanıtları üretir; uyumluluğun kanıtı değildir. Kapsam, kontrollerin uygulanması ve kanıtlar ayrıca değerlendirilmelidir.`,
      refs: [ref("nist-ssdf", "Güvenli geliştirme pratikleri.")],
    });

  return out;
}

/* ------------------------------------------------------------------ */
/* Öneri üretimi                                                        */
/* ------------------------------------------------------------------ */

function build(ev: Extract<Evaluated, { ok: true }>, catalog: Catalog, profile: Profile): Recommendation {
  const { pattern, ctx } = ev;
  const { runtime, model } = ctx;
  const rLabel = runtimeLabel(runtime, profile);

  // Varsayılan araç seçiminde desenin somut çalışma ortamı esas alınır.
  const toolTags = new Set([...ctx.tags].filter((t) => !t.startsWith("runtime:")));
  toolTags.add(`runtime:${runtime}`);

  let dastNote: ReturnType<typeof gateEnv> | undefined;
  const planned = planStages(pattern, model, runtime);
  const steps: PipelineStep[] = planned.flatMap((id): PipelineStep[] => {
    const st = catalog.stages[id];
    let env: string | undefined;
    if (st.placement === "env-gate") {
      const g = gateEnv(st, profile.environments);
      if (id === "dast") dastNote = g;
      if (!g.env) return [];
      env = g.env;
    }
    const tools = fillSlot(st.slot, catalog, profile, toolTags, st.defaults);
    // Çalışma zamanı aşamaları yalnızca bir araç varsa (kullanıcının ya da önerilen) gösterilir.
    if (st.placement === "operate" && tools.length === 0) return [];
    const vars = { ...ctx.vars, env };
    return [
      {
        stageId: st.id,
        name: st.name,
        phase: st.phase,
        gate: st.gate,
        placement: st.placement,
        description: resolveText(st.description, ctx.tags, vars),
        input: st.input ? fillVars(st.input, vars) : undefined,
        output: st.output ? fillVars(st.output, vars) : undefined,
        env,
        tools,
        references: st.references.map((r) => resolveRef(catalog, r)),
      },
    ];
  });

  const scm = fillSlot("scm", catalog, profile, toolTags);
  const ci = ciTools(catalog, profile, toolTags);
  const environments = planEnvironments(pattern, profile);

  // Araç envanteri: korunan, önerilen, bu desende kullanılmayan.
  const allUses = [...scm, ...ci, ...steps.flatMap((s) => s.tools)];
  const usedIds = new Set(allUses.map((t) => t.id));
  const uniq = (list: ToolUse[]) => [...new Map(list.map((t) => [t.id, t])).values()];
  const kept = uniq(allUses.filter((t) => t.owned));
  const suggested = uniq(allUses.filter((t) => !t.owned));

  const migrationTools = fillSlot("migration", catalog, profile, toolTags);
  const unused = profile.technologies
    .map((id) => catalog.technologies[id])
    .filter((t) => t && t.category !== "language" && t.category !== "migration" && !usedIds.has(t.id))
    .map((t) => ({ id: t.id, name: t.name, owned: true }));

  const migrating = ctx.tags.has("migrating");
  const migration =
    pattern.migration || migrating
      ? {
          strategy: pattern.migration?.strategy ?? (runtime === "windows-iis" || runtime === "vm-linux" ? "rehost" : "replatform"),
          from: profile.current.hosting,
          to: profile.target.hosting,
          steps: pattern.migration
            ? resolveList(pattern.migration.steps, ctx.tags, ctx.vars)
            : [
                "Mevcut ortamdaki uygulama, bağımlılık ve veri envanterini çıkar.",
                `Hedef ortamı (${rLabel}) altyapı kodu ile ${profile.environments[0]} ortamından başlayarak kur.`,
                "Yeni hattı önce alt ortamlarda çalıştır; eski ve yeni ortamı kısa süre paralel doğrula.",
                "Prod geçişini planlı pencerede yap; geri dönüş planını hazır tut.",
              ],
          tools: migrationTools.filter((t) => t.owned),
        }
      : undefined;

  const references = pattern.references.map((r) => resolveRef(catalog, r));
  const graph = buildGraph({ scm, ci, steps, environments, model, strategy: pattern.delivery.strategy, runtimeLabel: rLabel });
  const checks = buildChecks(ctx, profile, catalog, steps, dastNote, planned.includes("dast"));

  return {
    pattern: {
      id: pattern.id,
      name: pattern.name,
      archetype: pattern.archetype,
      tagline: resolveText(pattern.tagline, ctx.tags, ctx.vars),
      summary: resolveText(pattern.summary, ctx.tags, ctx.vars).replace(/\s+/g, " "),
      review: pattern.review,
    },
    score: toScore(ev.raw),
    rawScore: ev.raw,
    reasons: ev.reasons,
    cautions: ev.cautions,
    delivery: { model, runtime, runtimeLabel: rLabel, strategy: pattern.delivery.strategy, artifact: ctx.artifact },
    checks,
    steps,
    environments,
    graph,
    tools: { kept, suggested, unused },
    migration,
    pros: resolveList(pattern.pros, ctx.tags, ctx.vars),
    cons: resolveList(pattern.cons, ctx.tags, ctx.vars),
    references,
  };
}

export function recommend(profile: Profile, catalog: Catalog): RecommendationResult {
  const tags = profileTags(profile, catalog);
  const evaluated = catalog.patterns.map((p) => evaluate(p, catalog, tags, profile));
  const ok = evaluated.filter((e): e is Extract<Evaluated, { ok: true }> => e.ok);
  const excluded = evaluated.flatMap((e) => (e.ok ? [] : [e.excluded]));
  const picked = diversify(ok);
  return {
    catalogVersion: catalog.version ?? "yerel",
    recommendations: picked.map((ev) => build(ev, catalog, profile)),
    excluded,
    tags: [...tags].sort(),
  };
}
