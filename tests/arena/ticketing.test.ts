import { describe, expect, it } from "vitest";
import { wholeRate } from "@/components/game/levelInfo";
import { analyze, canConnect, CLIENT_ID, type Board } from "@/lib/game/board";
import type { ComponentKind } from "@/lib/game/components";
import type { Build, RunFacts } from "@/lib/game/levels/types";
import { level as built } from "@/lib/game/levels/ticketing";
import { newRun, reduceRun } from "@/lib/game/run";
import { boardOf, checkLevel, designOf, finalBuild, forecastOf, playRun, SEEDS, simulateOf } from "./kit";

checkLevel(built);

/** Beklenen sayılar elle hesaplandı: docs/arena/levels/10-ticketing.md → "Load model". */
const level = built!;
const id = level.id;
const { run } = designOf(id);
const after = (w: number): Build => finalBuild(id, run.slice(0, w));
const FULL = after(5);
type Setup = Parameters<typeof forecastOf>[3];
const at = (wave: number, build: Build = after(wave), setup: Setup = {}) => forecastOf(id, boardOf(id, build), wave, setup);
const util = (wave: number, part: string, build?: Build, setup?: Setup) => at(wave, build, setup).loads[part].util;
/** PostgreSQL 65 okuma ve 40 yazma taşır /sn. */
const postgres = (reads: number, writes: number) => reads / 65 + writes / 40;

describe("Konser Bileti Satışı: yük", () => {
  it("1. dalga: kampanya yazma payını %32'ye çıkarır; yarım kalan sepetler %30, benzersizlik kuralı %10 ekler", () => {
    expect(util(1, "postgres-1")).toBeCloseTo(postgres(13.2 * 0.68, 13.2 * 0.32 * 1.3 * 1.1), 5);
    expect(util(1, "node-1")).toBeCloseTo(13.2 / 30, 5);
  });
  it("botlar %35 ekler, HAProxy %70'ini keser", () => {
    const { loads } = at(2);
    expect(loads["haproxy-1"].load).toBe(40.5);
    expect(loads["node-1"].util).toBeCloseTo((30 * (1 + 0.35 * 0.3)) / 2 / 30, 5);
  });
  it("koltuk kilidi yarım kalan sepetleri siler: yazma 1,3 yerine 0,8 katı", () => {
    const [reads, buy] = [46.8 * 0.78, 46.8 * 0.22];
    expect(util(3, "postgres-1")).toBeCloseTo(postgres(reads, buy * 0.8 * 1.1), 5);
    expect(util(3, "postgres-1", { ...after(3), "seat-hold": 0 })).toBeCloseTo(postgres(reads, buy * 1.3 * 1.1), 5);
    // Kilidi de tekrar önleyen depoyu da bütün alıcılar kullanır
    expect([util(3, "seat-hold-1"), util(3, "idem-store-1")]).toEqual([expect.closeTo(buy / 300, 5), expect.closeTo(buy / 500, 5)]);
  });
  it("Redis okumaların %60'ını alır; bütün okumalar ona sorulur", () => {
    expect(util(4, "redis-1")).toBeCloseTo((64.8 * 0.78) / 600, 5);
    expect(util(4, "postgres-1")).toBeCloseTo(postgres(64.8 * 0.78 * 0.4, 64.8 * 0.22 * 0.8 * 1.1), 5);
  });
  it("bekleme odası saniyede 26 alıcıyı içeri alır, isteklerin dörtte birini kendisi yanıtlar", () => {
    const { loads } = at(5);
    expect([loads["seat-hold-1"].load, loads["idem-store-1"].load, loads["haproxy-1"].load]).toEqual([26, 26, 89.6]);
    expect(loads["postgres-1"].util).toBeCloseTo(postgres(44.8 * 0.4, 26 * 0.8 * 1.1), 5);
    expect(loads["node-1"].util).toBeCloseTo((89.6 * 0.75) / 4 / 30, 5);
    expect(at(5, { ...FULL, "waiting-room": 0 }).loads["seat-hold-1"].load).toBe(44.8);
    // Kalabalık 26'nın altındayken kimse beklemez
    expect(at(3, { ...after(3), "waiting-room": 1 }).loads["seat-hold-1"].load).toBe(10.3);
  });
});

describe("Konser Bileti Satışı: ayar", () => {
  it("koruma yokken 3. ve 5. dalga kaybedilir", () => {
    expect(level.dial?.initial).toBe("none");
    expect([1, 2, 3, 4, 5].map((w) => at(w, after(w), { dial: "none" }).broken)).toEqual([[], [], [2], [], [4]]);
    expect([1, 2, 3, 4, 5].map((w) => at(w, after(w), { dial: "optimistic" }).broken)).toEqual([[], [], [], [], []]);
  });
  it("ayar hangi veritabanı alınırsa onun üstünde durur, ilk dalgadan beri açıktır", () => {
    for (const kind of ["postgres", "mysql"] as const) {
      const start = reduceRun(newRun(1), { type: "start", scenario: id });
      expect(reduceRun(start, { type: "dial", option: "unique" }).dial, "veritabanı yokken kilitli").toBe("none");
      expect(reduceRun(reduceRun(start, { type: "place", kind }), { type: "dial", option: "unique" }).dial, kind).toBe("unique");
    }
    for (const i of [2, 4]) expect(level.rules[i].hint).toContain("Ayarı veritabanında değiştir");
  });
  it("iyimser kilit satış gününe kadar ucuzdur, o gün yazmaları üç katına çıkarır", () => {
    expect(util(3, "postgres-1", after(3), { dial: "optimistic" })).toBeCloseTo(postgres(46.8 * 0.78, 46.8 * 0.22 * 0.8), 5);
    expect(util(5, "postgres-1", FULL, { dial: "optimistic" })).toBeCloseTo(postgres(44.8 * 0.4, 26 * 0.8 * 3), 5);
  });
  it("yanlış ayar, veritabanını güçlendiren bütün kartlarla da kazanmaz", () => {
    const cards: Setup = { dbRead: 30, dbWrite: 16, cacheHit: 0.8, warm: true, cards: ["seat-map"] };
    for (const seed of SEEDS) {
      for (const dial of ["none", "optimistic"]) expect(simulateOf(id, boardOf(id, FULL), 5, seed, { ...cards, dial }).survived, `${dial} ${seed}`).toBe(false);
      expect(simulateOf(id, boardOf(id, FULL), 5, seed, cards).survived).toBe(true);
    }
  });
});

describe("Konser Bileti Satışı: kurallar", () => {
  it("her parça kendi dalgasında aranır; Cassandra her dalgada kaybettirir", () => {
    const gone = (wave: number, kind: ComponentKind) => at(wave, { ...after(wave), [kind]: 0 }).broken;
    expect([gone(3, "idem-store"), gone(4, "idem-store"), gone(5, "waiting-room")]).toEqual([[1], [], [3]]);
    expect([1, 2, 4].map((w) => at(w, { ...after(w), postgres: 0, cassandra: 1 }).broken)).toEqual([[0], [0], [0]]);
    expect(level.rules.map((r) => r.damage)).toEqual(["duplicate", "duplicate", "duplicate", "down", "duplicate"]);
  });

  const bare = (build: Build, ...links: [string, string][]): Board => ({ ...boardOf(id, build), links: links.map(([from, to]) => ({ from, to })) });
  const back: [string, string][] = ["node-1", "node-2"].flatMap((n): [string, string][] => ["postgres-1", "redis-1", "idem-store-1", "seat-hold-1"].map((z) => [n, z]));
  const parts: Build = { haproxy: 1, "waiting-room": 1, node: 2, postgres: 1, redis: 1, "idem-store": 1, "seat-hold": 1 };
  it("çizimdeki yol da, bekleme odası öndeki yol da kurulur ve aynı sonucu verir", () => {
    const drawn: [string, string][] = [[CLIENT_ID, "haproxy-1"], ["haproxy-1", "waiting-room-1"], ["waiting-room-1", "node-1"], ["waiting-room-1", "node-2"]];
    const swapped: [string, string][] = [[CLIENT_ID, "waiting-room-1"], ["waiting-room-1", "haproxy-1"], ["haproxy-1", "node-1"], ["haproxy-1", "node-2"]];
    const results = [drawn, swapped].map((front) => {
      let board = bare(parts);
      for (const [from, to] of [...front, ...back]) {
        expect(canConnect(board, from, to), `${from} > ${to}`).toEqual({ ok: true });
        board = { ...board, links: [...board.links, { from, to }] };
      }
      expect(analyze(board)).toMatchObject({ valid: true, idle: [] });
      return forecastOf(id, board, 5);
    });
    expect(results[1].loads).toEqual(results[0].loads);
    expect(results[0].broken).toEqual([]);
  });
  it("bekleme odası trafik yolunda değilse alıcılar sıraya girmez", () => {
    const off = bare(parts, [CLIENT_ID, "haproxy-1"], ["haproxy-1", "node-1"], ["haproxy-1", "node-2"], ...back);
    expect(analyze(off).idle).toEqual(["waiting-room-1"]);
    expect(forecastOf(id, off, 5).broken).toEqual([3]);
    const front = bare(parts, [CLIENT_ID, "waiting-room-1"], ["waiting-room-1", "node-1"], ["waiting-room-1", "node-2"], ...back);
    expect(analyze(front).valid, "iki sunucuya yük dengeleyici dağıtır").toBe(false);
  });
});

describe("Konser Bileti Satışı: kartlar ve yıldızlar", () => {
  it("\"Onaylı hayran listesi\" botları yarıya indirir, botsuz dalgaya dokunmaz", () => {
    const card: Setup = { cards: ["fan-list"] };
    expect(at(2, after(2), card).loads["haproxy-1"].load).toBe(35.3);
    expect(util(2, "node-1", after(2), card)).toBeCloseTo((30 * (1 + 0.35 * 0.5 * 0.3)) / 2 / 30, 5);
    for (const w of [1, 3, 4, 5]) expect(at(w, after(w), card).loads).toEqual(at(w).loads);
  });
  it("\"Koltuk haritası kopyası\" isabeti 15 puan artırır, en çok %95; Redis yoksa etkisizdir", () => {
    const card: Setup = { cards: ["seat-map"] };
    expect(util(4, "postgres-1", after(4), card)).toBeCloseTo(postgres(64.8 * 0.78 * 0.25, 64.8 * 0.22 * 0.8 * 1.1), 5);
    expect(util(4, "postgres-1", after(4), { ...card, cacheHit: 0.9 })).toBeCloseTo(postgres(64.8 * 0.78 * 0.05, 64.8 * 0.22 * 0.8 * 1.1), 5);
    expect(at(3, after(3), card).loads).toEqual(at(3).loads);
    expect(level.cards.map((c) => c.needs)).toEqual([undefined, ["redis"]]);
  });
  const third = (history: RunFacts["history"]) => level.stars.third.ok({ spent: 0, history, rightAnswers: 0, cards: [], dial: "", n: () => 0 });
  it("üçüncü yıldız: örnek kurulum 3. dalgada 250 ms'yi aşar; Redis bir dalga erken alınınca aşmaz", () => {
    const early: Build[] = [run[0], run[1], { ...run[2], redis: 1 }, { node: 2 }, run[4]];
    for (const seed of SEEDS) {
      expect(third(playRun(id, run, seed).at(-1)!.run.history), `${seed}`).toBe(false);
      const end = playRun(id, early, seed).at(-1)!.run;
      expect([end.phase, third(end.history), end.spent], `${seed}`).toEqual(["won", true, 285]);
    }
    const fake = (latencyMs: number) => third([{ ...at(1), latencyMs }]);
    expect([fake(250), fake(251)]).toEqual([true, false]);
  });
  it("ikinci yıldızın sınırı örnek kurulumun fiyatı", () => expect(level.stars.spent).toBe(playRun(id, run).at(-1)!.run.spent));
});

it("Konser Bileti Satışı: giriş, son dalganın sayılarını söyler", () => {
  const last = level.data.waves.at(-1)!;
  expect(level.story.intro[0].text).toContain(`saniyede ${wholeRate((last.requests / 10) * last.spike)} istek`);
  expect(last.readShare).toBe(0.5);
});
