import type { ComponentKind } from "@/lib/game/components";
import { usesOf } from "@/lib/game/levels/links";
import type { LevelDef, Track } from "@/lib/game/levels/types";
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

/** Bölümün yük modeli önbellek isabetini okuyor mu? Okumayan bölümde Redis sayaç, kilit ya da sıralı liste tutar. */
export function readsHit({ data, dial }: Pick<LevelDef, "data" | "dial">): boolean {
  let read = false;
  data.waves.forEach(({ event }, i) => {
    for (const count of [0, 1])
      data.model({
        wave: i + 1, event, U: 1, B: 0, P: 1, RAW: 1, r: 0.5, w: 0.5, edge: 0, dial: dial?.initial ?? "",
        get hit() {
          read = true;
          return 0;
        },
        n: () => count, x: () => 0, job: (perSecond) => perSecond, card: () => false,
      });
  });
  return read;
}
/** Ekranda yazan önbellek isabeti. İsabetin hiçbir şeyi değiştirmediği bölümde 0: orada yüzde yazılmaz. */
export const shownHit = (s: Scenario, hit = s.cacheHit) => (s.level && !readsHit(s.level) ? 0 : hit);

/** Okuma ve yazma payı bu bölümde bir şey söylüyor mu? Veritabanı olmayan bölümde (kod değişikliklerinin geçtiği hat) pay yazılmaz. */
export const splitsReads = (level?: LevelDef) => !level || usesOf(level).db;

/** Ekranda tam sayı yazılan hız. Önce motorun bir ondalığına yuvarlanır; yoksa 57,5 bir yerde 58, 57,4999… olan yerde 57 yazar. */
export const wholeRate = (perSecond: number) => Math.round(Number(perSecond.toFixed(1)));
