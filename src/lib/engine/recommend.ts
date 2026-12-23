import { m, mAll, tOf, tTr, type T } from "../../i18n/core";
import type { Catalog, Pattern, Profile, Ref, Runtime, Slot, Stage, Technology } from "../schema";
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

const RUNTIME_NAMES: Record<string, string> = mAll({
  kubernetes: "Kubernetes",
  openshift: "OpenShift",
  "managed-containers": "yönetilen konteyner servisi",
  serverless: "sunucusuz",
  "vm-linux": "Linux sunucu",
  "windows-iis": "Windows/IIS",
});

/** Önerinin etiketlendiği barındırma: çoklu hedefte ilk seçilen (runtimeLabel ile aynı kural). */
export function providerOf(profile: Profile): string | undefined {
  return profile.target.hosting[0];
}

export function runtimeLabel(runtime: ConcreteRuntime, profile: Profile, t: T = tTr): string {
  const h = profile.target.hosting[0];
  const by = (names: Partial<Record<string, string>>, fallback: string) => t((h && names[h]) || fallback);
  switch (runtime) {
    case "kubernetes":
      return by({ aws: "Amazon EKS", azure: "Azure AKS", gcp: "Google GKE" }, "Kubernetes (on-prem)");
    case "openshift":
      return by({ aws: "ROSA (OpenShift on AWS)", azure: m("Azure Red Hat OpenShift") }, m("Red Hat OpenShift"));
    case "managed-containers":
      return by({ aws: "Amazon ECS Fargate", azure: "Azure Container Apps", gcp: "Google Cloud Run" }, m("Yönetilen konteyner"));
    case "serverless":
      return by({ aws: "AWS Lambda", azure: "Azure Functions", gcp: "Cloud Run functions" }, m("Sunucusuz"));
    case "vm-linux":
      return by({ aws: "EC2 (Linux)", azure: "Azure VM (Linux)", gcp: "Compute Engine", "onprem-rhel": m("RHEL sunucular") }, m("Linux sunucular"));
    case "windows-iis":
      return by({ aws: "EC2 Windows / IIS", azure: "Azure VM / IIS" }, "Windows Server / IIS");
  }
}

/* ------------------------------------------------------------------ */
/* Araç yerleştirme                                                     */
/* ------------------------------------------------------------------ */

/**
 * Araç bu karar bağlamında kullanılabilir mi? `runtime:<somut>` ve `provider:<barındırma>`
 * etiketlerine bakar. Kısıt yoksa her zaman uygundur.
 */
export function toolFits(t: Pick<Technology, "runtimes" | "hosting">, ctxTags: Set<string>): boolean {
  if (t.runtimes?.length && !t.runtimes.some((r) => ctxTags.has(`runtime:${r}`))) return false;
  if (t.hosting?.length && !t.hosting.some((h) => ctxTags.has(`provider:${h}`))) return false;
  return true;
}

export function fillSlot(
  slot: Slot,
  catalog: Catalog,
  profile: Profile,
  ctxTags: Set<string>,
  defaults: Stage["defaults"] = [],
): ToolUse[] {
  const owned = profile.technologies
    .map((id) => catalog.technologies[id])
    .filter((t) => t && t.slots.includes(slot) && toolFits(t, ctxTags));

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
    .filter((t) => t && toolFits(t, ctxTags))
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
      return m("ZIP/NuGet paketi");
    case "vm-linux":
      return m("RPM/arşiv paketi");
    case "serverless":
      return m("fonksiyon paketi");
    default:
      return m("OCI imajı");
  }
}

export function patternContext(pattern: Pattern, profile: Profile, tags: Set<string>, t: T = tTr): PatternContext {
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
  const artifact = { kind, label: t(artifactLabel(runtime)) } as const;
  const ctx = new Set(tags);
  ctx.add(`resolved:${runtime}`);
  ctx.add(`artifact:${kind}`);
  ctx.add(`model:${model}`);
  return {
    runtime,
    model,
    artifact,
    tags: ctx,
    vars: { artifact: artifact.label, envs: profile.environments.join(" → "), runtime: runtimeLabel(runtime, profile, t) },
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
  const t = tOf(catalog);
  // 1) Uygunluk filtresi: zorunlu koşullar puandan önce değerlendirilir.
  const reasons: string[] = [];
  const rules: string[] = [];
  pattern.fit.requires.forEach((group) => {
    if (!group.some((tag) => matches(tag, tags))) {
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
  const ctx = patternContext(pattern, profile, tags, t);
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
        text: t("Kullanılabilir bir küme mevcut; yeni platform kurulumu gerekmez."),
        weight: 1,
        inputs: [t("Mevcut küme: var")],
        rule: "cluster:yes",
        refs: [refFromId(catalog, "kubernetes-docs", t("Mevcut kümeye dağıtım."))],
      });
    if (tags.has("cluster:no"))
      push({
        text: t("Kullanılabilir küme yok; kurulum ve işletim yükü bu önerinin maliyetine eklenir."),
        weight: -2,
        inputs: [t("Mevcut küme: yok")],
        rule: "cluster:no",
        refs: [refFromId(catalog, "kubernetes-docs", t("Küme kurulumu ve işletimi."))],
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
  const t = tOf(catalog);
  const out: Check[] = [];
  const label = runtimeLabel(ctx.runtime, profile, t);
  const ref = (id: string, why: string) => refFromId(catalog, id, why);

  if (GITOPS_RUNTIMES.has(ctx.runtime)) {
    const c = profile.existing.cluster;
    out.push({
      id: "cluster",
      kind: "prerequisite",
      status: c === "yes" ? "met" : c === "no" ? "unmet" : "unknown",
      text:
        c === "yes"
          ? t("Kullanılabilir bir küme var ({label}).", { label })
          : c === "no"
            ? t("Küme yok: {label} kurulumu ve işletimi bu önerinin işine ve maliyetine dahildir.", { label })
            : t("Çalışır durumda bir {label} kümesi gerekir; var olup olmadığı bilinmiyor.", { label }),
      question: c === "unknown" ? t("Kullanabileceğiniz bir Kubernetes/OpenShift kümesi var mı?") : undefined,
      refs: [ref("kubernetes-docs", t("Küme gereksinimleri."))],
    });
    if (ctx.tags.has("windows-only"))
      out.push({
        id: "windows-nodes",
        kind: "prerequisite",
        status: "unknown",
        text: t("Windows'a bağlı bileşenler yalnız Windows node'larda çalışır; kümede uyumlu sürümde Windows node bulunmalı."),
        question: t("Kümenizde Windows node'u (ve uyumlu Windows Server sürümü) var mı?"),
        refs: [ref("kubernetes-windows", t("Windows node gereksinimi ve sınırlamaları."))],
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
        ? t("Mevcut sunucular kullanılır ({label}).", { label })
        : t("Hedef sunucuların ({label}) hazırlanması ve sürümünün doğrulanması gerekir.", { label }),
      refs: [],
    });
  }

  if (dastWanted && dastNote?.note === "fallback")
    out.push({
      id: "dast-env",
      kind: "assumption",
      status: "unknown",
      text: t("Test/staging ortamı tanımlı değil; DAST \"{env}\" ortamında çalıştırılıyor. Ayrı bir test ortamı eklemek önerilir.", { env: dastNote.env ?? "" }),
      question: t("Hattınıza bir test veya staging ortamı ekleyebilir misiniz?"),
      refs: [ref("owasp-devsecops-guideline", t("DAST'ın çalışan uygulamaya karşı prod öncesinde yapılması."))],
    });
  if (dastWanted && dastNote?.note === "none")
    out.push({
      id: "dast-env",
      kind: "assumption",
      status: "unmet",
      text: t("Prod öncesi bir ortam olmadığı için DAST aşaması hattan çıkarıldı."),
      question: t("Prod öncesine bir test ortamı ekleyebilir misiniz?"),
      refs: [ref("owasp-devsecops-guideline", t("DAST'ın prod öncesinde yapılması."))],
    });

  for (const s of steps)
    for (const tool of s.tools.filter((x) => x.assumed))
      out.push({
        id: `capability-${s.stageId}-${tool.id}`,
        kind: "assumption",
        status: "unknown",
        text: t("{tool}, \"{stage}\" aşamasında kullanılacak varsayıldı; bu yeteneğin lisanslı ve yapılandırılmış olduğu doğrulanmalı.", { tool: tool.name, stage: s.name }),
        refs: [],
      });

  if (steps.some((s) => s.stageId === "sign"))
    out.push({
      id: "signed-artifact",
      kind: "assumption",
      status: "info",
      text:
        ctx.artifact.kind === "image"
          ? t("İmzalanan nesne OCI imajıdır; imza kontrolü kümede kabul politikası yapılandırıldığında etkili olur.")
          : t("İmzalanan nesne {artifact}dir; imza, dağıtım aracında kurulum öncesi doğrulanmalıdır. Konteyner kabul politikası bu hatta uygulanmaz.", { artifact: ctx.artifact.label }),
      refs: [ref("slsa", t("Artefakt bütünlüğü ve köken."))],
    });

  if (profile.target.hosting.length > 1) {
    const [first, ...rest] = profile.target.hosting.map((h) => t(hostingLabels[h]));
    const mode = profile.target.mode;
    out.push({
      id: "targets",
      kind: "assumption",
      status: mode === "alternatives" ? "met" : mode === "hybrid" ? "info" : "unknown",
      text:
        mode === "alternatives"
          ? t("Birden fazla hedef alternatif olarak seçildi; öneri {first} için etiketlendi (alternatifler: {rest}).", { first, rest: rest.join(", ") })
          : mode === "hybrid"
            ? t("Hibrit hedef: {all}. Her hedef için ayrı dağıtım hedefi ve ağ bağlantısı gerekir; öneri {first} için etiketlendi.", { all: [first, ...rest].join(" + "), first })
            : t("Birden fazla hedef seçildi ({all}); öneri {first} için etiketlendi. Bunlar alternatif mi, birlikte mi?", { all: [first, ...rest].join(", "), first }),
      question: mode === "unknown" ? t("Seçtiğiniz hedefler birbirinin alternatifi mi, yoksa birlikte mi (hibrit) kullanılacak?") : undefined,
      refs: [],
    });
  }

  if (profile.constraints.compliance.length)
    out.push({
      id: "compliance-scope",
      kind: "assumption",
      status: "info",
      text: t("Bu hat {list} için gereken bazı kanıtları üretir; uyumluluğun kanıtı değildir. Kapsam, kontrollerin uygulanması ve kanıtlar ayrıca değerlendirilmelidir.", { list: profile.constraints.compliance.map((c) => t(complianceLabels[c] ?? c)).join(", ") }),
      refs: [ref("nist-ssdf", t("Güvenli geliştirme pratikleri."))],
    });

  return out;
}

/* ------------------------------------------------------------------ */
/* Öneri üretimi                                                        */
/* ------------------------------------------------------------------ */

function build(ev: Extract<Evaluated, { ok: true }>, catalog: Catalog, profile: Profile): Recommendation {
  const { pattern, ctx } = ev;
  const { runtime, model } = ctx;
  const t = tOf(catalog);
  const rLabel = runtimeLabel(runtime, profile, t);

  // Varsayılan araç seçiminde desenin somut çalışma ortamı esas alınır.
  const toolTags = new Set([...ctx.tags].filter((tag) => !tag.startsWith("runtime:")));
  toolTags.add(`runtime:${runtime}`);
  const provider = providerOf(profile);
  if (provider) toolTags.add(`provider:${provider}`);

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
                t("Mevcut ortamdaki uygulama, bağımlılık ve veri envanterini çıkar."),
                t("Hedef ortamı ({label}) altyapı kodu ile {env} ortamından başlayarak kur.", { label: rLabel, env: profile.environments[0] }),
                t("Yeni hattı önce alt ortamlarda çalıştır; eski ve yeni ortamı kısa süre paralel doğrula."),
                t("Prod geçişini planlı pencerede yap; geri dönüş planını hazır tut."),
              ],
          tools: migrationTools.filter((t) => t.owned),
        }
      : undefined;

  const references = pattern.references.map((r) => resolveRef(catalog, r));
  const graph = buildGraph({ scm, ci, steps, environments, model, strategy: pattern.delivery.strategy, runtimeLabel: rLabel, t });
  const checks = buildChecks(ctx, profile, catalog, steps, dastNote, planned.includes("dast"));
  // Beyan edilen ama bu hedefte çalışmayan araçlar sessizce yerleştirilmez; neden kullanılmadığı yazılır.
  const stageSlots = new Set(steps.map((s) => catalog.stages[s.stageId]?.slot));
  for (const id of profile.technologies) {
    const tool = catalog.technologies[id];
    if (!tool || !tool.slots.some((sl) => stageSlots.has(sl)) || toolFits(tool, toolTags)) continue;
    const vars = { tool: tool.name, target: rLabel };
    const text = tool.runtimes.length
      ? t("{tool} beyan edildi ama yalnızca {where} hedeflerinde çalışır; bu öneride hedef {target} olduğu için hatta kullanılmadı.", {
          ...vars,
          where: tool.runtimes.map((r) => t(RUNTIME_NAMES[r] ?? r)).join(" / "),
        })
      : t("{tool} beyan edildi ama yalnızca {where} üzerinde çalışır; bu öneride hedef {target} olduğu için hatta kullanılmadı.", {
          ...vars,
          where: tool.hosting.map((h) => t(hostingLabels[h as keyof typeof hostingLabels] ?? h)).join(" / "),
        });
    checks.push({
      id: `incompatible-${tool.id}`,
      kind: "assumption",
      status: "info",
      text,
      refs: tool.docs.slice(0, 1).map((d) => refFromId(catalog, d, t("Aracın desteklediği hedef."))),
    });
  }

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
    catalogVersion: catalog.version ?? tOf(catalog)(m("yerel")),
    recommendations: picked.map((ev) => build(ev, catalog, profile)),
    excluded,
    tags: [...tags].sort(),
  };
}
