/**
 * İnceleme raporundaki senaryolar ve kural değişmezleri (bkz. tests/fixtures/scenarios.ts).
 * Beklentiler yalnız puan değil; dil, ortam, artefakt ve açıklama tutarlılığıdır.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { loadCatalog } from "@/lib/catalog/load";
import { recommend } from "@/lib/engine/recommend";
import type { Recommendation } from "@/lib/engine/types";
import { ProfileSchema, type Catalog, type Profile } from "@/lib/schema";
import { scenarios } from "./fixtures/scenarios";

let catalog: Catalog;
beforeAll(() => {
  catalog = loadCatalog();
});

const run = (id: string) => {
  const s = scenarios.find((x) => x.id === id)!;
  const profile = ProfileSchema.parse(s.profile);
  return { profile, result: recommend(profile, catalog) };
};
const rec = (id: string, pattern: string) => run(id).result.recommendations.find((r) => r.pattern.id === pattern)!;

/** Kullanıcının gördüğü tüm metinler. */
const texts = (r: Recommendation) => [
  r.pattern.tagline,
  r.pattern.summary,
  ...r.pros,
  ...r.cons,
  ...r.reasons.map((x) => x.text),
  ...r.cautions.map((x) => x.text),
  ...r.steps.map((s) => s.description),
  ...r.checks.map((c) => c.text),
];

const CONTAINER = new Set(["kubernetes", "openshift", "managed-containers"]);

describe("senaryolar", () => {
  it("legacy-windows: Windows/IIS önerilir ve .NET Framework metni korunur", () => {
    const top = run("legacy-windows").result.recommendations[0];
    expect(top.pattern.id).toBe("windows-iis-octopus");
    expect(top.pattern.tagline).toMatch(/\.NET Framework/);
  });

  it("saas-mvp-aws: yönetilen konteyner önerilir", () => {
    expect(run("saas-mvp-aws").result.recommendations[0].pattern.id).toBe("managed-containers-cloud");
  });

  it("windows-to-windows-undecided: küme varlığı bilinmeden 'ek altyapı yok' denmez, doğrulama istenir", () => {
    const r = rec("windows-to-windows-undecided", "ci-push-kubernetes");
    expect(texts(r).join("\n")).not.toMatch(/Ek altyapı yok/i);
    const cluster = r.checks.find((c) => c.id === "cluster");
    expect(cluster?.status).toBe("unknown");
  });

  it("küme var denirse 'ek altyapı yok' gösterilebilir; yok denirse puan düşer", () => {
    const s = scenarios.find((x) => x.id === "windows-to-windows-undecided")!;
    const withCluster = (v: "yes" | "no") =>
      recommend(ProfileSchema.parse({ ...s.profile, existing: { cluster: v } }), catalog).recommendations.find(
        (r) => r.pattern.id === "ci-push-kubernetes",
      )!;
    const yes = withCluster("yes");
    const no = withCluster("no");
    expect(yes.pros.join("\n")).toMatch(/Ek altyapı yok/);
    expect(yes.checks.find((c) => c.id === "cluster")?.status).toBe("met");
    expect(no.checks.find((c) => c.id === "cluster")?.status).toBe("unmet");
    expect(no.rawScore).toBeLessThan(yes.rawScore);
  });

  it("go-node-iis: .NET seçili değilken .NET'e özel metin çıkmaz", () => {
    const r = rec("go-node-iis", "windows-iis-octopus");
    for (const t of texts(r)) expect(t).not.toMatch(/\.NET/);
  });

  it("go-node-iis-pci: dev→prod'da DAST var olmayan test ortamına dayanmaz", () => {
    const r = rec("go-node-iis-pci", "devsecops-supply-chain");
    const dast = r.steps.find((s) => s.stageId === "dast");
    if (dast) {
      expect(["dev", "prod"]).toContain(dast.env);
      expect(dast.env).not.toBe("prod");
      expect(dast.description).not.toMatch(/Test ortamında/);
      expect(r.checks.some((c) => c.id === "dast-env")).toBe(true);
    }
  });

  it("go-node-iis-pci: paket hattında imaj iddiası yok; paket imzadan önce üretilir", () => {
    const r = rec("go-node-iis-pci", "devsecops-supply-chain");
    expect(r.delivery.artifact.kind).toBe("package");
    const ids = r.steps.map((s) => s.stageId);
    expect(ids).not.toContain("container-build");
    expect(ids).not.toContain("image-scan");
    expect(ids.indexOf("package")).toBeLessThan(ids.indexOf("sign"));
    expect(ids.indexOf("package")).toBeLessThan(ids.indexOf("sbom"));
    for (const t of texts(r)) expect(t).not.toMatch(/imaj/i);
  });

  it("go-node-iis-pci: ürün adından türetilen yetenek 'mevcut' sayılmaz (Snyk → SAST/imaj taraması)", () => {
    const r = rec("go-node-iis-pci", "devsecops-supply-chain");
    const all = r.reasons.map((x) => x.text).join("\n");
    expect(all).not.toMatch(/İmaj tarama aracı mevcut/);
    expect(all).not.toMatch(/SAST zaten kullanılıyor/);
  });
});

describe("kural değişmezleri (tüm senaryolar ve örnekler)", () => {
  const LANGS: [RegExp, string[]][] = [
    [/\.NET Framework/, ["dotnet-framework"]],
    [/\.NET 8\+|\.NET uygulama/, ["dotnet", "dotnet-framework"]],
    [/\bJava\b/, ["java"]],
  ];

  const all = () =>
    scenarios.map((s) => {
      const profile: Profile = ProfileSchema.parse(s.profile);
      return { id: s.id, profile, recs: recommend(profile, catalog).recommendations };
    });

  it("seçilmemiş dil hakkında iddia çıkmaz", () => {
    for (const { id, profile, recs } of all())
      for (const r of recs)
        for (const [re, langs] of LANGS)
          if (!langs.some((l) => profile.technologies.includes(l)))
            for (const t of texts(r)) expect(t, `${id} / ${r.pattern.id}`).not.toMatch(re);
  });

  it("her ortam kapısı (env-gate) profilde var olan, prod olmayan bir ortama bağlıdır", () => {
    for (const { id, profile, recs } of all())
      for (const r of recs)
        for (const s of r.steps.filter((x) => x.placement === "env-gate")) {
          expect(profile.environments, `${id} / ${r.pattern.id}`).toContain(s.env);
          expect(s.env).not.toBe(profile.environments.at(-1));
        }
  });

  it("konteyner olmayan hatta imaj aşaması ve imaj metni yoktur; artefakt zinciri sıralıdır", () => {
    for (const { id, recs } of all())
      for (const r of recs) {
        const ids = r.steps.map((s) => s.stageId);
        const producer = ids.includes("container-build") ? "container-build" : "package";
        for (const after of ["image-scan", "sbom", "sign", "publish"])
          if (ids.includes(after)) expect(ids.indexOf(producer), `${id}/${r.pattern.id}: ${after}`).toBeLessThan(ids.indexOf(after));
        if (!CONTAINER.has(r.delivery.runtime)) {
          expect(ids).not.toContain("image-scan");
          for (const t of texts(r)) expect(t, `${id}/${r.pattern.id}`).not.toMatch(/imaj/i);
        }
      }
  });

  it("puan bileşenleri ham puanla tutarlıdır ve her bileşen bir girdiye bağlıdır", () => {
    for (const { recs } of all())
      for (const r of recs) {
        const sum = [...r.reasons, ...r.cautions].reduce((n, x) => n + x.weight, 0);
        expect(sum).toBe(r.rawScore);
        for (const x of [...r.reasons, ...r.cautions]) expect(x.inputs.length, x.text).toBeGreaterThan(0);
      }
  });

  it("elenme nedenlerinde ham kural etiketi görünmez", () => {
    for (const { result } of scenarios.map((s) => ({ result: recommend(ProfileSchema.parse(s.profile), catalog) })))
      for (const e of result.excluded) for (const reason of e.reasons) expect(reason).not.toMatch(/\b[a-z-]+:[a-z-]+\b/);
  });
});

describe("tek değişkenli karşılaştırmalar", () => {
  const base = () => structuredClone(scenarios.find((x) => x.id === "go-node-iis-pci")!.profile);
  const top = (p: unknown) => recommend(ProfileSchema.parse(p), catalog);

  it("PCI kaldırılınca uyumluluk gerekçeleri kalkar, başka hiçbir gerekçe metni değişmez", () => {
    const withPci = top(base()).recommendations.find((r) => r.pattern.id === "windows-iis-octopus")!;
    const p = base();
    p.constraints!.compliance = [];
    const without = top(p).recommendations.find((r) => r.pattern.id === "windows-iis-octopus")!;
    const strip = (r: typeof withPci) => [...r.reasons, ...r.cautions].filter((x) => !x.rule.includes("compliance")).map((x) => x.text);
    expect(strip(without)).toEqual(strip(withPci));
    expect(without.checks.some((c) => c.id === "compliance-scope")).toBe(false);
  });

  it("test ortamı eklenince DAST oraya taşınır ve varsayım notu kalkar", () => {
    const p = base();
    p.environments = ["dev", "test", "prod"];
    const r = top(p).recommendations.find((x) => x.pattern.id === "devsecops-supply-chain")!;
    expect(r.steps.find((s) => s.stageId === "dast")?.env).toBe("test");
    expect(r.checks.some((c) => c.id === "dast-env")).toBe(false);
  });

  it("yalnız prod varsa DAST hattan çıkar ve bu açıkça not edilir", () => {
    const p = base();
    p.environments = ["prod"];
    const r = top(p).recommendations.find((x) => x.pattern.id === "devsecops-supply-chain")!;
    expect(r.steps.some((s) => s.stageId === "dast")).toBe(false);
    expect(r.checks.find((c) => c.id === "dast-env")?.status).toBe("unmet");
  });

  it("birden fazla hedefin anlamı bilinmiyorsa soru çıkar; belirtilince kalkar", () => {
    const p = base();
    p.target = { ...p.target!, hosting: ["onprem-windows", "aws"] };
    const q = (mode?: "alternatives") =>
      top({ ...p, target: { ...p.target, mode } }).recommendations[0].checks.find((c) => c.id === "targets")!;
    expect(q().question).toBeTruthy();
    expect(q("alternatives").question).toBeUndefined();
  });
});
