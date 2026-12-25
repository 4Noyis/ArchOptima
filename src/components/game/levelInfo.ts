import type { ComponentKind } from "@/lib/game/components";
import type { Track } from "@/lib/game/levels/types";
import { SCENARIOS, TUTORIAL, type Scenario } from "@/lib/game/scenario";

/** Bölüm sözleşmesiyle yazılmamış senaryoların konusu (docs/arena/README.md). */
const CLASSIC_TRACK: Record<string, Track> = {
  blog: "foundations", pastebin: "foundations", "url-shortener": "foundations", "global-launch": "foundations",
  chat: "messaging", "news-feed": "messaging",
  "photo-meta": "media",
  telemetry: "data", leaderboard: "data", autocomplete: "data",
  ticketing: "money", "flash-sale": "money", ledger: "money",
};
export const trackOf = (s: Scenario): Track => s.level?.data.track ?? CLASSIC_TRACK[s.id] ?? "foundations";

/** Oynama sırasına göre her dükkâna ilk kez giren araçlar. Ortak kataloğu kullanan eski senaryolar sayılmaz. */
const FIRST_SOLD: ReadonlyMap<string, readonly ComponentKind[]> = (() => {
  const seen = new Set<ComponentKind>(TUTORIAL.catalog);
  return new Map(
    SCENARIOS.map((s) => {
      const fresh = (s.catalog ?? []).filter((k) => !seen.has(k));
      fresh.forEach((k) => seen.add(k));
      return [s.id, fresh] as const;
    }),
  );
})();
export const newTools = (s: Scenario) => FIRST_SOLD.get(s.id) ?? [];
