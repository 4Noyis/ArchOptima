/**
 * Dağıtım aracının hedefe uygunluğu (regresyon).
 *
 * Gözlem (20 Aralık 2026): SaaS MVP, Go+Node, mevcut Windows, AWS + Windows alternatif hedef,
 * çalışma ortamı kararsız → sonuç Amazon ECS Fargate iken "Dağıtım" aşaması Helm seçiyordu.
 * Helm yalnızca Kubernetes kümesine kurar (https://helm.sh/docs/intro/using_helm/); ECS servisleri
 * kendi dağıtım yoluyla güncellenir (https://docs.aws.amazon.com/AmazonECS/latest/developerguide/deployment-type-ecs.html).
 * Kural tek örneğe göre değil, motorun seçtiği somut çalışma ortamı + sağlayıcıya göre test edilir.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { loadCatalog } from "@/lib/catalog/load";
import { examples } from "@/lib/examples";
import { recommend } from "@/lib/engine/recommend";
import type { Recommendation } from "@/lib/engine/types";
import { ProfileSchema, type Catalog, type ProfileInput } from "@/lib/schema";
import { scenarios } from "./fixtures/scenarios";

let catalog: Catalog;
beforeAll(() => {
  catalog = loadCatalog();
});

const goNode = structuredClone(examples.find((e) => e.id === "startup-go-gha")!.profile);
const base = (patch: Partial<ProfileInput>): ProfileInput => ({ ...structuredClone(goNode), ...patch });

const recs = (p: ProfileInput) => recommend(ProfileSchema.parse(p), catalog).recommendations;
const deployTools = (r: Recommendation) => r.steps.filter((s) => s.stageId === "deploy").flatMap((s) => s.tools.map((t) => t.id));
const allStepTools = (r: Recommendation) => r.steps.flatMap((s) => s.tools.map((t) => t.id));
const byRuntime = (list: Recommendation[], rt: string) => list.filter((r) => r.delivery.runtime === rt);

const K8S_ONLY = ["helm", "kustomize", "argocd", "flux", "openshift-gitops", "argo-rollouts", "flagger"];

describe("dağıtım aracı hedefe uygun", () => {
  it("gözlenen örnek: AWS + Windows alternatif, kararsız → ECS Fargate'te Helm yok, ECS dağıtımı var", () => {
    const list = recs(
      base({
        current: { hosting: ["onprem-windows"] },
        target: { hosting: ["aws", "onprem-windows"], runtime: "undecided", mode: "alternatives" },
      }),
    );
    const ecs = byRuntime(list, "managed-containers");
    expect(ecs.length).toBeGreaterThan(0);
    for (const r of ecs) {
      expect(r.delivery.runtimeLabel).toBe("Amazon ECS Fargate");
      expect(deployTools(r)).toEqual(["ecs-deploy"]);
      for (const id of K8S_ONLY) expect(allStepTools(r), r.pattern.id).not.toContain(id);
      // Önerilen araç "beyan edilmiş" gibi gösterilmez.
      expect(r.steps.flatMap((s) => s.tools).find((t) => t.id === "ecs-deploy")?.owned).toBe(false);
    }
  });

  it("ECS hedefinde beyan edilen Helm dağıtıma konmaz ve nedeni yazılır", () => {
    const list = recs(base({ technologies: [...(goNode.technologies ?? []), "helm"], target: { hosting: ["aws"], runtime: "managed-containers" } }));
    const r = byRuntime(list, "managed-containers")[0];
    expect(deployTools(r)).toEqual(["ecs-deploy"]);
    const check = r.checks.find((c) => c.id === "incompatible-helm");
    expect(check?.text).toMatch(/Helm beyan edildi ama yalnızca Kubernetes/);
    expect(check?.text).toMatch(/Amazon ECS Fargate/);
    expect(r.tools.unused.map((t) => t.id)).toContain("helm");
  });

  it("EKS (AWS + Kubernetes) push modelinde Helm kullanılır; ECS dağıtımı kullanılmaz", () => {
    const list = recs(base({ technologies: [...(goNode.technologies ?? []), "helm"], target: { hosting: ["aws"], runtime: "kubernetes" } }));
    const k8s = byRuntime(list, "kubernetes");
    expect(k8s.length).toBeGreaterThan(0);
    for (const r of k8s) {
      expect(r.delivery.runtimeLabel).toBe("Amazon EKS");
      expect(allStepTools(r)).not.toContain("ecs-deploy");
      const d = deployTools(r);
      if (d.length) expect(d).toEqual(["helm"]);
    }
  });

  it("Azure ve GCP yönetilen konteynerde sağlayıcının kendi yolu kullanılır", () => {
    const az = byRuntime(recs(base({ target: { hosting: ["azure"], runtime: "managed-containers" } })), "managed-containers")[0];
    expect(az.delivery.runtimeLabel).toBe("Azure Container Apps");
    expect(deployTools(az)).toEqual(["container-apps-deploy"]);
    const gcp = byRuntime(recs(base({ target: { hosting: ["gcp"], runtime: "managed-containers" } })), "managed-containers")[0];
    expect(gcp.delivery.runtimeLabel).toBe("Google Cloud Run");
    expect(deployTools(gcp)).toEqual(["cloud-run-deploy"]);
  });

  it("on-prem Kubernetes'te sağlayıcıya özgü araç seçilmez", () => {
    const list = recs(base({ current: { hosting: ["onprem-linux"] }, target: { hosting: ["onprem-linux"], runtime: "kubernetes" } }));
    for (const r of list)
      for (const id of ["ecs-deploy", "container-apps-deploy", "cloud-run-deploy", "aws-sam"]) expect(allStepTools(r)).not.toContain(id);
  });

  it("sunucusuz AWS hedefinde Helm değil AWS SAM önerilir", () => {
    const list = recs(base({ technologies: ["nodejs", "github", "github-actions"], target: { hosting: ["aws"], runtime: "serverless" } }));
    const sl = byRuntime(list, "serverless");
    expect(sl.length).toBeGreaterThan(0);
    for (const r of sl) expect(deployTools(r)).toEqual(["aws-sam"]);
  });
});

describe("değişmez: Kubernetes'e özgü araçlar yalnız Kubernetes/OpenShift hatlarında", () => {
  const profiles = (): [string, ProfileInput][] => [
    ...scenarios.map((s): [string, ProfileInput] => [s.id, s.profile]),
    ...examples.map((e): [string, ProfileInput] => [e.id, e.profile]),
    ...(["aws", "azure", "gcp"] as const).flatMap((h) =>
      (["managed-containers", "kubernetes", "serverless", "undecided"] as const).map((rt): [string, ProfileInput] => [
        `${h}-${rt}`,
        base({ technologies: [...(goNode.technologies ?? []), "helm", "argocd"], target: { hosting: [h], runtime: rt } }),
      ]),
    ),
  ];

  it("Helm/Argo CD/Flux vb. Kubernetes olmayan hedefte hiçbir aşamada yer almaz", () => {
    for (const [id, p] of profiles())
      for (const r of recs(p))
        if (r.delivery.runtime !== "kubernetes" && r.delivery.runtime !== "openshift")
          for (const t of K8S_ONLY) expect(allStepTools(r), `${id} / ${r.pattern.id} (${r.delivery.runtime})`).not.toContain(t);
  });

  it("sağlayıcıya özgü dağıtım aracı yalnız o sağlayıcıda görünür", () => {
    const want: Record<string, string> = { "ecs-deploy": "aws", "aws-sam": "aws", "container-apps-deploy": "azure", "cloud-run-deploy": "gcp" };
    for (const [id, p] of profiles()) {
      const provider = ProfileSchema.parse(p).target.hosting[0];
      for (const r of recs(p))
        for (const [tool, h] of Object.entries(want))
          if (allStepTools(r).includes(tool)) expect(provider, `${id} / ${r.pattern.id} → ${tool}`).toBe(h);
    }
  });
});
