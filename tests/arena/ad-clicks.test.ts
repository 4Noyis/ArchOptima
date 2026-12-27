import { describe, expect, it } from "vitest";
import { wholeRate } from "@/components/game/levelInfo";
import { analyze, type Board } from "@/lib/game/board";
import type { ComponentKind } from "@/lib/game/components";
import { starsOf } from "@/lib/game/levels/stars";
import type { Build, RunFacts } from "@/lib/game/levels/types";
import { level as built } from "@/lib/game/levels/ad-clicks";
import { boardOf, checkLevel, designOf, finalBuild, forecastOf, playRun, SEEDS, simulateOf } from "./kit";

checkLevel(built);

/** Beklenen sayılar elle hesaplandı: docs/arena/levels/24-ad-clicks.md → "Load model". */
const level = built!;
const id = level.id;
const { run } = designOf(id);
const START: Build = { clickhouse: 1, collector: 1 };
const FULL = finalBuild(id, run);
type Setup = Parameters<typeof forecastOf>[3];
const at = (wave: number, build: Build = FULL, setup: Setup = {}) => forecastOf(id, boardOf(id, build), wave, setup);
/** ClickHouse'un doluluğu: okuma 50, yazma 200 /sn. */
const house = (reads: number, writes: number) => reads / 50 + writes / 200;
const util = (wave: number, build?: Build) => at(wave, build).loads["clickhouse-1"].util;

describe("Reklam Tıklama Sayacı: yük", () => {
  it("1. dalga: ham tıklamalar doğrudan veritabanına yazılır", () => {
    // 40 istek: 38,4 yazma, 1,6 grafik sorgusu × 18
    const f = at(1, START);
    expect([f.dbReads, f.loads["clickhouse-1"].load, f.loads["collector-1"].load]).toEqual([28.8, 67.2, 38.4]);
    expect(util(1, START)).toBeCloseTo(house(28.8, 38.4), 5);
    // 15 ms · %76,8 / %23,2; sayaç yokken beklenecek pencere de yok
    expect(f.latencyMs).toBe(50);
  });
  it("Cassandra'yla başlayan bunu ilk dalgada görür, paketi tam parasına değiştirir: 2. dalgada çaresiz kalmaz", () => {
    const board = boardOf(id, { cassandra: 1, collector: 1 });
    expect(forecastOf(id, board, 1).survived).toBe(false);
    for (const seed of SEEDS) expect(simulateOf(id, board, 1, seed).survived, `tohum ${seed}`).toBe(false);
  });
  it("pencereler yalnız toplamları yazar: yazma %12'ye, sorgunun okuması 18'den 2,2'ye iner", () => {
    expect(util(3)).toBeCloseTo(house(110 * 0.04 * 2.2, 110 * 0.96 * 0.12), 5);
    for (const gone of ["aggregator", "kafka"]) expect(util(3, { ...FULL, [gone]: 0 }), gone).toBeCloseTo(house(110 * 0.04 * 18, 110 * 0.96), 5);
  });
  it("yanlış formül: okuma bir buçuk, yazma üç kat", () => {
    expect(util(4)).toBeCloseTo(house(143 * 0.04 * 2.2 * 1.5, 143 * 0.96 * 0.12 * 3), 5);
  });
  it("tıklamalar toplayıcıdan, Kafka'dan, depodan ve sayaçtan geçer; MinIO beşte bir yük taşır", () => {
    const { loads } = at(4);
    expect(["collector-1", "kafka-1", "idem-store-1", "aggregator-1", "minio-1"].map((n) => loads[n].load)).toEqual([68.6, 137.3, 137.3, 45.8, 28.6]);
  });
  it("son dalgada bir sayaç çöker, kalan ikisi işi paylaşır", () => {
    const { loads } = at(5);
    expect([loads["aggregator-1"].down, loads["aggregator-2"].load, loads["aggregator-3"].load]).toEqual([true, 88.3, 88.3]);
  });
});

describe("Reklam Tıklama Sayacı: ayar", () => {
  it("bekleme süresi grafiği 0, 60 ya da 400 ms geciktirir; sayaç yokken etkisi yoktur", () => {
    const ms = (dial: string, build?: Build) => at(3, build, { dial }).latencyMs;
    expect([ms("15s") - ms("0s"), ms("5m") - ms("0s")]).toEqual([60, 400]);
    expect(ms("5m", { ...FULL, aggregator: 0 })).toBe(ms("0s", { ...FULL, aggregator: 0 }));
  });
  it("0 saniye yalnız 3. dalgayı kaybettirir, 5 dakika sayacı olan her dalgayı", () => {
    expect(level.dial?.initial).toBe("0s");
    const survived = (dial: string) => [2, 3, 4, 5].map((w) => simulateOf(id, boardOf(id, FULL), w, 1, { dial }).survived);
    expect(survived("0s")).toEqual([true, false, true, true]);
    expect(survived("15s")).toEqual([true, true, true, true]);
    expect(survived("5m")).toEqual([false, false, false, false]);
    expect(at(3, FULL, { dial: "0s" }).broken).toEqual([3]);
    expect([1, 3, 5].map((w) => at(w, FULL, { dial: "5m" }).broken)).toEqual([[5], [5], [5]]);
    expect(at(1, START, { dial: "5m" }).broken).toEqual([]);
  });
});

describe("Reklam Tıklama Sayacı: kurallar", () => {
  const broken = (gone: ComponentKind) => [1, 2, 3, 4, 5].map((w) => at(w, { ...FULL, [gone]: 0 }).broken);
  it("her parça kendi dalgasında aranır", () => {
    expect(broken("idem-store")).toEqual([[], [1], [], [], []]);
    expect(broken("aggregator")).toEqual([[], [], [2], [], []]);
    expect(broken("minio")).toEqual([[], [], [], [4], []]);
    expect(broken("recompute")).toEqual([[], [], [], [4], []]);
    expect(level.rules.map((r) => r.damage)).toEqual(["lost", "duplicate", "wrong", "lost", "wrong", "late"]);
  });

  /** Parçanın bütün bağlantılarını söker, yalnız verilen bağlantıyı kurar. */
  const moved = (part: string, from: string, to: string): Board => {
    const board = boardOf(id, FULL);
    return { ...board, links: [...board.links.filter((l) => l.from !== part && l.to !== part), { from, to }] };
  };
  it("yeniden hesaplama işi MinIO'dan okuyup veritabanına yazınca sayılır", () => {
    const wrong = moved("recompute-1", "recompute-1", "clickhouse-1");
    expect(forecastOf(id, wrong, 4).broken).toEqual([4]);
    expect(analyze(wrong).issues.map((i) => i.text).join(" ")).toContain("MinIO");
    const unsaved = moved("recompute-1", "recompute-1", "minio-1");
    expect(forecastOf(id, unsaved, 4).broken).toEqual([4]);
    expect(analyze(unsaved).issues.map((i) => i.text).join(" ")).toContain("ClickHouse");
    expect(forecastOf(id, { ...unsaved, links: [...unsaved.links, { from: "recompute-1", to: "clickhouse-1" }] }, 4).broken).toEqual([]);
  });
  it("MinIO'ya yalnız sayacın toplamları gidiyorsa ham tıklama yoktur", () => {
    const board = moved("minio-1", "aggregator-1", "minio-1");
    const sums = { ...board, links: [...board.links, { from: "recompute-1", to: "minio-1" }] };
    expect(forecastOf(id, sums, 4).broken).toEqual([4]);
    const raw = moved("minio-1", "kafka-1", "minio-1");
    expect(forecastOf(id, { ...raw, links: [...raw.links, { from: "recompute-1", to: "minio-1" }] }, 4).broken).toEqual([]);
  });
  /** Bir türden çıkan (ya da ona gelen) bağlantıların yerine yalnız verileni koyar. */
  const rewired = (kind: ComponentKind, side: "from" | "to", other: string): Board => {
    const board = boardOf(id, FULL);
    const parts = board.nodes.filter((n) => n.kind === kind).map((n) => n.id);
    return { ...board, links: [...board.links.filter((l) => !parts.includes(l[side])), ...parts.map((p) => (side === "from" ? { from: p, to: other } : { from: other, to: p }))] };
  };
  it("toplamları hiçbir yere yazmayan parça çalışmış sayılmaz ve ne bağlanacağı söylenir", () => {
    const sums = rewired("aggregator", "from", "recompute-1");
    expect(analyze(sums).idle).toEqual(expect.arrayContaining(["aggregator-1", "aggregator-2", "aggregator-3"]));
    expect(forecastOf(id, rewired("recompute", "from", "kafka-1"), 4).broken).toEqual([4]);
    const lost = analyze(rewired("kafka", "from", "minio-1"));
    expect([lost.valid, lost.issues.map((i) => i.text).join(" ")]).toEqual([false, expect.stringContaining("Akış sayacı")]);
  });
  it("yalnız yeniden hesaplama işine bağlı depo, iki kez gelen tıklamayı tanımaz", () => {
    expect(forecastOf(id, rewired("idem-store", "to", "recompute-1"), 2).broken).toEqual([1]);
    for (const kind of ["collector", "aggregator"]) {
      const board = rewired("idem-store", "to", "recompute-1");
      const links = [...board.links.filter((l) => l.to !== "idem-store-1"), ...board.nodes.filter((n) => n.kind === kind).map((n) => ({ from: n.id, to: "idem-store-1" }))];
      expect(forecastOf(id, { ...board, links }, 2).broken, kind).toEqual([]);
    }
  });
  it("akış sayacı tıklamaları Kafka'dan alır", () => {
    const board = boardOf(id, { ...FULL, aggregator: 1 });
    const links = [...board.links.filter((l) => l.to !== "aggregator-1"), { from: "clickhouse-1", to: "aggregator-1" }];
    expect(analyze({ ...board, links }).idle).toContain("aggregator-1");
  });
});

describe("Reklam Tıklama Sayacı: kartlar ve yıldızlar", () => {
  const card = { cards: ["checkpoints"] };
  it("\"Saniyede bir kayıt noktası\" çöken sayacın yükünü ötekilere bindirmez, başka dalgaya dokunmaz", () => {
    expect(at(5, FULL, card).loads["aggregator-2"].load).toBe(58.9);
    const two = { ...FULL, aggregator: 2 };
    expect([at(5, two).errors > 0, at(5, two, card).errors]).toEqual([true, 0]);
    expect(at(5, two, card).loads["aggregator-2"].load).toBe(88.3);
    expect(at(5, { ...FULL, aggregator: 1 }, card).survived).toBe(false);
    for (const w of [2, 3, 4]) expect(at(w, FULL, card).loads["aggregator-1"].load).toBe(at(w).loads["aggregator-1"].load);
  });
  it("\"Çok tıklanan reklamı böl\" sayıları değiştirmez, $20 verir", () => {
    expect(level.cards[1].grant).toEqual({ budget: 20 });
    for (const w of [1, 2, 3, 4, 5]) expect(at(w, FULL, { cards: ["hot-ad"] }).loads).toEqual(at(w).loads);
  });
  it("üçüncü yıldız: örnek kurulum %80'i aşar; erken alınan sayaç ve üçüncü toplayıcı aşmaz", () => {
    const third = (history: RunFacts["history"]) => level.stars.third.ok({ spent: 0, history, rightAnswers: 0, cards: [], dial: "", n: () => 0 });
    const star = (steps: readonly Build[], seed: number, cards: string[] = []) => third(steps.map((_, i) => simulateOf(id, boardOf(id, finalBuild(id, steps.slice(0, i + 1))), i + 1, seed, i < 4 ? {} : { cards })));
    const roomy: Build[] = [run[0], run[1], { collector: 1, aggregator: 1 }, { minio: 1, recompute: 1 }, { collector: 1 }];
    expect(SEEDS.map((s) => star(run, s))).not.toContain(true);
    expect(SEEDS.map((s) => star(roomy, s, ["checkpoints"]))).not.toContain(false);
    expect(SEEDS.map((s) => star([...roomy.slice(0, 4), { collector: 1, aggregator: 1 }], s))).not.toContain(false);
    const fake = (u: number) => third([{ ...at(1), bottleneck: { ...at(1).bottleneck, util: u } }]);
    expect([fake(0.8), fake(0.81)]).toEqual([true, false]);
    expect(level.stars.third.text).toContain("%80");
  });
  it("ikinci sayaç 3. dalgada alınırsa kayıt noktası kartıyla $280'a üç yıldız; eksik $5'i öteki kart verir", () => {
    for (const seed of SEEDS)
      for (const cards of [[undefined, "hot-ad", "checkpoints"], ["funding", "checkpoints"]]) {
        const { run: r } = playRun(id, [run[0], run[1], { collector: 1, aggregator: 1 }, { minio: 1, recompute: 1 }, { collector: 1 }], seed, cards).at(-1)!;
        expect([r.spent, starsOf(r)], `${cards.at(-1)}, tohum ${seed}`).toEqual([280, [true, true, true]]);
      }
  });
});

it("Reklam Tıklama Sayacı: giriş, son dalganın sayılarını söyler", () => {
  const last = level.data.waves.at(-1)!;
  expect(level.story.intro[0].text).toContain(`saniyede ${wholeRate((last.requests / 10) * last.spike)} istek`);
  expect(last.readShare).toBeLessThan(0.05);
});
