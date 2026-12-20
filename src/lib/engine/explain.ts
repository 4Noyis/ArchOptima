/**
 * Koşullu metinlerin çözülmesi ve kural etiketlerinin kullanıcı diline çevrilmesi.
 * Amaç: her iddia bir kullanıcı girdisine ya da etiketli bir varsayıma izlenebilsin.
 */
import { complianceLabels, hostingLabels, runtimeLabels } from "../labels";
import type { Catalog, ConditionalText, Profile, TextVariant } from "../schema";
import { matches } from "./tags";

export type TextVars = Partial<Record<"artifact" | "envs" | "env" | "runtime", string>>;

export const fillVars = (text: string, vars: TextVars) =>
  text.replace(/\{(artifact|envs|env|runtime)\}/g, (m, k: keyof TextVars) => vars[k] ?? m).trim();

const variantOk = (v: TextVariant, tags: Set<string>) => typeof v === "string" || matches(v.when, tags);
const variantText = (v: TextVariant) => (typeof v === "string" ? v : v.text);

/** Tek metin: koşulu sağlayan ilk seçenek. */
export function resolveText(t: ConditionalText, tags: Set<string>, vars: TextVars = {}): string {
  if (typeof t === "string") return fillVars(t, vars);
  const hit = t.find((v) => variantOk(v, tags)) ?? t[t.length - 1];
  return fillVars(variantText(hit), vars);
}

/** Liste: koşulu sağlayan tüm seçenekler. */
export const resolveList = (list: TextVariant[], tags: Set<string>, vars: TextVars = {}) =>
  list.filter((v) => variantOk(v, tags)).map((v) => fillVars(variantText(v), vars));

/* ------------------------------------------------------------------ */
/* Etiket → kullanıcı dili                                              */
/* ------------------------------------------------------------------ */

const SLOT_LABEL: Record<string, string> = {
  scm: "kaynak kontrol",
  ci: "CI",
  "quality-gate": "kalite kapısı",
  "secrets-scan": "sır taraması",
  sast: "SAST",
  sca: "bağımlılık taraması (SCA)",
  "container-build": "imaj derleme",
  package: "paketleme",
  "image-scan": "imaj taraması",
  sbom: "SBOM",
  sign: "imzalama",
  "artifact-registry": "artefakt deposu",
  iac: "altyapı kodu",
  "gitops-update": "ortam deposu güncelleme",
  "gitops-sync": "GitOps",
  deploy: "dağıtım aracı",
  dast: "DAST",
  "progressive-delivery": "kademeli dağıtım",
  "runtime-security": "çalışma zamanı güvenliği",
  observability: "gözlemlenebilirlik",
  migration: "taşıma aracı",
};

const SIMPLE: Record<string, string> = {
  "team:small": "Ekip: küçük",
  "team:medium": "Ekip: orta",
  "team:large": "Ekip: büyük (çok ekip)",
  "availability:standard": "Erişilebilirlik: standart",
  "availability:high": "Erişilebilirlik: yüksek",
  "availability:mission-critical": "Erişilebilirlik: kritik",
  "budget:low": "Bütçe: düşük",
  "budget:medium": "Bütçe: orta",
  "budget:high": "Bütçe: yüksek",
  "release:monthly": "Sürüm: aylık",
  "release:weekly": "Sürüm: haftalık",
  "release:daily": "Sürüm: günlük",
  "release:on-demand": "Sürüm: isteğe bağlı",
  migrating: "Taşıma var (mevcut ≠ hedef)",
  "envs:many": "4 veya daha fazla ortam",
  "compliance:any": "Uyumluluk gereksinimi var",
  "target:cloud": "Hedef: bulut",
  "target:onprem": "Hedef: şirket içi",
  "current:cloud": "Mevcut: bulut",
  "current:onprem": "Mevcut: şirket içi",
  "cluster:yes": "Mevcut küme: var",
  "cluster:no": "Mevcut küme: yok",
  "cluster:unknown": "Mevcut küme: bilinmiyor",
  "targets:multiple": "Birden fazla hedef seçili",
  "artifact:image": "Artefakt: konteyner imajı",
  "artifact:package": "Artefakt: paket (konteyner yok)",
};

/** Bir kural etiketini, kullanıcının hangi seçiminden geldiğini söyleyen cümleye çevirir. */
export function describeTag(tag: string, catalog: Catalog, profile: Profile): string {
  if (tag.startsWith("!")) {
    const inner = tag.slice(1);
    const [k, v] = inner.split(":");
    if (k === "compliance" && v === "any") return "Uyumluluk gereksinimi yok";
    if (k === "envs") return "3 veya daha az ortam";
    return `Değil: ${describeTag(inner, catalog, profile)}`;
  }
  if (SIMPLE[tag]) return SIMPLE[tag];
  const i = tag.indexOf(":");
  const k = i < 0 ? tag : tag.slice(0, i);
  const v = i < 0 ? "" : tag.slice(i + 1);
  const owned = profile.technologies.map((id) => catalog.technologies[id]).filter(Boolean);
  const names = (pred: (t: (typeof owned)[number]) => boolean) => owned.filter(pred).map((t) => t.name).join(", ");

  switch (k) {
    case "tech":
      return `Seçili araç: ${catalog.technologies[v]?.name ?? v}`;
    case "has":
      return `Mevcut ${SLOT_LABEL[v] ?? v} aracı: ${names((t) => t.slots.includes(v as never)) || "—"}`;
    case "can":
      return `${SLOT_LABEL[v] ?? v} yapabilen araç (yapılandırma doğrulanmalı): ${names((t) => t.slots.includes(v as never)) || "—"}`;
    case "target":
      return `Hedef barındırma: ${hostingLabels[v as never] ?? v}`;
    case "current":
      return `Mevcut barındırma: ${hostingLabels[v as never] ?? v}`;
    case "runtime":
      return `Hedef çalışma ortamı: ${runtimeLabels[v as never] ?? v}`;
    case "resolved":
      return `Önerinin çalışma ortamı: ${runtimeLabels[v as never] ?? v}`;
    case "compliance":
      return `Uyumluluk: ${complianceLabels[v] ?? v}`;
  }
  // Teknoloji etiketi (ör. lang:go, gitops, windows-only): hangi seçili araçtan geldiği.
  const from = names((t) => t.tags.includes(tag));
  if (from) return `Seçili araç: ${from}`;
  const any = Object.values(catalog.technologies)
    .filter((t) => t.tags.includes(tag))
    .map((t) => t.name);
  if (any.length) return `Şu araçlardan biri: ${any.slice(0, 4).join(", ")}${any.length > 4 ? "…" : ""}`;
  return tag;
}

/** "a | b | c" gereklilik grubunu okunur cümleye çevirir (aynı başlıklı seçenekler birleştirilir). */
export function describeAnyOf(group: string[], catalog: Catalog, profile: Profile): string {
  const byHead = new Map<string, string[]>();
  for (const t of group) {
    const d = describeTag(t, catalog, profile);
    const i = d.indexOf(": ");
    const head = i < 0 ? "" : d.slice(0, i);
    const val = i < 0 ? d : d.slice(i + 2);
    const list = byHead.get(head) ?? [];
    for (const x of val.replace(/…$/, "").split(", ")) if (!list.includes(x)) list.push(x);
    byHead.set(head, list);
  }
  const or = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} veya ${xs.at(-1)}` : xs[0]);
  const parts = [...byHead].map(([head, vals]) => (head ? `${head.toLowerCase()} ${or(vals)}` : or(vals)));
  return `Gerekli: ${parts.join(" ya da ")}.`;
}

/** Bir sinyalin hangi girdilerle tetiklendiği. */
export function describeExpr(expr: string | string[], catalog: Catalog, profile: Profile): string[] {
  return (Array.isArray(expr) ? expr : [expr]).map((t) => describeTag(t, catalog, profile));
}
