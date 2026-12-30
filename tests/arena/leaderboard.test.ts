import { describe, expect, it } from "vitest";
import { wholeRate } from "@/components/game/levelInfo";
import { analyze, type Board } from "@/lib/game/board";
import { SPECS, type ComponentKind } from "@/lib/game/components";
import { starsOf } from "@/lib/game/levels/stars";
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
    // 3. dalga: 55,2 istek, yazma 22,08
    expect(SPECS.kafka.stats).toContain("−%50");
    const util = (kafka: number) => at(3, { ...FULL, redis: 0, kafka }).loads["postgres-1"].util;
    expect(util(0) - util(1)).toBeCloseTo((22.08 * 0.5) / 40, 5);
    expect(at(3).loads["kafka-1"].load).toBe(22.1);
  });
  it("Redis bütün okumaları, HAProxy bütün istekleri görür", () => {
    expect([at(5).loads["redis-1"].load, at(5).loads["haproxy-1"].load]).toEqual([63, 105]);
  });
  it("sunucular yükü paylaşır: finalde 105 istek, üç Go", () => {
    expect([1, 2, 3].map((n) => at(5).loads[`go-${n}`].load)).toEqual([35, 35, 35]);
    expect(at(5).loads["go-1"].util).toBeCloseTo(35 / 45, 5);
  });
  it("finalde sıralı küme %50 daha çok çalışır", () => {
    expect(ops(4, SEMI)).toBe(76.8);
    expect(ops(5, SEMI)).toBe(157.5);
    expect(level.story.checkpoints?.[0].intro[0].text).toContain("%50 artacak");
  });
});

describe("Skor Tablosu: ayar", () => {
  it("tek küme varken üç seçenek aynıdır", () => {
    for (const dial of ["one", "hash", "range"]) expect([2, 3, 4].map((w) => ops(w, SEMI, { dial })), dial).toEqual([34.1, 55.2, 76.8]);
  });
  it("finalde iki küme: bölünmezse 157,5, karma ile 173,25, puan aralığı ile 78,75 işlem/sn", () => {
    expect(["one", "hash", "range"].map((dial) => at(5, FULL, { dial }).loads["zset-1"].util * 150)).toEqual([157.5, 173.25, 78.75].map((x) => expect.closeTo(x, 5)));
  });
  it("oyun bölünmemiş kümeyle başlar; final o ayarla bütün tohumlarda kaybedilir", () => {
    expect(level.dial?.initial).toBe("one");
    for (const dial of ["one", "hash"]) for (const seed of SEEDS) expect(simulateOf(id, boardOf(id, FULL), 5, seed, { dial }).survived, `${dial} ${seed}`).toBe(false);
  });
  it("karma ile üç küme finali taşır", () => expect(ops(5, { ...FULL, zset: 3 }, { dial: "hash" })).toBe(115.5));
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
    expect([f.errors, f.loads["zset-1"].down, f.loads["zset-replica-1"].load]).toEqual([0, true, 76.8]);
  });
  /** Tahtadan bazı bağlantıları söker, yerine verilenleri koyar. */
  const rewired = (build: Build, cut: (l: Board["links"][number]) => boolean, ...links: [string, string][]): Board => {
    const board = boardOf(id, build);
    return { ...board, links: [...board.links.filter((l) => !cut(l)), ...links.map(([from, to]) => ({ from, to }))] };
  };
  it("Kafka puanları veritabanına yazmıyorsa dalga başlamaz ve ne bağlanacağı söylenir", () => {
    for (const to of ["redis-1", "zset-1"]) {
      const { valid, issues } = analyze(rewired(FULL, (l) => l.from === "kafka-1", ["kafka-1", to]));
      expect(valid, to).toBe(false);
      expect(issues.map((i) => i.text).join(" "), to).toContain("PostgreSQL");
    }
  });
  it("yalnız Kafka'dan beslenen sıralı küme sıra sorularını yanıtlamaz", () => {
    const board = rewired(SEMI, (l) => l.to === "zset-1", ["kafka-1", "zset-1"]);
    expect(analyze(board).idle).toEqual(expect.arrayContaining(["zset-1", "zset-replica-1"]));
    expect(forecastOf(id, board, 4).survived).toBe(false);
  });
  it("hazır görünüp kaybeden kurulum kalmadı: 4. dalgada iki sunucu, finalde tek küme tahminde de kaybeder", () => {
    for (const [wave, build] of [[4, { ...SEMI, go: 2 }], [5, { ...SEMI, go: 5 }], [2, { go: 1, node: 1, haproxy: 1, postgres: 1, zset: 1 }]] as [number, Build][]) {
      expect(at(wave, build).survived, `dalga ${wave}`).toBe(false);
      for (const seed of SEEDS) expect(simulateOf(id, boardOf(id, build), wave, seed).survived, `dalga ${wave} tohum ${seed}`).toBe(false);
    }
  });
});

describe("Skor Tablosu: kartlar ve yıldızlar", () => {
  it("\"İlk 10 bellekte\" sıralı kümeden okumaları %40 azaltır", () => {
    expect(ops(4, SEMI, { cards: ["top10"] })).toBeCloseTo(30.72 + 46.08 * 0.6, 1);
    // Tek küme finali kartla geçer: (42 + 37,8) × 1,5
    expect(ops(5, SEMI, { cards: ["top10"], dial: "one" })).toBe(119.7);
  });
  it("\"Sezon arşivi\" yalnız veritabanı okumalarını %20 azaltır", () => {
    const [plain, card] = [at(3), at(3, FULL, { cards: ["archive"] })];
    expect(card.dbReads / plain.dbReads).toBeCloseTo(0.8, 1);
    expect(plain.loads["postgres-1"].util - card.loads["postgres-1"].util).toBeCloseTo((55.2 * 0.6 * 0.4 * 0.2) / 65, 5);
  });
  it("üçüncü yıldız: örnek kurulum %45'i aşar, ilk 10 kartı 4. dalgadan önce alınırsa aşmaz", () => {
    const third = (history: RunFacts["history"]) => level.stars.third.ok({ spent: 0, history, rightAnswers: 0, cards: [], dial: "", n: () => 0 });
    const star = (cards: string[], seed: number) => third(run.map((_, i) => simulateOf(id, boardOf(id, finalBuild(id, run.slice(0, i + 1))), i + 1, seed, i < 3 ? {} : { cards })));
    expect(SEEDS.map((s) => star([], s))).not.toContain(true);
    expect(SEEDS.map((s) => star(["top10"], s))).not.toContain(false);
    const fake = (part: string, util: number) => third([{ ...at(5), loads: { [part]: { ...at(5).loads["zset-1"], util }, "go-1": { ...at(5).loads["go-1"], util: 0.9 } } }]);
    expect([fake("zset-1", 0.45), fake("zset-1", 0.46), fake("zset-replica-1", 0.46)]).toEqual([true, false, false]);
    expect(level.stars.third.text).toContain("%45");
  });
  it("örnek kurulum ilk 10 kartıyla her tohumda üç yıldız alır", () => {
    for (const seed of SEEDS)
      for (const cards of [[undefined, "top10"]]) {
        const { run: r } = playRun(id, run, seed, cards).at(-1)!;
        expect(starsOf(r), `${cards.at(-1)}, tohum ${seed}`).toEqual([true, true, true]);
      }
  });
});

it("Skor Tablosu: giriş, son dalganın sayılarını söyler", () => {
  const last = level.data.waves.at(-1)!;
  expect(level.story.intro[0].text).toContain(`saniyede ${wholeRate((last.requests / 10) * last.spike)} istek`);
  expect(level.story.intro[0].text).toContain("On istekten dördü yeni puan");
  expect(last.readShare).toBe(0.6);
});
