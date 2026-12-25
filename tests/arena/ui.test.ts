import { beforeEach, describe, expect, it, vi } from "vitest";
import { newTools, trackOf } from "@/components/game/levelInfo";
import { isPrebuilt } from "@/components/game/Prebuilt";
import { markCleared, markStars, parseStars, starCount } from "@/components/game/progress";
import { goalsOf } from "@/components/game/Stars";
import { tTr } from "@/i18n/core";
import type { GNode } from "@/lib/game/board";
import { LEVELS } from "@/lib/game/levels";
import type { LevelDef } from "@/lib/game/levels/types";
import { newRun, reduceRun, type Action, type Run } from "@/lib/game/run";
import { catalogOf, SCENARIOS } from "@/lib/game/scenario";

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
});
const CLEARED = "archoptima-game-cleared";
const STARS = "archoptima-game-stars";
const go = (run: Run, ...actions: Action[]) => actions.reduce((r, a) => reduceRun(r, a, tTr), run);

describe("yıldız kaydı", () => {
  it("en iyi koşu kalır: daha az ya da eşit yıldızlı koşu onu silmez", () => {
    markStars("weather-api", [true, true, false]);
    markStars("weather-api", [true, false, false]);
    markStars("weather-api", [true, false, true]);
    expect(store.get(STARS)).toBe('{"weather-api":"110"}');
    markStars("weather-api", [true, true, true]);
    markStars("pastebin", [true, false, false]);
    expect(JSON.parse(store.get(STARS)!)).toEqual({ "weather-api": "111", pastebin: "100" });
  });
  it("eski tamamlanma kaydına dokunmaz, yıldızsız sonucu yazmaz", () => {
    store.set(CLEARED, '["blog"]');
    markStars("weather-api", [false, false, false]);
    expect(store.has(STARS)).toBe(false);
    markStars("weather-api", [true, false, false]);
    expect(store.get(CLEARED)).toBe('["blog"]');
    markCleared("weather-api");
    expect(store.get(CLEARED)).toBe('["blog","weather-api"]');
  });
  it("bozuk kayıt oyunu durdurmaz", () => {
    for (const raw of ["", "null", "[]", "3", "{bozuk"]) expect(parseStars(raw), raw).toEqual({});
    expect(parseStars('{"a":"101","b":"12","c":5,"d":"1111"}')).toEqual({ a: [true, false, true] });
    expect(starCount([true, false, true])).toBe(2);
  });
});

describe("bölüm kartı", () => {
  it("her bölümün konusu var; sözleşmeli bölümünki kendi verisinden gelir", () => {
    const known = ["foundations", "messaging", "media", "data", "money", "infra", "location"];
    for (const s of SCENARIOS) expect(known, s.id).toContain(trackOf(s));
    for (const s of SCENARIOS) if (s.level) expect(trackOf(s), s.id).toBe(s.level.data.track);
  });
  it("bir araç yalnız ilk satıldığı bölümde yeni sayılır ve orada satılır", () => {
    const seen = new Set<string>();
    for (const s of SCENARIOS)
      for (const kind of newTools(s)) {
        expect(catalogOf(s), `${s.id} ${kind}`).toContain(kind);
        expect(seen.has(kind), `${s.id} ${kind}`).toBe(false);
        seen.add(kind);
      }
    expect(newTools(SCENARIOS.find((s) => s.id === "weather-api")!)).toContain("cdn");
  });
  it("hedefler yıldız sırasıyla yazar ve harcama sınırını söyler", () => {
    for (const level of Object.values(LEVELS)) {
      const goals = goalsOf(level, tTr);
      expect(goals, level.id).toHaveLength(3);
      expect(goals[1], level.id).toContain(`$${level.stars.spent} `);
      expect(goals[2], level.id).toBe(level.stars.third.text);
    }
  });
});

describe("ayar ve başlangıç tahtası", () => {
  const start = () => go(newRun(1), { type: "start", scenario: "weather-api" });
  it("ayar, parçası tahtadayken ve yalnız kurarken değişir", () => {
    const run = start();
    expect(run.dial).toBe("10s");
    expect(go(run, { type: "dial", option: "60s" }).dial).toBe("10s");
    const withCdn = go(run, { type: "place", kind: "cdn" }, { type: "dial", option: "60s" });
    expect(withCdn.dial).toBe("60s");
    expect(go(withCdn, { type: "dial", option: "yok" }).dial).toBe("60s");
    expect(go({ ...withCdn, phase: "cards" }, { type: "dial", option: "1h" }).dial).toBe("60s");
  });
  it("yalnız baştan verilen parça işaretlenir; satın alınan ve kartla gelen işaretlenmez", () => {
    const run = start();
    const node = (over: Partial<GNode>): GNode => ({ id: "go-1", kind: "go", at: [3, 2], boughtWave: 0, paid: 0, ...over });
    expect(isPrebuilt(run, node({}))).toBe(false); // bu bölümde başlangıç tahtası yok
    const level = LEVELS["weather-api"];
    const before = level.data.prebuilt;
    (level as { data: LevelDef["data"] }).data.prebuilt = { go: 1 };
    try {
      expect(isPrebuilt(run, node({}))).toBe(true);
      expect(isPrebuilt(run, node({ paid: 45 }))).toBe(false);
      expect(isPrebuilt(run, node({ boughtWave: 1 }))).toBe(false);
      expect(isPrebuilt(run, node({ id: "sqlite-1", kind: "sqlite" }))).toBe(false);
    } finally {
      level.data.prebuilt = before;
    }
  });
});
