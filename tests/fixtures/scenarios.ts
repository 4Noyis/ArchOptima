/**
 * İnceleme raporundaki (20 Aralık 2026) gözlemlerden türetilen sabit senaryolar.
 * Rapor tüm alanları kaydetmediği için eksik alanlar örnek profillerden alındı;
 * her senaryonun `note` alanı hangi gözlemi yeniden ürettiğini söyler.
 */
import { examples } from "@/lib/examples";
import type { ProfileInput } from "@/lib/schema";

const ex = (id: string) => structuredClone(examples.find((e) => e.id === id)!.profile);

export type Scenario = { id: string; note: string; profile: ProfileInput };

const goNode = ex("startup-go-gha");

export const scenarios: Scenario[] = [
  {
    id: "legacy-windows",
    note: ".NET Framework / TeamCity / Octopus, Windows profili → Windows/IIS önerilir.",
    profile: ex("legacy-windows"),
  },
  {
    id: "saas-mvp-aws",
    note: "Go + Node, GitHub Actions, AWS hedefi → yönetilen konteyner (Fargate).",
    profile: goNode,
  },
  {
    id: "windows-to-windows-undecided",
    note: "Mevcut ve hedef Windows, çalışma ortamı kararsız → on-prem K8s önerisinde 'ek altyapı yok' kesinliği.",
    profile: {
      ...structuredClone(goNode),
      current: { hosting: ["onprem-windows"] },
      target: { hosting: ["onprem-windows"], runtime: "undecided" },
    },
  },
  {
    id: "go-node-iis",
    note: "Go + Node, hedef Windows/IIS → alt başlık '.NET uygulamaları IIS'te kalır' diyordu.",
    profile: {
      ...structuredClone(goNode),
      current: { hosting: ["onprem-windows"] },
      target: { hosting: ["onprem-windows"], runtime: "windows-iis" },
    },
  },
  {
    id: "go-node-iis-pci",
    note: "PCI-DSS varyantı: yalnız dev→prod, paket tabanlı hat; DAST test ortamı, imaj taraması ve imza sırası çelişkileri.",
    profile: {
      ...structuredClone(goNode),
      current: { hosting: ["onprem-windows"] },
      target: { hosting: ["onprem-windows"], runtime: "windows-iis" },
      environments: ["dev", "prod"],
      constraints: { compliance: ["pci-dss"], teamSize: "small", availability: "standard", budget: "low", releaseFrequency: "daily" },
    },
  },
];
