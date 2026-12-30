import { describe, expect, it } from "vitest";
import { wholeRate } from "@/components/game/levelInfo";
import { analyze, type Board } from "@/lib/game/board";
import { eligibleCards } from "@/lib/game/cards";
import type { ComponentKind } from "@/lib/game/components";
import { level as built } from "@/lib/game/levels/autocomplete";
import { starsOf } from "@/lib/game/levels/stars";
import type { Build } from "@/lib/game/levels/types";
import type { Mods } from "@/lib/game/simulation";
import { boardOf, checkLevel, designOf, finalBuild, forecastOf, playRun, simulateOf, SEEDS } from "./kit";

checkLevel(built);

/** Beklenen sayılar elle hesaplandı: docs/arena/levels/15-autocomplete.md → "Load model". */
const level = built!;
const { data } = level;
const id = "autocomplete";
const { run } = designOf(id);
const LAST: Build = finalBuild(id, run);
const at = (build: Build, wave: number, setup?: Partial<Mods>) => forecastOf(id, boardOf(id, build), wave, setup);
const util = (build: Build, wave: number, kind: ComponentKind, setup?: Partial<Mods>) => at(build, wave, setup).loads[`${kind}-1`]?.util;

describe("Arama Önerileri: yük", () => {
  // 5. dalga: 150 istek, %96'sı okuma. CDN okumaların 0,6 × 0,85 = %51'ini yanıtlar: içeri 150 × (1 − 0,96 × 0,51) = 76,56 istek girer
  const O = 76.56;
  it("CDN'in yanıtladığı istek sunuculara inmez; dört sunucu kalanı eşit paylaşır", () => {
    expect(util(LAST, 5, "cdn")).toBeCloseTo(150 / 5000, 5);
    expect(util(LAST, 5, "haproxy")).toBeCloseTo(O / 250, 5);
    expect(util(LAST, 5, "node")).toBeCloseTo(O / 4 / 30, 5);
    expect(util(LAST, 5, "go")).toBeCloseTo(O / 4 / 45, 5);
  });
  it("öneri önbelleği ve Redis bütün okumaları, Kafka isteklerin onda birini görür", () => {
    expect(util(LAST, 5, "trie-cache")).toBeCloseTo((O * 0.96) / 300, 5);
    expect(util(LAST, 5, "redis")).toBeCloseTo((O * 0.96) / 600, 5);
    expect(util(LAST, 5, "kafka")).toBeCloseTo((O * 0.1) / 400, 5);
  });
  it("MongoDB kaçan okumaları, sayılan aramaları ve dalganın yazmalarını taşır", () => {
    // dörtte bir istek sayılır, oluşturucuyla onun onda biri; %4 ürün yazması
    expect(util(LAST, 5, "mongodb")).toBeCloseTo((O * 0.96 * 0.15) / 45 + (O * (0.025 + 0.04)) / 35, 5);
    const direct = at({ ...LAST, kafka: 0, "trie-builder": 0 }, 5);
    expect(direct.dbWrites).toBeCloseTo(O * 0.29, 1);
  });
  it("kampanya yazmaları 10 puan artırır, okumaları azaltır", () => {
    // 1. dalga: 23 istek; okuma %85, yazma 0,25 + 0,15
    expect(util(run[0], 1, "mongodb")).toBeCloseTo((23 * 0.85) / 45 + (23 * 0.4) / 35, 5);
    expect(at(run[0], 1).dbWrites).toBe(9.2);
  });
  it("hazır liste yokken her okuma 6 okumaya çıkar", () => {
    const bare = { ...LAST, "trie-cache": 0, "trie-builder": 0, kafka: 0 };
    expect(at(bare, 4).dbReads / at({ ...bare, "trie-cache": 1 }, 4).dbReads).toBeCloseTo(6, 1);
  });
});

describe("Arama Önerileri: bağlantılar", () => {
  const whole = boardOf(id, LAST);
  const cut = (test: (from: string, to: string) => boolean, ...links: Board["links"]): Board => ({ ...whole, links: [...whole.links.filter((l) => !test(l.from, l.to)), ...links] });
  const errors = (board: Board) => analyze(board).issues.filter((i) => i.level === "error").map((i) => i.text).join(" ");
  it("öneri önbelleğini sunucular okur: yalnız oluşturucuya bağlıysa hazır liste sayılmaz", () => {
    const board = cut((from, to) => to === "trie-cache-1" && from !== "trie-builder-1");
    expect(analyze(board).idle).toContain("trie-cache-1");
    expect(forecastOf(id, board, 5).survived).toBe(false);
  });
  it("oluşturucu iki ucundan da bağlı olmalı: Kafka'dan okur, öneri önbelleğine yazar", () => {
    const unread = cut((from, to) => from === "kafka-1" && to === "trie-builder-1");
    const unwritten = cut((from, to) => from === "trie-builder-1" && to === "trie-cache-1", { from: "trie-builder-1", to: "mongodb-1" });
    for (const board of [unread, unwritten]) expect(analyze(board).valid).toBe(false);
    expect(errors(unread)).toContain("Öneri oluşturucu");
    expect(errors(unwritten)).toContain("Öneri önbelleği");
  });
  it("sunucuların yazmadığı Kafka boşta kalır: 3. dalga kaybedilir", () => {
    const board = cut((_, to) => to === "kafka-1");
    expect(analyze(board).idle).toEqual(expect.arrayContaining(["kafka-1", "trie-builder-1"]));
    expect(forecastOf(id, board, 3).broken).toEqual([0]);
  });
});

describe("Arama Önerileri: kart ve yıldız", () => {
  it("harfler arasında beklemek girişten veritabanına kadar her yükü %30 azaltır", () => {
    for (const kind of ["cdn", "haproxy", "node", "trie-cache", "redis", "kafka", "mongodb"] as const) expect(util(LAST, 5, kind, { cards: ["debounce"] })! / util(LAST, 5, kind)!, kind).toBeCloseTo(0.7, 5);
    expect(level.cards[0].benefit).toContain("%30");
  });
  it("kenarda uzun saklamak CDN'in payını üçte bir artırır; CDN'in kendi yükü aynı kalır", () => {
    const setup = { cards: ["longTtl"] };
    // CDN'in yanıtladığı: 0,96 × 0,51 = 0,4896 → 0,6528
    expect(util(LAST, 5, "haproxy", setup)).toBeCloseTo((150 * (1 - 0.6528)) / 250, 5);
    expect(util(LAST, 5, "cdn", setup)).toBe(util(LAST, 5, "cdn"));
    expect(at(LAST, 5, setup).latencyMs).toBeLessThan(at(LAST, 5).latencyMs);
    expect(at({ ...LAST, cdn: 0 }, 5, setup)).toEqual(at({ ...LAST, cdn: 0 }, 5));
  });
  it("kenar kartı CDN ister", () => {
    const own = (build: Build) => eligibleCards(boardOf(id, build), []).filter((c) => level.cards.some((x) => x.id === c));
    expect(own(run[0])).toEqual(["debounce"]);
    expect(own(LAST)).toEqual(["debounce", "longTtl"]);
  });
  it("üçüncü yıldız: örnek koşu 85 ms'yi aşar; üç Go ile üç yıldız, altı Node.js ile yalnız birinci ve üçüncü gelir", () => {
    const threeGo: Build[] = [{ go: 1, mongodb: 1, "trie-cache": 1 }, { go: 1, haproxy: 1, redis: 1 }, { go: 1, kafka: 1, "trie-builder": 1 }, { cdn: 1 }, {}];
    const sixNode: Build[] = [{ cdn: 1, mongodb: 1, node: 1, "trie-cache": 1 }, { haproxy: 1, node: 1 }, { kafka: 1, redis: 1, "trie-builder": 1 }, { node: 2 }, { node: 2 }];
    const end = (steps: readonly Build[], seed: number) => playRun(id, steps, seed).at(-1)!.run;
    for (const seed of SEEDS) {
      expect(starsOf(end(run, seed)), `tohum ${seed}`).toEqual([true, true, false]);
      expect(starsOf(end(threeGo, seed)), `tohum ${seed}`).toEqual([true, true, true]);
      expect(starsOf(end(sixNode, seed)), `tohum ${seed}`).toEqual([true, false, true]);
    }
    expect([run, threeGo, sixNode].map((steps) => end(steps, 1).spent)).toEqual([345, 345, 390]);
    expect(level.stars.third.text).toContain("85 ms");
  });
});

describe("Arama Önerileri: ilk kaybedilen dalga", () => {
  it("belgedeki kaybeden kurulumlar, yazan dalgadan önceki dalgaları geçer", () => {
    for (const { name, build, wave } of designOf(id).loses)
      for (let w = 1; w < wave; w++) expect(at(build, w).survived, `${name}, dalga ${w}`).toBe(true);
  });
  it("arıza ilk kurulan sunucuyu düşürür: 4. dalgada tek Go eklemek yetmez, iki Node.js yeter", () => {
    const oneGo = finalBuild(id, [...run.slice(0, 3), { go: 1 }]);
    for (const seed of SEEDS) {
      expect(simulateOf(id, boardOf(id, oneGo), 4, seed).survived, `tohum ${seed}`).toBe(false);
      expect(simulateOf(id, boardOf(id, LAST), 4, seed).survived, `tohum ${seed}`).toBe(true);
    }
  });
});

describe("Arama Önerileri: metindeki sayılar", () => {
  it("giriş, dalga verisindeki sayıları söyler", () => {
    const { requests, spike } = data.waves[4];
    const intro = level.story.intro.map((l) => l.text).join(" ");
    for (const part of [`saniyede ${wholeRate((requests / 10) * spike)} istek`, `$${data.budget}`, `${data.waves.length} dalga`, `${data.latencyGoalMs} ms`]) expect(intro).toContain(part);
  });
  it("belgedeki tepe hızları dalga çubuğundaki gibi yuvarlanır", () => {
    expect(data.waves.map((w) => wholeRate((w.requests / 10) * w.spike))).toEqual([23, 50, 81, 114, 150]);
  });
});
