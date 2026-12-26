import { describe, expect, it } from "vitest";
import { wholeRate } from "@/components/game/levelInfo";
import type { ComponentKind } from "@/lib/game/components";
import type { Build, RunFacts } from "@/lib/game/levels/types";
import { level as built } from "@/lib/game/levels/leaderboard";
import { boardOf, checkLevel, designOf, finalBuild, forecastOf, playRun, SEEDS, simulateOf } from "./kit";

checkLevel(built);

/** Beklenen sayılar elle hesaplandı: docs/arena/levels/14-leaderboard.md → "Load model". */
const level = built!;
const id = level.id;
const { run } = designOf(id);
const FULL = finalBuild(id, run);
/** Yarı final tahtası: tek sıralı küme. */
const SEMI = finalBuild(id, run.slice(0, 4));
type Setup = Parameters<typeof forecastOf>[3];
const at = (wave: number, build: Build = FULL, setup: Setup = {}) => forecastOf(id, boardOf(id, build), wave, setup);
/** Çalışan sıralı kümenin yükü, işlem/sn. Yarı finalde ilk küme düşer, işini yedeği yapar. */
const ops = (wave: number, build?: Build, setup?: Setup) => at(wave, build, setup).loads[wave === 4 ? "zset-replica-1" : "zset-1"].load;

describe("Skor Tablosu: yük", () => {
  it("sıralı küme yokken her sıra sorusu veritabanına 5 okuma ekler", () => {
    // 1. dalga: 15 istek, kampanya yüzünden 6,75 okuma + 8,25 yazma; önbellek yok
    const f = at(1, { go: 1, postgres: 1 });
    expect(f.dbReads).toBeCloseTo(6.8 * 6, 0);
    expect(f.loads["postgres-1"].util).toBeCloseTo((6.75 * 6) / 65 + 8.25 / 40, 5);
    expect(at(1, { go: 1, postgres: 1, zset: 1 }).loads["postgres-1"].util).toBeCloseTo(6.75 / 65 + 8.25 / 40, 5);
  });
  it("Kafka veritabanı yazmalarını yarıya indirir ve bütün puanları taşır", () => {
    // 3. dalga: 52,9 istek, yazma 21,16
    const util = (kafka: number) => at(3, { ...FULL, redis: 0, kafka }).loads["postgres-1"].util;
    expect(util(0) - util(1)).toBeCloseTo((21.16 * 0.5) / 40, 5);
    expect(at(3).loads["kafka-1"].load).toBe(21.2);
  });
  it("Redis bütün okumaları, HAProxy bütün istekleri görür", () => {
    expect([at(5).loads["redis-1"].load, at(5).loads["haproxy-1"].load]).toEqual([60, 100]);
  });
  it("finalde sıralı küme %50 daha çok çalışır", () => {
    expect(ops(4, SEMI)).toBe(74.4);
    expect(ops(5, SEMI)).toBe(150);
    expect(level.story.checkpoints?.[0].intro[0].text).toContain("%50 artacak");
  });
});

describe("Skor Tablosu: ayar", () => {
  it("tek küme varken üç seçenek aynıdır", () => {
    for (const dial of ["one", "hash", "range"]) expect([2, 3, 4].map((w) => ops(w, SEMI, { dial })), dial).toEqual([33, 52.9, 74.4]);
  });
  it("finalde iki küme: bölünmezse 150, karma ile 165, puan aralığı ile 75 işlem/sn", () => {
    expect(["one", "hash", "range"].map((dial) => ops(5, FULL, { dial }))).toEqual([150, 165, 75]);
  });
  it("oyun bölünmemiş kümeyle başlar; final o ayarla bütün tohumlarda kaybedilir", () => {
    expect(level.dial?.initial).toBe("one");
    for (const dial of ["one", "hash"]) for (const seed of SEEDS) expect(simulateOf(id, boardOf(id, FULL), 5, seed, { dial }).survived, `${dial} ${seed}`).toBe(false);
  });
  it("karma ile üç küme finali taşır", () => expect(ops(5, { ...FULL, zset: 3 }, { dial: "hash" })).toBe(110));
});

describe("Skor Tablosu: kurallar", () => {
  const broken = (gone: ComponentKind) => [1, 2, 3, 4, 5].map((w) => at(w, { ...FULL, [gone]: 0 }).broken);
  it("puan kaydı 3. ve 4. dalgada, yedek 4. dalgada aranır", () => {
    expect(broken("kafka")).toEqual([[], [], [0], [1], []]);
    expect(broken("zset-replica")).toEqual([[], [], [], [1], []]);
    expect(level.rules.map((r) => r.damage)).toEqual(["wrong", "down"]);
  });
  it("yarı finalde ekranda düşen küme, yedeği varsa yükü taşımayı sürdürür", () => {
    expect(level.data.waves[3].struck).toEqual({ zset: "zset-replica" });
    const f = at(4, SEMI);
    expect([f.errors, f.loads["zset-1"].down, f.loads["zset-replica-1"].load]).toEqual([0, true, 74.4]);
  });
});

describe("Skor Tablosu: kartlar ve yıldızlar", () => {
  it("\"İlk 10 bellekte\" sıralı kümeden okumaları %40 azaltır", () => {
    expect(ops(4, SEMI, { cards: ["top10"] })).toBeCloseTo(29.76 + 44.64 * 0.6, 1);
    // Tek küme finali kartla geçer: (40 + 36) × 1,5
    expect(ops(5, SEMI, { cards: ["top10"], dial: "one" })).toBe(114);
  });
  it("\"Sezon arşivi\" yalnız veritabanı okumalarını %20 azaltır", () => {
    const [plain, card] = [at(3), at(3, FULL, { cards: ["archive"] })];
    expect(card.dbReads / plain.dbReads).toBeCloseTo(0.8, 1);
    expect(card.dbWrites).toBe(plain.dbWrites);
    expect(plain.loads["postgres-1"].util - card.loads["postgres-1"].util).toBeCloseTo((52.9 * 0.6 * 0.4 * 0.2) / 65, 5);
  });
  it("üçüncü yıldız: örnek kurulum %40'ı aşar, ilk 10 kartı 4. dalgadan önce alınırsa aşmaz", () => {
    const third = (history: RunFacts["history"]) => level.stars.third.ok({ spent: 0, history, rightAnswers: 0, cards: [], dial: "", n: () => 0 });
    const star = (cards: string[], seed: number) => third(run.map((_, i) => simulateOf(id, boardOf(id, finalBuild(id, run.slice(0, i + 1))), i + 1, seed, i < 3 ? {} : { cards })));
    expect(SEEDS.map((s) => star([], s))).not.toContain(true);
    expect(SEEDS.map((s) => star(["top10"], s))).not.toContain(false);
    const fake = (part: string, util: number) => third([{ ...at(5), loads: { [part]: { ...at(5).loads["zset-1"], util }, "go-1": { ...at(5).loads["go-1"], util: 0.9 } } }]);
    expect([fake("zset-1", 0.4), fake("zset-1", 0.41), fake("zset-replica-1", 0.41)]).toEqual([true, false, false]);
    expect(level.stars.third.text).toContain("%40");
  });
  it("ikinci yıldızın sınırı örnek kurulumun $20 üstünde", () => expect(level.stars.spent - playRun(id, run).at(-1)!.run.spent).toBe(20));
});

it("Skor Tablosu: giriş, son dalganın sayılarını söyler", () => {
  const last = level.data.waves.at(-1)!;
  expect(level.story.intro[0].text).toContain(`saniyede ${wholeRate((last.requests / 10) * last.spike)} istek`);
  expect(level.story.intro[0].text).toContain("On istekten dördü yeni puan");
  expect(last.readShare).toBe(0.6);
});
