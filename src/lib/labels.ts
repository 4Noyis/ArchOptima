import type { Archetype, Hosting, Runtime, TechCategory } from "./schema";

export const hostingLabels: Record<Hosting, string> = {
  aws: "AWS",
  azure: "Azure",
  gcp: "Google Cloud",
  "onprem-linux": "On-prem Linux",
  "onprem-rhel": "On-prem Red Hat (RHEL)",
  "onprem-windows": "On-prem Windows Server",
};

export const runtimeLabels: Record<Runtime, string> = {
  kubernetes: "Kubernetes",
  openshift: "OpenShift",
  "managed-containers": "Yönetilen konteyner",
  "vm-linux": "Linux sunucu / VM",
  "windows-iis": "Windows / IIS",
  serverless: "Sunucusuz",
  undecided: "Karar verilmedi",
};

export const complianceLabels: Record<string, string> = {
  "pci-dss": "PCI-DSS",
  iso27001: "ISO 27001",
  soc2: "SOC 2",
  kvkk: "KVKK",
  gdpr: "GDPR",
  bddk: "BDDK",
  hipaa: "HIPAA",
};

export const categoryLabels: Record<TechCategory, string> = {
  language: "Diller",
  scm: "Kaynak kontrol",
  ci: "CI",
  "quality-security": "Kalite & güvenlik",
  "build-package": "Derleme & paketleme",
  registry: "Artefakt / imaj deposu",
  cd: "Dağıtım (CD)",
  iac: "Altyapı kodu",
  observability: "Gözlemlenebilirlik",
  migration: "Taşıma araçları",
};

export const archetypeMeta: Record<Archetype, { label: string; color: string }> = {
  "minimal-change": { label: "Minimum değişiklik", color: "#94a3b8" },
  "cloud-native": { label: "Bulut-yerel", color: "#22d3ee" },
  "security-compliance": { label: "Güvenlik & uyumluluk", color: "#f59e0b" },
  "cost-optimized": { label: "Maliyet odaklı", color: "#4ade80" },
  modernization: { label: "Modernizasyon", color: "#c084fc" },
  "enterprise-platform": { label: "Kurumsal platform", color: "#f472b6" },
};

export const migrationStrategyLabels: Record<string, string> = {
  rehost: "Rehost (lift-and-shift)",
  replatform: "Replatform",
  refactor: "Refactor (yeniden yapılandırma)",
  relocate: "Relocate",
  repurchase: "Repurchase",
};

export const accessLabels = {
  open: "Açık erişim",
  "free-online": "Ücretsiz çevrim içi",
  proprietary: "Satın alınmalı",
} as const;

export const resourceTypeLabels: Record<string, string> = {
  book: "Kitap",
  framework: "Çerçeve",
  "reference-architecture": "Referans mimari",
  standard: "Standart",
  guide: "Rehber",
  "tool-doc": "Araç dokümanı",
  article: "Makale",
  "engineering-blog": "Mühendislik blogu",
  whitepaper: "Teknik rapor",
  ebook: "E-kitap",
  research: "Araştırma",
  methodology: "Metodoloji",
  pattern: "Desen",
};
