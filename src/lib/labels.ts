import { mAll } from "../i18n/core";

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
