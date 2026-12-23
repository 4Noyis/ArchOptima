/**
 * Sistem tasarımı (backend) önerileri: profilin iş yükü özelliklerine göre yapı taşları.
 * Teslimat hattı motorundan bağımsızdır; aynı profil etiketlerini okur.
 */
import { mAll } from "../../i18n/core";
import type { Catalog, DesignBlock, Profile } from "../schema";
import { resolveRef } from "./recommend";
import { matches, profileTags } from "./tags";
import type { ResolvedRef } from "./types";

export type DesignPick = {
  block: DesignBlock;
  /** Eşleşen kuralların nedenleri. */
  reasons: { why: string; when: string }[];
  refs: ResolvedRef[];
  seenAt: (DesignBlock["seenAt"][number] & { ref: ResolvedRef })[];
};

export type DesignResult = {
  picks: DesignPick[];
  /** Hiç iş yükü özelliği seçilmediyse öneriler eksik kalır; kullanıcıya sorulur. */
  needsTraits: boolean;
};

export const TIER_ORDER = ["edge", "entry", "app", "data", "async"] as const;
export const tierLabels: Record<DesignBlock["tier"], string> = mAll({
  edge: "İstemci kenarı",
  entry: "Giriş",
  app: "Uygulama",
  data: "Veri",
  async: "Asenkron",
});

export function recommendDesign(profile: Profile, catalog: Catalog): DesignResult {
  const tags = profileTags(profile, catalog);
  const picks: DesignPick[] = [];
  for (const block of catalog.design) {
    const reasons = block.rules
      .filter((r) => matches(r.when, tags))
      .map((r) => ({ why: r.why, when: Array.isArray(r.when) ? r.when.join(" & ") : r.when }));
    if (!reasons.length) continue;
    picks.push({
      block,
      reasons,
      refs: block.refs.map((r) => resolveRef(catalog, r)),
      seenAt: block.seenAt.map((s) => ({ ...s, ref: resolveRef(catalog, { resource: s.resource, why: `${s.company} (${s.year}): ${s.note}` }) })),
    });
  }
  picks.sort((a, b) => TIER_ORDER.indexOf(a.block.tier) - TIER_ORDER.indexOf(b.block.tier));
  return { picks, needsTraits: !(profile.design?.traits.length ?? 0) };
}
