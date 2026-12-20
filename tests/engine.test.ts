import { beforeAll, describe, expect, it } from "vitest";
import { loadCatalog } from "@/lib/catalog/load";
import { recommend, toScore } from "@/lib/engine/recommend";
import { toMermaid } from "@/lib/engine/mermaid";
import { examples } from "@/lib/examples";
import { ProfileSchema, type Catalog } from "@/lib/schema";

let catalog: Catalog;
beforeAll(() => {
  catalog = loadCatalog();
});

const profileOf = (id: string) => ProfileSchema.parse(examples.find((e) => e.id === id)!.profile);

describe("katalog", () => {
  it("şemaya ve referans bütünlüğüne uyar", () => {
    expect(catalog.patterns.length).toBeGreaterThanOrEqual(10);
    expect(Object.keys(catalog.resources).length).toBeGreaterThanOrEqual(50);
  });

  it("her desen en az bir açık erişimli kaynağa dayanır", () => {
    for (const p of catalog.patterns) {
      const open = p.references.some((r) => catalog.resources[r.resource].access !== "proprietary");
      expect(open, p.id).toBe(true);
    }
  });
});

describe("puan", () => {
  it("0 → 50 ve 1–99 aralığında", () => {
    expect(toScore(0)).toBe(50);
    expect(toScore(100)).toBe(99);
    expect(toScore(-100)).toBe(1);
  });
});

describe("tüm örnek profiller", () => {
  it.each(examples.map((e) => e.id))("%s → 3–5 farklı öneri", (id) => {
    const r = recommend(profileOf(id), catalog);
    expect(r.recommendations.length).toBeGreaterThanOrEqual(3);
    expect(r.recommendations.length).toBeLessThanOrEqual(5);
    const ids = r.recommendations.map((x) => x.pattern.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const rec of r.recommendations) {
      expect(rec.references.length).toBeGreaterThan(0);
      expect(rec.graph.nodes.length).toBeGreaterThan(5);
      // Her kenar var olan düğümleri bağlar.
      const nodeIds = new Set(rec.graph.nodes.map((n) => n.id));
      rec.graph.edges.forEach((e) => {
        expect(nodeIds.has(e.source)).toBe(true);
        expect(nodeIds.has(e.target)).toBe(true);
      });
    }
  });
});

describe("test senaryosu: .NET + Jenkins + SonarQube + Fortify + CrowdStrike + Argo CD", () => {
  const run = () => recommend(profileOf("dotnet-jenkins-argocd"), catalog);

  it("en üstte güvenlik/uyumluluk odaklı GitOps hattı önerilir", () => {
    const top = run().recommendations[0];
    expect(top.pattern.archetype).toBe("security-compliance");
    expect(top.delivery.model).toBe("pull-gitops");
    expect(top.delivery.runtimeLabel).toBe("Amazon EKS");
  });

  it("mevcut araçlar doğru aşamalara yerleşir", () => {
    const top = run().recommendations[0];
    const toolAt = (stage: string) => top.steps.find((s) => s.stageId === stage)?.tools.map((t) => t.id);
    expect(toolAt("build")).toEqual(["dotnet"]);
    expect(toolAt("quality-gate")).toEqual(["sonarqube"]);
    expect(toolAt("sast")).toEqual(["fortify"]);
    expect(toolAt("image-scan")).toEqual(["crowdstrike"]);
    expect(toolAt("runtime-security")).toEqual(["crowdstrike"]);
    expect(toolAt("gitops-sync")).toEqual(["argocd"]);
    // Registry seçilmediği için AWS hedefine göre ECR önerilir.
    expect(top.steps.find((s) => s.stageId === "publish")?.tools).toEqual([
      { id: "ecr", name: "Amazon ECR", owned: false },
    ]);
    expect(top.tools.kept.map((t) => t.id)).toEqual(
      expect.arrayContaining(["jenkins", "sonarqube", "fortify", "crowdstrike", "argocd", "dotnet", "github"]),
    );
  });

  it("akış sırası: Jenkins → SonarQube → Fortify → CrowdStrike → registry → Argo CD → ortamlar", () => {
    const top = run().recommendations[0];
    const order = (id: string) => top.graph.nodes.find((n) => n.id === id)!.order;
    expect(order("ci")).toBeLessThan(order("stage-quality-gate"));
    expect(order("stage-quality-gate")).toBeLessThan(order("stage-sast"));
    expect(order("stage-sast")).toBeLessThan(order("stage-image-scan"));
    expect(order("stage-image-scan")).toBeLessThan(order("stage-publish"));
    expect(order("stage-publish")).toBeLessThan(order("stage-gitops-sync"));
    expect(order("stage-gitops-sync")).toBeLessThan(order("env-0"));
    expect(order("env-0")).toBeLessThan(order("env-3"));
  });

  it("UAT ve prod geçişleri onaylı, DAST test ortamından sonra", () => {
    const top = run().recommendations[0];
    expect(top.environments.map((e) => [e.name, e.approval])).toEqual([
      ["dev", false],
      ["test", false],
      ["uat", true],
      ["prod", true],
    ]);
    const dastIn = top.graph.edges.find((e) => e.target === "stage-dast");
    expect(dastIn?.source).toBe("env-1");
  });

  it("öneriler birbirinden farklı karakterlerde ve taşıma planı içerir", () => {
    const r = run();
    const arche = r.recommendations.map((x) => x.pattern.archetype);
    expect(new Set(arche).size).toBe(arche.length);
    expect(r.recommendations.some((x) => x.migration)).toBe(true);
    // Windows/IIS deseni hedef Kubernetes olduğu için elenmeli ya da önerilmemeli.
    expect(r.recommendations.map((x) => x.pattern.id)).not.toContain("windows-iis-octopus");
  });

  it("düz Mermaid diyagramına çevrilebilir", () => {
    const m = toMermaid(run().recommendations[0].graph);
    expect(m).toContain("flowchart LR");
    expect(m).toContain("Fortify");
    expect(m).toContain("Argo CD");
  });
});

describe("logolar", () => {
  it("katalogdaki her teknolojinin ve barındırma/çalışma ortamının bir logosu var", async () => {
    const { techLogos, hostingLogos, runtimeLogos } = await import("@/lib/logos");
    const { hostingOptions, runtimeOptions } = await import("@/lib/schema");
    const missing = Object.keys(catalog.technologies).filter((id) => !techLogos[id]);
    expect(missing).toEqual([]);
    hostingOptions.forEach((h) => expect(hostingLogos[h], h).toBeDefined());
    runtimeOptions.filter((r) => r !== "undecided").forEach((r) => expect(runtimeLogos[r], r).toBeDefined());
  });
});

describe("teknoloji önerileri (★)", () => {
  it("dil ve kaynak kontrol seçilmeden öneri yapmaz", async () => {
    const { suggestTechnologies, looseProfile } = await import("@/lib/engine/suggest");
    const r = suggestTechnologies(looseProfile({ technologies: ["dotnet"] } as never), catalog);
    expect(r.ready).toBe(false);
    expect(r.missing).toEqual(["scm"]);
    expect(r.byTech.size).toBe(0);
  });

  it(".NET + GitHub için GitHub Actions, gizli bilgi taraması ve konteyner önerir; gerekçe ve kaynak verir", async () => {
    const { suggestTechnologies, looseProfile } = await import("@/lib/engine/suggest");
    const r = suggestTechnologies(looseProfile({ technologies: ["dotnet", "github"] } as never), catalog);
    expect(r.ready).toBe(true);
    for (const id of ["github-actions", "gitleaks", "docker", "sonarqube"]) expect(r.byTech.has(id), id).toBe(true);
    const gha = r.byTech.get("github-actions")!;
    expect(gha.reasons[0].text.length).toBeGreaterThan(20);
    expect(gha.reasons[0].refs.length).toBeGreaterThan(0);
  });

  it("kullanıcının zaten doldurduğu yuva için öneri yapmaz (unless)", async () => {
    const { suggestTechnologies, looseProfile } = await import("@/lib/engine/suggest");
    const r = suggestTechnologies(looseProfile({ technologies: ["java", "gitlab", "gitleaks", "sonarqube"] } as never), catalog);
    expect(r.byTech.get("gitleaks")?.reasons.some((x) => x.ruleId === "secrets-scan-everywhere")).not.toBe(true);
    expect(r.byTech.has("gitlab-ci")).toBe(true);
  });

  it("her teknolojinin fayda açıklaması var", () => {
    const missing = Object.values(catalog.technologies).filter((t) => t.benefits.length === 0).map((t) => t.id);
    expect(missing).toEqual([]);
  });
});
