import type { Catalog, Profile, ProfileInput } from "../schema";
import { resolveRef } from "./recommend";
import { matches, profileTags } from "./tags";
import type { ResolvedRef } from "./types";

export type TechSuggestion = {
  techId: string;
  reasons: { ruleId: string; text: string; refs: ResolvedRef[] }[];
};

export type SuggestionResult = {
  /** Öneriler, kullanıcı en az bir dil ve bir kaynak kontrol sistemi seçince açılır. */
  ready: boolean;
  missing: ("language" | "scm")[];
  byTech: Map<string, TechSuggestion>;
};

/** Form girdisini (eksik alanlar olabilir) etiket hesaplamaya yetecek bir profile çevirir. */
export function looseProfile(input: ProfileInput): Profile {
  const c = input.constraints ?? {};
  return {
    name: input.name ?? "",
    technologies: input.technologies ?? [],
    current: { hosting: input.current?.hosting ?? [] },
    target: {
      hosting: input.target?.hosting ?? [],
      runtime: input.target?.runtime ?? "undecided",
      mode: input.target?.mode ?? "unknown",
    },
    existing: { cluster: input.existing?.cluster ?? "unknown" },
    environments: input.environments ?? [],
    design: { traits: input.design?.traits ?? [], scale: input.design?.scale ?? "unknown" },
    constraints: {
      compliance: c.compliance ?? [],
      teamSize: c.teamSize ?? "medium",
      availability: c.availability ?? "standard",
      budget: c.budget ?? "medium",
      releaseFrequency: c.releaseFrequency ?? "weekly",
    },
  };
}

/**
 * Seçilen dil, kaynak kontrol, hedef ve kısıtlara göre katalogdaki öneri
 * kurallarını çalıştırır; her araç için gerekçeleri ve kaynakları toplar.
 */
export function suggestTechnologies(profile: Profile, catalog: Catalog): SuggestionResult {
  const chosen = profile.technologies.map((id) => catalog.technologies[id]).filter(Boolean);
  const missing: SuggestionResult["missing"] = [];
  if (!chosen.some((t) => t.category === "language")) missing.push("language");
  if (!chosen.some((t) => t.category === "scm")) missing.push("scm");
  const byTech = new Map<string, TechSuggestion>();
  if (missing.length) return { ready: false, missing, byTech };

  const tags = profileTags(profile, catalog);
  for (const rule of catalog.techRules) {
    if (!matches(rule.when, tags)) continue;
    if (rule.unless.some((u) => tags.has(u))) continue;
    const refs = rule.refs.map((r) => resolveRef(catalog, r));
    for (const id of rule.recommend) {
      const s = byTech.get(id) ?? { techId: id, reasons: [] };
      s.reasons.push({ ruleId: rule.id, text: rule.reason, refs });
      byTech.set(id, s);
    }
  }
  return { ready: true, missing, byTech };
}
