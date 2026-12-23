/**
 * Uyumluluk denetimi: birlikte çalışmayan seçimler (error) ve doğrulama isteyen seçimler (warning).
 *
 * İki kaynak:
 *   1. catalog/compatibility.yaml — kaynağa dayanan çapraz kurallar (ör. .NET Framework ↔ Linux).
 *   2. Araçların `runtimes` / `hosting` kısıtları — ör. Helm yalnız Kubernetes/OpenShift,
 *      CloudFormation yalnız AWS. Bunlar her araç için otomatik kural olur.
 *
 * Formda bir seçeneğin işaretlenmesi yeni bir error doğuracaksa `previewOption` bunu söyler;
 * seçenek kapatılır ve nedeni gösterilir. Seçili bir seçenek asla kapatılmaz (kaldırılabilmeli).
 */
import { tOf } from "../../i18n/core";
import { hostingLabels, runtimeLabels } from "../labels";
import type { Catalog, Hosting, Profile, Runtime } from "../schema";
import { resolveRef } from "./recommend";
import { matches, profileTags } from "./tags";
import type { ResolvedRef } from "./types";

export type CompatIssue = {
  id: string;
  severity: "error" | "warning";
  title: string;
  why: string;
  fix?: string;
  refs: ResolvedRef[];
  /** Çelişkiye katılan form seçenekleri (tech:…, target:…, runtime:…). */
  subjects: string[];
  /** Kuralın kaynağı: katalog kuralı ya da aracın hedef kısıtı. */
  source: "rule" | "tool-constraint" | "question";
  /** Kural kimliği (ayrıntı için). */
  rule: string;
};

export type OptionKey = string;

const OPTION = /^(tech|target|current|runtime):/;

function ruleIssues(profile: Profile, catalog: Catalog, tags: Set<string>): CompatIssue[] {
  const out: CompatIssue[] = [];
  for (const r of catalog.compat) {
    if (!matches(r.when, tags)) continue;
    const subjects = r.when.filter((w) => !w.startsWith("!") && OPTION.test(w) && w !== "target:cloud" && w !== "target:onprem");
    if (r.when.includes("target:linux-only")) subjects.push(...profile.target.hosting.map((h) => `target:${h}`));
    out.push({
      id: r.id,
      severity: r.severity,
      title: r.title,
      why: r.why,
      fix: r.fix,
      refs: r.refs.map((x) => resolveRef(catalog, x)),
      subjects,
      source: "rule",
      rule: `${r.id}: ${r.when.join(" & ")}`,
    });
  }
  return out;
}

function toolIssues(profile: Profile, catalog: Catalog): CompatIssue[] {
  const t = tOf(catalog);
  const out: CompatIssue[] = [];
  const rt = profile.target.runtime;
  const hosting = profile.target.hosting;
  for (const id of profile.technologies) {
    const tool = catalog.technologies[id];
    if (!tool) continue;
    const name = tool.name;
    const refs = tool.docs.slice(0, 2).map((d) => resolveRef(catalog, { resource: d, why: t("{name} belgeleri: desteklenen hedefler.", { name }) }));
    if (tool.runtimes.length && rt !== "undecided" && !tool.runtimes.includes(rt)) {
      const where = tool.runtimes.map((r) => t(runtimeLabels[r as Runtime] ?? r)).join(" / ");
      const target = t(runtimeLabels[rt]);
      const k8s = tool.runtimes.every((r) => r === "kubernetes" || r === "openshift");
      out.push({
        id: `tool-runtime-${tool.id}`,
        severity: "error",
        title: t("{name} “{target}” hedefinde kullanılamaz", { name, target }),
        why: k8s
          ? t("{name} bir Kubernetes kümesine kurar veya kümede çalışır; hedef çalışma ortamı {target} olduğunda dağıtılacak bir küme yoktur.", { name, target })
          : t("{name} yalnızca {where} hedeflerinde çalışır.", { name, where }),
        fix: t("Çalışma ortamını {where} yapın ya da {name} yerine bu hedefe uygun bir araç seçin (öneri motoru uygun aracı kendisi önerir).", { where, name }),
        refs,
        subjects: [`tech:${tool.id}`, `runtime:${rt}`],
        source: "tool-constraint",
        rule: `${tool.id}.runtimes = [${tool.runtimes.join(", ")}]`,
      });
    }
    if (tool.hosting.length && hosting.length && !tool.hosting.some((h) => hosting.includes(h as Hosting))) {
      const where = tool.hosting.map((h) => t(hostingLabels[h as Hosting] ?? h)).join(" / ");
      out.push({
        id: `tool-hosting-${tool.id}`,
        severity: "error",
        title: t("{name} seçilen hedeflerde kullanılamaz", { name }),
        why: t("{name} yalnızca {where} üzerinde kaynak kurar veya çalışır; hedef barındırmada {where} yok.", { name, where }),
        fix: t("Hedefe {where} ekleyin ya da {name} yerine hedefinize uygun bir araç seçin.", { where, name }),
        refs,
        subjects: [`tech:${tool.id}`, ...hosting.map((h) => `target:${h}`)],
        source: "tool-constraint",
        rule: `${tool.id}.hosting = [${tool.hosting.join(", ")}]`,
      });
    }
  }
  return out;
}

export function checkCompat(profile: Profile, catalog: Catalog): CompatIssue[] {
  const t = tOf(catalog);
  const tags = profileTags(profile, catalog);
  const out = [...ruleIssues(profile, catalog, tags), ...toolIssues(profile, catalog)];
  if (tags.has("target:cloud") && tags.has("target:onprem") && profile.target.mode === "unknown")
    out.push({
      id: "target-mode-unknown",
      severity: "warning",
      title: t("Bulut ve şirket içi hedefler birlikte seçildi"),
      why: t("Bunların alternatif mi (biri seçilecek), hibrit mi (birlikte) olduğu bilinmiyor; öneri ilk seçilen hedefe göre etiketlenir."),
      fix: t("“Birden fazla hedef ne anlama geliyor?” sorusunu yanıtlayın."),
      refs: [],
      subjects: profile.target.hosting.map((h) => `target:${h}`),
      source: "question",
      rule: "target:cloud & target:onprem & target.mode = unknown",
    });
  // Önce hatalar.
  return out.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "error" ? -1 : 1));
}

/** Seçeneği açınca oluşacak profil. Zaten açıksa aynı profil döner. */
export function withOption(profile: Profile, key: OptionKey): Profile {
  const [kind, val] = [key.slice(0, key.indexOf(":")), key.slice(key.indexOf(":") + 1)];
  switch (kind) {
    case "tech":
      return profile.technologies.includes(val) ? profile : { ...profile, technologies: [...profile.technologies, val] };
    case "target":
      return profile.target.hosting.includes(val as Hosting)
        ? profile
        : { ...profile, target: { ...profile.target, hosting: [...profile.target.hosting, val as Hosting] } };
    case "current":
      return profile.current.hosting.includes(val as Hosting)
        ? profile
        : { ...profile, current: { hosting: [...profile.current.hosting, val as Hosting] } };
    case "runtime":
      return { ...profile, target: { ...profile.target, runtime: val as Runtime } };
    default:
      return profile;
  }
}

export type OptionVerdict = {
  /** Bu seçenek açılırsa doğacak yeni hatalar: seçenek kapatılır. */
  blocks: CompatIssue[];
  /** Açılırsa doğacak yeni uyarılar: seçilebilir, işaretlenir. */
  warns: CompatIssue[];
  /** Seçenek zaten açık ve mevcut bir sorunun parçası. */
  involved: CompatIssue[];
};

/**
 * Formdaki her seçenek için karar: açılırsa ne olur? Mevcut sorunlar sayılmaz; yalnız
 * seçeneğin getireceği yeni sorunlar. Çalışma ortamı tek seçimli olduğundan, başka bir
 * ortama geçmek mevcut hatayı kaldırabilir; bu durumda o seçenek kapatılmaz.
 */
export function previewOptions(profile: Profile, catalog: Catalog, keys: OptionKey[]): Map<OptionKey, OptionVerdict> {
  const current = checkCompat(profile, catalog);
  const have = new Set(current.map((i) => i.id));
  const out = new Map<OptionKey, OptionVerdict>();
  for (const key of keys) {
    const next = withOption(profile, key);
    const involved = current.filter((i) => i.subjects.includes(key));
    if (next === profile) {
      out.set(key, { blocks: [], warns: [], involved });
      continue;
    }
    const fresh = checkCompat(next, catalog).filter((i) => !have.has(i.id));
    out.set(key, {
      blocks: fresh.filter((i) => i.severity === "error"),
      warns: fresh.filter((i) => i.severity === "warning"),
      involved,
    });
  }
  return out;
}
