/**
 * Uyumluluk denetimi: birlikte çalışmayan seçimler kapatılır ve nedeni kaynakla gösterilir.
 * Yalnızca belgelenmiş kısıtlar hata olur; doğrulanamayanlar uyarıdır.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { loadCatalog } from "@/lib/catalog/load";
import { checkCompat, previewOptions } from "@/lib/engine/compat";
import { looseProfile } from "@/lib/engine/suggest";
import { examples } from "@/lib/examples";
import type { Catalog, ProfileInput } from "@/lib/schema";

/** Testlerde yalnız ilgili alanlar yazılır; gerisi looseProfile varsayılanları. */
type In = { technologies?: string[]; target?: Partial<ProfileInput["target"]> };

let catalog: Catalog;
beforeAll(() => {
  catalog = loadCatalog();
});

const p = (input: In) => looseProfile(input as ProfileInput);
const ids = (input: In) => checkCompat(p(input), catalog).map((i) => `${i.severity}:${i.id}`);
const errors = (input: In) => checkCompat(p(input), catalog).filter((i) => i.severity === "error").map((i) => i.id);

describe("uyumluluk kuralları", () => {
  it(".NET + TeamCity uyumludur: hata yok", () => {
    expect(errors({ technologies: ["dotnet", "github", "teamcity"], target: { hosting: ["onprem-windows"], runtime: "windows-iis" } })).toEqual([]);
    expect(errors({ technologies: ["dotnet-framework", "github", "teamcity"], target: { hosting: ["onprem-windows"], runtime: "windows-iis" } })).toEqual([]);
  });

  it(".NET Framework + Linux sunucu → hata", () => {
    expect(errors({ technologies: ["dotnet-framework"], target: { hosting: ["onprem-linux"], runtime: "vm-linux" } })).toEqual(
      expect.arrayContaining(["dotnet-framework-linux-servers", "dotnet-framework-linux-only-target"]),
    );
  });

  it("modern .NET + Linux sunucu → hata yok", () => {
    expect(errors({ technologies: ["dotnet"], target: { hosting: ["onprem-linux"], runtime: "vm-linux" } })).toEqual([]);
  });

  it(".NET Framework + Cloud Run / Container Apps / Lambda → hata; Fargate ve Kubernetes → yalnız uyarı", () => {
    expect(errors({ technologies: ["dotnet-framework"], target: { hosting: ["gcp"], runtime: "managed-containers" } })).toContain("dotnet-framework-cloud-run");
    expect(errors({ technologies: ["dotnet-framework"], target: { hosting: ["azure"], runtime: "managed-containers" } })).toContain("dotnet-framework-container-apps");
    expect(errors({ technologies: ["dotnet-framework"], target: { hosting: ["aws"], runtime: "serverless" } })).toContain("dotnet-framework-lambda");
    expect(ids({ technologies: ["dotnet-framework"], target: { hosting: ["aws"], runtime: "managed-containers" } })).toEqual(["warning:dotnet-framework-fargate"]);
    expect(ids({ technologies: ["dotnet-framework"], target: { hosting: ["aws"], runtime: "kubernetes" } })).toEqual(["warning:dotnet-framework-kubernetes"]);
  });

  it("Helm / Argo CD Kubernetes dışı hedefte → araç kısıtından hata", () => {
    const e = errors({ technologies: ["go", "helm", "argocd"], target: { hosting: ["aws"], runtime: "managed-containers" } });
    expect(e).toEqual(expect.arrayContaining(["tool-runtime-helm", "tool-runtime-argocd"]));
    expect(errors({ technologies: ["go", "helm"], target: { hosting: ["aws"], runtime: "kubernetes" } })).toEqual([]);
    // Karar verilmemişse bilinmeyen "yok" sayılmaz.
    expect(errors({ technologies: ["go", "helm"], target: { hosting: ["aws"], runtime: "undecided" } })).toEqual([]);
  });

  it("sağlayıcıya özel araçlar: CloudFormation yalnız AWS, Bicep yalnız Azure", () => {
    expect(errors({ technologies: ["cloudformation"], target: { hosting: ["azure"], runtime: "undecided" } })).toContain("tool-hosting-cloudformation");
    expect(errors({ technologies: ["bicep"], target: { hosting: ["azure", "aws"], runtime: "undecided" } })).toEqual([]);
    // Hedef henüz seçilmediyse hata yok.
    expect(errors({ technologies: ["cloudformation"] })).toEqual([]);
  });

  it("yönetilen konteyner / sunucusuz bulut ister; hedef boşken hata yok", () => {
    expect(errors({ target: { hosting: ["onprem-linux"], runtime: "managed-containers" } })).toContain("managed-containers-needs-cloud");
    expect(errors({ target: { hosting: ["onprem-windows"], runtime: "serverless" } })).toContain("serverless-needs-cloud");
    expect(errors({ target: { hosting: [], runtime: "serverless" } })).toEqual([]);
  });

  it("IIS + yalnız Linux hedef, Falco + IIS, kaniko + .NET Framework → hata", () => {
    expect(errors({ target: { hosting: ["onprem-rhel"], runtime: "windows-iis" } })).toContain("iis-on-linux-only");
    expect(errors({ technologies: ["falco"], target: { hosting: ["onprem-windows"], runtime: "windows-iis" } })).toContain("falco-windows");
    expect(errors({ technologies: ["dotnet-framework", "kaniko"] })).toContain("dotnet-framework-kaniko");
  });

  it("CI ↔ kaynak kontrol: uyarı, hata değil", () => {
    expect(ids({ technologies: ["github-actions", "gitlab"] })).toEqual(["warning:github-actions-without-github"]);
    expect(ids({ technologies: ["gitlab-ci", "github"] })).toEqual(["warning:gitlab-ci-external-repo"]);
    expect(ids({ technologies: ["github-actions", "github"] })).toEqual([]);
  });

  it("her hata en az bir kaynak, neden ve form seçeneği taşır", () => {
    const all = checkCompat(
      p({ technologies: ["dotnet-framework", "helm", "kaniko", "falco"], target: { hosting: ["onprem-linux"], runtime: "vm-linux" } }),
      catalog,
    );
    expect(all.length).toBeGreaterThan(3);
    for (const i of all) {
      expect(i.why.length).toBeGreaterThan(10);
      expect(i.subjects.length).toBeGreaterThan(0);
      if (i.source !== "question") expect(i.refs.length).toBeGreaterThan(0);
    }
  });

  it("hazır örnek profillerde uyumsuzluk hatası yok", () => {
    for (const e of examples) expect(errors(e.profile as In), e.id).toEqual([]);
  });
});

describe("form seçeneği önizlemesi", () => {
  const fw: In = { technologies: ["dotnet-framework", "github"], target: { hosting: ["onprem-linux"], runtime: "undecided" } };

  it("yeni hata doğuracak seçenek kapatılır, nedeni verilir", () => {
    const v = previewOptions(p(fw), catalog, ["runtime:vm-linux", "runtime:windows-iis", "tech:kaniko", "tech:teamcity"]);
    expect(v.get("runtime:vm-linux")!.blocks.map((i) => i.id)).toContain("dotnet-framework-linux-servers");
    expect(v.get("runtime:windows-iis")!.blocks.map((i) => i.id)).toContain("iis-on-linux-only");
    expect(v.get("tech:kaniko")!.blocks.map((i) => i.id)).toContain("dotnet-framework-kaniko");
    expect(v.get("tech:teamcity")!.blocks).toEqual([]);
  });

  it("seçili seçenek kapatılmaz; mevcut soruna katılımı işaretlenir", () => {
    const sel = p({ ...fw, target: { hosting: ["onprem-linux"], runtime: "vm-linux" } });
    const v = previewOptions(sel, catalog, ["tech:dotnet-framework", "runtime:vm-linux", "runtime:windows-iis"]);
    expect(v.get("tech:dotnet-framework")!.blocks).toEqual([]);
    expect(v.get("tech:dotnet-framework")!.involved.map((i) => i.id)).toContain("dotnet-framework-linux-servers");
    // Radyo: hatalı seçimden başka bir ortama geçmek önceki hatayı "yeni" saymaz.
    expect(v.get("runtime:vm-linux")!.involved.length).toBeGreaterThan(0);
  });

  it("uyarı doğuracak seçenek kapatılmaz", () => {
    const v = previewOptions(p({ technologies: ["dotnet-framework"], target: { hosting: ["aws"], runtime: "undecided" } }), catalog, [
      "runtime:managed-containers",
    ]);
    expect(v.get("runtime:managed-containers")!.blocks).toEqual([]);
    expect(v.get("runtime:managed-containers")!.warns.map((i) => i.id)).toEqual(["dotnet-framework-fargate"]);
  });
});
