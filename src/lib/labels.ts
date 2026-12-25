import { mAll } from "../i18n/core";
import type { Archetype, Hosting, Runtime, TechCategory } from "./schema";

export const hostingLabels: Record<Hosting, string> = mAll({
  aws: "AWS",
  azure: "Azure",
  gcp: "Google Cloud",
  "onprem-linux": "On-prem Linux",
  "onprem-rhel": "On-prem Red Hat (RHEL)",
  "onprem-windows": "On-prem Windows Server",
});

export const runtimeLabels: Record<Runtime, string> = mAll({
  kubernetes: "Kubernetes",
  openshift: "OpenShift",
  "managed-containers": "Yönetilen konteyner",
  "vm-linux": "Linux sunucu / VM",
  "windows-iis": "Windows / IIS",
  serverless: "Sunucusuz",
  undecided: "Karar verilmedi",
});

export const complianceLabels: Record<string, string> = {
  "pci-dss": "PCI-DSS",
  iso27001: "ISO 27001",
  soc2: "SOC 2",
  kvkk: "KVKK",
  gdpr: "GDPR",
  bddk: "BDDK",
  hipaa: "HIPAA",
};

export const categoryLabels: Record<TechCategory, string> = mAll({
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
});

export const archetypeMeta: Record<Archetype, { label: string; color: string }> = mAll({
  "minimal-change": { label: "Minimum değişiklik", color: "#8a7d70" },
  "cloud-native": { label: "Bulut-yerel", color: "#4f7a8a" },
  "security-compliance": { label: "Güvenlik & uyumluluk", color: "#c0623f" },
  "cost-optimized": { label: "Maliyet odaklı", color: "#5f7f52" },
  modernization: { label: "Modernizasyon", color: "#7f6a9a" },
  "enterprise-platform": { label: "Kurumsal platform", color: "#b9832b" },
});

export const migrationStrategyLabels: Record<string, string> = mAll({
  rehost: "Rehost (lift-and-shift)",
  replatform: "Replatform",
  refactor: "Refactor (yeniden yapılandırma)",
  relocate: "Relocate",
  repurchase: "Repurchase",
});

export const accessLabels = mAll({
  open: "Açık erişim",
  "free-online": "Ücretsiz çevrim içi",
  proprietary: "Satın alınmalı",
} as const);

export const resourceTypeLabels: Record<string, string> = mAll({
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
});

/** Uygulamanın iş yükü özellikleri (sistem tasarımı soruları). */
export const designTraitLabels: Record<import("./schema").DesignTrait, { label: string; hint: string }> = mAll({
  "async-jobs": { label: "Arka plan işleri", hint: "E-posta, rapor, dosya işleme gibi isteği bekletmemesi gereken uzun işler." },
  "read-heavy": { label: "Okuma ağırlıklı", hint: "Okuma, yazmadan çok daha fazla (katalog, içerik, profil sayfaları)." },
  "high-write": { label: "Yoğun yazma / büyük veri", hint: "Saniyede çok sayıda yazma ya da tek sunucuya sığmayacak veri hacmi." },
  realtime: { label: "Anlık iletişim", hint: "Sohbet, canlı bildirim, anlık güncellenen ekranlar." },
  spiky: { label: "Ani trafik dalgalanması", hint: "Kampanya, etkinlik ya da gün içi tepe saatlerde trafik birkaç katına çıkıyor." },
  global: { label: "Dünya geneli kullanıcı", hint: "Kullanıcılar farklı kıtalarda; gecikme önemli." },
  "large-files": { label: "Büyük dosya / medya", hint: "Kullanıcılar dosya, görsel ya da video yüklüyor ve indiriyor." },
  search: { label: "Tam metin arama", hint: "Ürün, içerik ya da kayıtlar içinde serbest metinle arama." },
  "event-stream": { label: "Olay akışı / analitik", hint: "Servisler arası olaylar, olay kaydı, analitik veri hattı." },
  "public-api": { label: "Dışa açık API", hint: "Üçüncü tarafların ya da müşterilerin doğrudan çağırdığı API." },
});

export const designScaleLabels: Record<import("./schema").Profile["design"]["scale"], string> = mAll({
  small: "Küçük (binlerce kullanıcı)",
  medium: "Orta (yüz binlerce)",
  large: "Büyük (milyonlarca)",
  unknown: "Bilmiyorum",
});

/** Kütüphane kategorileri: `resources/*.yaml` içindeki `category`; Obsidian'daki klasör adları da budur. */
export const resourceCategoryLabels: Record<string, string> = mAll({
  books: "Kitaplar",
  frameworks: "Çerçeveler & rehberler",
  security: "Güvenlik & tedarik zinciri",
  delivery: "Teslimat & araç dokümanları",
  "vendor-docs": "Ticari araç dokümanları",
  "engineering-blogs": "Mühendislik blogları",
  "system-design": "Sistem tasarımı",
  "cloud-native": "Kubernetes & konteyner",
  "web-data": "Web, API & veri",
  obsidian: "Obsidian'dan eklenenler",
});
