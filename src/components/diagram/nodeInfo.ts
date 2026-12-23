import { m, mAll, tOf } from "@/i18n/core";
import type { Catalog } from "@/lib/schema";
import type { GraphNode, Recommendation, ResolvedRef, ToolUse } from "@/lib/engine/types";
import { categoryLabels } from "@/lib/labels";
import { resolveRef } from "@/lib/engine/recommend";
import { phaseLabel } from "./parts";

export type NodeInfo = {
  node: GraphNode;
  kindLabel: string;
  description: string;
  facts: [string, string][];
  tools: (ToolUse & { category?: string; docs: ResolvedRef[] })[];
  refs: ResolvedRef[];
  before: string[];
  after: string[];
};

const KIND_LABEL: Record<GraphNode["kind"], string> = mAll({
  source: "Kaynak kod",
  ci: "CI orkestratörü",
  stage: "Hat aşaması",
  registry: "Artefakt deposu",
  repo: "Git deposu",
  cd: "Dağıtım mekanizması",
  gate: "Kapı",
  env: "Ortam",
  operate: m("İşletim"),
});

const STRATEGY = { rolling: "Rolling update", "blue-green": "Blue-Green", canary: "Canary", recreate: "Recreate" } as const;

/** Diyagramda tıklanan düğüm için gösterilecek tüm bilgiyi derler. */
export function nodeInfo(rec: Recommendation, id: string, catalog: Catalog): NodeInfo | null {
  const t = tOf(catalog);
  const node = rec.graph.nodes.find((n) => n.id === id);
  if (!node) return null;
  const label = (nid: string) => rec.graph.nodes.find((n) => n.id === nid)?.label ?? nid;
  const before = rec.graph.edges.filter((e) => e.target === id).map((e) => label(e.source));
  const after = rec.graph.edges.filter((e) => e.source === id).map((e) => label(e.target));

  const step = node.stageId ? rec.steps.find((s) => s.stageId === node.stageId) : undefined;
  const facts: [string, string][] = [];
  let description = step?.description ?? "";
  let refs: ResolvedRef[] = step?.references ?? [];

  if (node.kind === "source") {
    description = t("Uygulamanın kaynak kodu. Her commit ve pull request hattı tetikler; dal koruma kuralları ve zorunlu inceleme burada uygulanır.");
    refs = [resolveRef(catalog, { resource: "fowler-continuous-integration", why: t("Ana hatta sık entegrasyon ve kendini test eden derleme.") })];
  } else if (node.kind === "ci") {
    description = t("Hattı kod olarak (Jenkinsfile, workflow YAML) tanımlayan ve aşamaları sırayla çalıştıran orkestratör. Hat tanımının kendisi de korunmalıdır.");
    refs = [
      resolveRef(catalog, { resource: "jenkins-pipeline-docs", why: t("Pipeline as code ve aşama tanımları.") }),
      resolveRef(catalog, { resource: "owasp-cicd-top10", section: "CICD-SEC-4 Poisoned Pipeline Execution", why: t("Hat tanımlarının yetkisiz değiştirilmesine karşı korumalar.") }),
    ];
  } else if (node.kind === "repo") {
    description = t("Her ortamın istenen durumunu (manifestler, imaj etiketleri) tutan Git deposu. Terfi bir commit/PR'dır; geri alma bir git revert'tür.");
    refs = [
      resolveRef(catalog, { resource: "opengitops-principles", why: t("Bildirimsel, versiyonlanmış ve çekilen durum.") }),
      resolveRef(catalog, { resource: "argocd-docs", section: "Best Practices", why: t("Uygulama ve ortam depolarının ayrılması.") }),
    ];
  } else if (node.kind === "env") {
    const env = rec.environments.find((e) => e.name === node.label);
    description = env?.isProd
      ? t("Canlı ortam. {runtime} üzerinde {strategy} stratejisiyle sürüm alır.", { runtime: rec.delivery.runtimeLabel, strategy: STRATEGY[rec.delivery.strategy] })
      : t("{env} ortamı. Prod ile aynı artefakt ve aynı altyapı koduyla, yalnızca yapılandırması farklı olarak çalışır.", { env: node.label });
    facts.push([t("Çalışma ortamı"), rec.delivery.runtimeLabel]);
    facts.push([t("Geçiş"), env?.approval ? t("Onaylı") : t("Otomatik")]);
    if (env?.isProd) facts.push([t("Strateji"), STRATEGY[rec.delivery.strategy]]);
    facts.push([t("Dağıtım modeli"), rec.delivery.model === "pull-gitops" ? "GitOps (pull)" : "Push"]);
    refs = [resolveRef(catalog, { resource: "twelve-factor", section: "X. Dev/prod parity", why: t("Ortamların mümkün olduğunca benzer tutulması.") })];
  } else if (node.id.startsWith("approval-")) {
    description =
      rec.delivery.model === "pull-gitops"
        ? t("Bu ortama geçiş insan onayı gerektirir. Onay, ortam deposundaki Pull Request'in incelenip birleştirilmesidir. Onay kaydı denetim kanıtı olarak saklanır.")
        : t("Bu ortama geçiş insan onayı gerektirir. Onay, CI/CD aracındaki manuel onay adımıdır. Onay kaydı denetim kanıtı olarak saklanır.");
    refs = [resolveRef(catalog, { resource: "owasp-cicd-top10", section: "CICD-SEC-1 Insufficient Flow Control Mechanisms", why: t("Prod'a giden yolda zorunlu onay.") })];
  }

  if (step) {
    facts.push([t("Evre"), t(phaseLabel[step.phase] ?? step.phase)]);
    if (step.gate) facts.push([t("Kapı"), t("Başarısızsa hat durur")]);
  }

  const tools = node.tools.map((tool) => {
    const tech = catalog.technologies[tool.id];
    return {
      ...tool,
      category: tech ? t(categoryLabels[tech.category]) : undefined,
      docs: (tech?.docs ?? []).map((d) => resolveRef(catalog, { resource: d, why: t("{name} resmi dokümanı / ilgili kaynak.", { name: tool.name }) })),
    };
  });

  return { node, kindLabel: t(KIND_LABEL[node.kind]), description, facts, tools, refs, before, after };
}
