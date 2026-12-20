import { catalog } from "@/lib/catalog/client";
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

const KIND_LABEL: Record<GraphNode["kind"], string> = {
  source: "Kaynak kod",
  ci: "CI orkestratörü",
  stage: "Hat aşaması",
  registry: "Artefakt deposu",
  repo: "Git deposu",
  cd: "Dağıtım mekanizması",
  gate: "Kapı",
  env: "Ortam",
  operate: "İşletim",
};

const STRATEGY = { rolling: "Rolling update", "blue-green": "Blue-Green", canary: "Canary", recreate: "Recreate" } as const;

/** Diyagramda tıklanan düğüm için gösterilecek tüm bilgiyi derler. */
export function nodeInfo(rec: Recommendation, id: string): NodeInfo | null {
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
    description = "Uygulamanın kaynak kodu. Her commit ve pull request hattı tetikler; dal koruma kuralları ve zorunlu inceleme burada uygulanır.";
    refs = [resolveRef(catalog, { resource: "fowler-continuous-integration", why: "Ana hatta sık entegrasyon ve kendini test eden derleme." })];
  } else if (node.kind === "ci") {
    description = "Hattı kod olarak (Jenkinsfile, workflow YAML) tanımlayan ve aşamaları sırayla çalıştıran orkestratör. Hat tanımının kendisi de korunmalıdır.";
    refs = [
      resolveRef(catalog, { resource: "jenkins-pipeline-docs", why: "Pipeline as code ve aşama tanımları." }),
      resolveRef(catalog, { resource: "owasp-cicd-top10", section: "CICD-SEC-4 Poisoned Pipeline Execution", why: "Hat tanımlarının yetkisiz değiştirilmesine karşı korumalar." }),
    ];
  } else if (node.kind === "repo") {
    description = "Her ortamın istenen durumunu (manifestler, imaj etiketleri) tutan Git deposu. Terfi bir commit/PR'dır; geri alma bir git revert'tür.";
    refs = [
      resolveRef(catalog, { resource: "opengitops-principles", why: "Bildirimsel, versiyonlanmış ve çekilen durum." }),
      resolveRef(catalog, { resource: "argocd-docs", section: "Best Practices", why: "Uygulama ve ortam depolarının ayrılması." }),
    ];
  } else if (node.kind === "env") {
    const env = rec.environments.find((e) => e.name === node.label);
    description = env?.isProd
      ? `Canlı ortam. ${rec.delivery.runtimeLabel} üzerinde ${STRATEGY[rec.delivery.strategy]} stratejisiyle sürüm alır.`
      : `${node.label} ortamı. Prod ile aynı artefakt ve aynı altyapı koduyla, yalnızca yapılandırması farklı olarak çalışır.`;
    facts.push(["Çalışma ortamı", rec.delivery.runtimeLabel]);
    facts.push(["Geçiş", env?.approval ? "Onaylı" : "Otomatik"]);
    if (env?.isProd) facts.push(["Strateji", STRATEGY[rec.delivery.strategy]]);
    facts.push(["Dağıtım modeli", rec.delivery.model === "pull-gitops" ? "GitOps (pull)" : "Push"]);
    refs = [resolveRef(catalog, { resource: "twelve-factor", section: "X. Dev/prod parity", why: "Ortamların mümkün olduğunca benzer tutulması." })];
  } else if (node.id.startsWith("approval-")) {
    description = `Bu ortama geçiş insan onayı gerektirir. ${
      rec.delivery.model === "pull-gitops" ? "Onay, ortam deposundaki Pull Request'in incelenip birleştirilmesidir." : "Onay, CI/CD aracındaki manuel onay adımıdır."
    } Onay kaydı denetim kanıtı olarak saklanır.`;
    refs = [resolveRef(catalog, { resource: "owasp-cicd-top10", section: "CICD-SEC-1 Insufficient Flow Control Mechanisms", why: "Prod'a giden yolda zorunlu onay." })];
  }

  if (step) {
    facts.push(["Evre", phaseLabel[step.phase] ?? step.phase]);
    if (step.gate) facts.push(["Kapı", "Başarısızsa hat durur"]);
  }

  const tools = node.tools.map((t) => {
    const tech = catalog.technologies[t.id];
    return {
      ...t,
      category: tech ? categoryLabels[tech.category] : undefined,
      docs: (tech?.docs ?? []).map((d) => resolveRef(catalog, { resource: d, why: `${t.name} resmi dokümanı / ilgili kaynak.` })),
    };
  });

  return { node, kindLabel: KIND_LABEL[node.kind], description, facts, tools, refs, before, after };
}
