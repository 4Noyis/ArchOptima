import { describe, expect, it } from "vitest";
import { wholeRate } from "@/components/game/levelInfo";
import { analyze } from "@/lib/game/board";
import { starsOf } from "@/lib/game/levels/stars";
import type { Build, RunFacts } from "@/lib/game/levels/types";
import { level as built } from "@/lib/game/levels/message-archive";
import { boardOf, checkLevel, designOf, finalBuild, forecastOf, playRun, SEEDS, simulateOf } from "./kit";

checkLevel(built);

/** Beklenen sayılar elle hesaplandı: docs/arena/levels/25-message-archive.md → "Load model". */
const level = built!;
const id = level.id;
const { run } = designOf(id);
const FULL = finalBuild(id, run);
type Setup = Parameters<typeof forecastOf>[3];
const at = (wave: number, build: Build = FULL, setup: Setup = {}) => forecastOf(id, boardOf(id, build), wave, setup);
/** Halkanın doluluğu: her düğüm saniyede 35 okuma ve 70 yazma taşır. */
const ring = (reads: number, writes: number, nodes: number) => reads / (35 * nodes) + writes / (70 * nodes);
/** Dalga boyunca çalışan son düğüm. */
const util = (wave: number, build: Build = FULL, setup: Setup = {}) => at(wave, build, setup).loads[`scylla-${build.scylla}`].util;

describe("Mesaj Arşivi: yük", () => {
  it("1. dalga: her yazma üç kopyaya, her okuma ikisine gider", () => {
    // 14 istek; kampanya okuma payını %40'a indirir. Veri servisi yok: aynı okumalar bir buçuk kat
    expect(util(1, { go: 1, scylla: 3 })).toBeCloseTo(ring(5.6 * 2 * 1.5, 8.4 * 3, 3), 5);
  });
  it("veri servisi yokken sıcak bölüm okumaları üç kata çıkar, olağan dalgada bir buçuk kata", () => {
    const [reads, writes] = [26.25 * 0.55 * 2, 26.25 * 0.45 * 3];
    expect(util(2)).toBeCloseTo(ring(reads, writes, 5), 5);
    expect(util(2, { ...FULL, "data-service": 0 })).toBeCloseTo(ring(reads * 3, writes, 5), 5);
    expect(util(4, { ...FULL, "data-service": 0 })).toBeCloseTo(ring(52.9 * 0.55 * 2 * 1.5 * 1.5, 52.9 * 0.45 * 3, 5), 5);
  });
  it("silinmiş satırlar okumayı yarı yarıya artırır: 4. dalga 4 düğümle %88", () => {
    expect(util(4, { ...FULL, scylla: 4 })).toBeCloseTo(ring(52.9 * 0.55 * 2 * 1.5, 52.9 * 0.45 * 3, 4), 5);
  });
  it("3. ve 5. dalgada bir düğüm eksiktir, kalanlar onun işini de taşır", () => {
    expect(util(3, { ...FULL, scylla: 4 })).toBeCloseTo(ring(39.6 * 0.5 * 2, 39.6 * 0.5 * 3, 3), 5);
    expect(util(5)).toBeCloseTo(ring(72 * 0.5 * 2, 72 * 0.5 * 3, 4), 5);
    for (const w of [1, 2, 3, 4, 5]) expect(!!at(w).loads["scylla-1"].down, `dalga ${w}`).toBe(w === 3 || w === 5);
  });
  it("bütün istekler sunuculardan, veri servisinden ve Envoy'dan geçer", () => {
    const { loads } = at(5);
    expect([loads["data-service-1"].load, loads["envoy-1"].load]).toEqual([72, 72]);
    // Beş sunucu 72 isteği eşit paylaşır: Go 45, Node.js 30 istek/sn taşır
    expect(["go-1", "node-1", "node-4"].map((n) => [loads[n].load, loads[n].util])).toEqual([14.4 / 45, 14.4 / 30, 14.4 / 30].map((u) => [14.4, expect.closeTo(u, 5)]));
  });
});

describe("Mesaj Arşivi: ayar", () => {
  it("tek kopyaya soran okuma halkayı yarı yarıya az yorar, yazma her ayarda aynıdır", () => {
    for (const dial of ["w1r1", "w3r1"]) expect(util(5, FULL, { dial }), dial).toBeCloseTo(ring(72 * 0.5, 72 * 0.5 * 3, 4), 5);
  });
  it("yalnız \"2 yaz, 2 oku\" bütün dalgaları geçer", () => {
    expect(level.dial?.initial).toBe("w3r1");
    const broken = (dial: string) => [1, 2, 3, 4, 5].map((w) => at(w, FULL, { dial }).broken);
    expect(broken("w1r1")).toEqual([[], [], [], [], [3]]);
    expect(broken("w2r2")).toEqual([[], [], [], [], []]);
    expect(broken("w3r1")).toEqual([[], [], [2], [], [4]]);
    expect(level.rules.map((r) => r.damage)).toEqual(["lost", "down", "down", "wrong", "down"]);
  });
});

describe("Mesaj Arşivi: kurallar", () => {
  it("üç düğüm her dalgada, veri servisi 2. dalgada aranır", () => {
    expect([1, 2, 4].map((w) => at(w, { ...FULL, scylla: 2 }).broken)).toEqual([[0], [0], [0]]);
    expect([1, 2, 3, 4, 5].map((w) => at(w, { ...FULL, "data-service": 0 }).broken)).toEqual([[], [1], [], [], []]);
  });
  it("halkaya sormayan veri servisi okumaları birleştirmez; 4. dalgada bir sunucu eksiği hazır görünürse kazanır", () => {
    const board = boardOf(id, FULL);
    const apps = board.nodes.filter((n) => n.kind === "go" || n.kind === "node");
    const nodes = board.nodes.filter((n) => n.kind === "scylla");
    const past = { ...board, links: [...board.links.filter((l) => l.from !== "data-service-1"), ...apps.flatMap((a) => nodes.map((z) => ({ from: a.id, to: z.id })))] };
    expect(analyze(past).idle).toEqual(["data-service-1"]);
    expect(forecastOf(id, past, 2).broken).toEqual([1]);
    const lean = { ...finalBuild(id, run.slice(0, 3)), node: 2 };
    expect(at(4, lean).survived).toBe(true);
    for (const seed of SEEDS) expect(simulateOf(id, boardOf(id, lean), 4, seed).survived, `tohum ${seed}`).toBe(true);
  });
  it("yalnız Envoy'a bağlı veri servisi okumaları birleştirmez", () => {
    const board = boardOf(id, FULL);
    const wrong = { ...board, links: [...board.links.filter((l) => l.to !== "data-service-1"), { from: "envoy-1", to: "data-service-1" }] };
    // Sunucular halkaya artık doğrudan bağlı
    const links = [...wrong.links, ...board.nodes.filter((n) => n.kind === "go" || n.kind === "node").flatMap((n) => board.nodes.filter((z) => z.kind === "scylla").map((z) => ({ from: n.id, to: z.id })))];
    const loose = { ...wrong, links: links.filter((l, i) => links.findIndex((x) => x.from === l.from && x.to === l.to) === i) };
    expect(analyze(loose).idle).toContain("data-service-1");
    expect(forecastOf(id, loose, 2).broken).toEqual([1]);
  });
});

describe("Mesaj Arşivi: kartlar ve yıldızlar", () => {
  it("iki kart da sayıları değiştirmez ve kuralları gevşetmez; ikisi de $20 verir", () => {
    expect(level.cards.map((c) => c.grant)).toEqual([{ budget: 20 }, { budget: 20 }]);
    for (const w of [1, 2, 3, 4, 5]) expect(at(w, FULL, { cards: ["handoff", "repair"] }).loads).toEqual(at(w).loads);
    expect(at(5, FULL, { cards: ["repair"], dial: "w1r1" }).broken).toEqual([3]);
    expect(at(3, FULL, { cards: ["handoff"], dial: "w3r1" }).broken).toEqual([2]);
  });
  it("üçüncü yıldız: örnek kurulum %80'i aşar; 4. dalgada bir düğüm fazlası aşmaz ve $460 tutar", () => {
    const third = (history: RunFacts["history"]) => level.stars.third.ok({ spent: 0, history, rightAnswers: 0, cards: [], dial: "", n: () => 0 });
    const star = (steps: readonly Build[], seed: number) => third(steps.map((_, i) => simulateOf(id, boardOf(id, finalBuild(id, steps.slice(0, i + 1))), i + 1, seed)));
    const six: Build[] = [run[0], run[1], run[2], { node: 2, scylla: 1 }, { scylla: 1 }];
    expect(SEEDS.map((s) => star(run, s))).not.toContain(true);
    expect(SEEDS.map((s) => star(six, s))).not.toContain(false);
    const end = playRun(id, six).at(-1)!.run;
    expect([end.phase, end.spent]).toEqual(["won", 460]);
    const fake = (part: string, u: number) => third([{ ...at(1), loads: { [part]: { ...at(1).loads["scylla-1"], util: u } } }]);
    expect([fake("scylla-3", 0.8), fake("scylla-3", 0.81), fake("go-1", 0.95)]).toEqual([true, false, true]);
    expect(level.stars.third.text).toContain("%80");
  });
  it("kartsız üç yıldız tam sınırda: yalnız Node.js, beşinci ve altıncı düğüm 4. dalgada", () => {
    const steps: Build[] = [{ node: 1, scylla: 3, envoy: 1 }, { node: 1, "data-service": 1 }, { node: 1, scylla: 1 }, { scylla: 2 }, { node: 1 }];
    for (const seed of SEEDS) {
      const { run: r } = playRun(id, steps, seed).at(-1)!;
      expect([r.spent, starsOf(r)], `tohum ${seed}`).toEqual([level.stars.spent, [true, true, true]]);
    }
  });
  it("altıncı düğümle, bir Node.js eksik ve iki karttan biriyle $430'a üç yıldız", () => {
    for (const seed of SEEDS)
      for (const cards of [["appTune"], ["freeServer"]]) {
        const { run: r } = playRun(id, [run[0], run[1], run[2], { node: 1, scylla: 1 }, { scylla: 1 }], seed, cards).at(-1)!;
        expect([r.spent, starsOf(r)], `${cards.at(-1)}, tohum ${seed}`).toEqual([430, [true, true, true]]);
      }
  });
  it("en kötü tohumda bile gecikme sınırın altında", () => {
    const worst = Math.max(...SEEDS.flatMap((s) => run.map((_, i) => simulateOf(id, boardOf(id, finalBuild(id, run.slice(0, i + 1))), i + 1, s).latencyMs)));
    expect(worst).toBe(183);
    expect(worst).toBeLessThan(level.data.latencyGoalMs);
  });
});

it("Mesaj Arşivi: giriş, son dalganın sayılarını söyler", () => {
  const last = level.data.waves.at(-1)!;
  expect(level.story.intro[0].text).toContain(`saniyede ${wholeRate((last.requests / 10) * last.spike)} istek`);
  expect(level.story.intro[0].text).toContain("yarısı yeni mesaj");
  expect(last.readShare).toBe(0.5);
});
