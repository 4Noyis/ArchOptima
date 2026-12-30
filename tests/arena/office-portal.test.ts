import { describe, expect, it } from "vitest";
import { analyze, type Board } from "@/lib/game/board";
import { applyMods, cardOffer, eligibleCards, type CardId } from "@/lib/game/cards";
import { level as built } from "@/lib/game/levels/office-portal";
import { starsOf } from "@/lib/game/levels/stars";
import type { Build, RunFacts } from "@/lib/game/levels/types";
import { newRun, reduceRun } from "@/lib/game/run";
import { baseMods } from "@/lib/game/simulation";
import { boardOf, checkLevel, designOf, finalBuild, forecastOf, playRun, SEEDS } from "./kit";

checkLevel(built);

/** Beklenen sayılar elle hesaplandı: docs/arena/README.md → "How the numbers work". */
const level = built!;
const { data } = level;
const TWO: Build = { haproxy: 1, node: 2, redis: 1, postgres: 1 };
const FULL: Build = { haproxy: 2, keepalived: 1, node: 3, redis: 1, ansible: 1, postgres: 1, standby: 1 };
const at = (wave: number, build: Build | Board, setup?: Parameters<typeof forecastOf>[3]) => forecastOf("office-portal", "nodes" in build ? (build as Board) : boardOf("office-portal", build as Build), wave, setup);
/** Parçanın bağlantılarını siler, yerine yalnız verileni koyar. */
const rewired = (id: string, link: Board["links"][number]): Board => {
  const board = boardOf("office-portal", FULL);
  return { ...board, links: [...board.links.filter((l) => l.from !== id && l.to !== id), link] };
};

describe("Şirket Portalı: yük", () => {
  it("2. dalgada ilk sunucu çöker, bütün yük ötekine kalır", () => {
    // 24 × 1,05 = 25,2 istek; bir Node.js 30 taşır
    const { loads, down } = at(2, TWO);
    expect(down).toEqual(["node-1"]);
    expect(loads["node-2"].util).toBeCloseTo(25.2 / 30, 5);
  });
  it("3. dalgada elle yapılan ayar işi %60 artırır; Ansible bunu sıfırlar", () => {
    // 32 × 1,15 = 36,8 istek, iki sunucu
    expect(at(3, TWO).loads["node-1"].util).toBeCloseTo((36.8 * 1.6) / 60, 5);
    expect(at(3, TWO).survived).toBe(false);
    expect(at(3, { ...TWO, ansible: 1 }).loads["node-1"].util).toBeCloseTo(36.8 / 60, 5);
  });
  it("5. dalgada yedek, birincilin işini olduğu gibi alır", () => {
    // 48 × 1,2 = 57,6 istek; okumaların %45'i ve yazmaların hepsi veritabanına iner
    const { loads, down } = at(5, FULL);
    expect(down).toEqual(["postgres-1"]);
    expect(loads["standby-1"].util).toBeCloseTo((57.6 * 0.75 * 0.45) / 65 + (57.6 * 0.25) / 40, 5);
  });
  it("Redis hem oturumları (her istek) hem okumaları taşır", () => expect(at(4, FULL).loads["redis-1"].load).toBeCloseTo(46 * 1.75, 5));
});

describe("Şirket Portalı: geçme kuralları", () => {
  it.each([
    [2, { ...TWO, redis: 0, node: 3 }, 0, "lost"],
    [4, { ...FULL, haproxy: 1 }, 1, "down"],
    [4, { ...FULL, keepalived: 0 }, 1, "down"],
    [5, { ...FULL, standby: 0, replica: 1 }, 2, "lost"],
  ] as [number, Build, number, string][])("%i. dalga eksik parçayla kaybedilir: %j", (wave, build, rule, damage) => {
    const f = at(wave, build);
    expect([f.survived, f.broken]).toEqual([false, [rule]]);
    expect(level.rules[rule].damage).toBe(damage);
    expect(f.why).toContain(level.rules[rule].why);
  });
  it.each([
    ["keepalived-1", "node-1", 4],
    ["ansible-1", "postgres-1", 0],
    ["ansible-1", "standby-1", 0],
  ])("%s, %s parçasına bağlanınca boşta kalır", (id, to, lostWave) => {
    const board = rewired(id, { from: id, to });
    expect(analyze(board).idle).toEqual([id]);
    if (lostWave) expect(at(lostWave, board).survived).toBe(false);
  });
  it("yalnız Ansible'a bağlı yedek, birincili izlemediği için yerine geçemez", () => {
    const board = rewired("standby-1", { from: "ansible-1", to: "standby-1" });
    expect(analyze(board).idle).toEqual(["standby-1"]);
    expect(at(5, board).broken).toEqual([2]);
  });
});

describe("Şirket Portalı: kartlar", () => {
  it("“Yangın tatbikatı” yalnız arıza dalgalarındaki 30 ms'yi siler", () => {
    const saved = data.waves.map((_, i) => at(i + 1, FULL).latencyMs - at(i + 1, FULL, { cards: ["drill"] }).latencyMs);
    expect(saved).toEqual([0, 30, 0, 30, 30]);
  });
  it("“Yedek parça” en güçlü sunucunun türünde bedava bir sunucu verir; elle yapılan ayar onu yavaşlatmaz", () => {
    const start = reduceRun(newRun(1), { type: "start", scenario: "office-portal" });
    const after = reduceRun({ ...start, phase: "cards", offer: ["spare"] }, { type: "pick", card: "spare" });
    expect(after.board.nodes.filter((n) => n.kind === "node").map((n) => n.paid)).toEqual([0]);
    const java = reduceRun({ ...reduceRun(start, { type: "place", kind: "java" }), phase: "cards", offer: ["spare"] }, { type: "pick", card: "spare" });
    expect(java.board.nodes.filter((n) => n.kind === "java").map((n) => n.paid)).toEqual([60, 0]);
    // Üç sunucunun ikisi yavaş: 1 + 0,6 × 2/3 = 1,4
    const three = { ...TWO, node: 3 };
    expect(at(3, three, { cards: ["spare"] }).loads["node-1"].util).toBeCloseTo((36.8 * 1.4) / 90, 5);
    expect(at(3, { ...three, ansible: 1 }, { cards: ["spare"] }).loads["node-1"].util).toBeCloseTo(36.8 / 90, 5);
  });
  it("“Hibe sunucu” sunulmaz; hangi kartlar alınmış olursa olsun her dalgadan sonra üç kart gelir", () => {
    const { run } = designOf("office-portal");
    let tried = 0;
    const walk = (wave: number, picked: CardId[], small: boolean) => {
      if (wave === data.waves.length) return;
      const board = boardOf("office-portal", small ? run[0] : finalBuild("office-portal", run.slice(0, wave)));
      for (const seed of SEEDS) {
        const offer = cardOffer(board, picked, wave - 1, seed);
        expect([new Set(offer).size, offer.includes("freeServer")], `${wave}. dalga, alınanlar: ${picked}`).toEqual([3, false]);
      }
      tried++;
      for (const card of eligibleCards(board, picked)) walk(wave + 1, [...picked, card], small);
    };
    for (const small of [false, true]) walk(1, [], small); // örnek kurulum; hep iki parçayla kalan oyuncu
    expect(tried).toBeGreaterThan(200);
  });
});

describe("Şirket Portalı: yıldızlar", () => {
  const facts = (build: Build, setup?: Parameters<typeof at>[2]): RunFacts => ({ spent: 0, history: data.waves.map((_, i) => at(i + 1, build, setup)), rightAnswers: 0, cards: [], dial: "", n: (k) => build[k] ?? 0 });
  const third = (...args: Parameters<typeof facts>) => level.stars.third.ok(facts(...args));
  it("üçüncü yıldız örnek kurulumla gelmez; bir veritabanı kartı ya da replika ister", () => {
    expect(third(FULL)).toBe(false);
    for (const card of ["dbTune", "cacheWarm"]) expect(third(FULL, applyMods(baseMods(data.cacheHit), card)), card).toBe(true);
    expect(third({ ...FULL, replica: 1 })).toBe(true);
    expect(level.stars.third.ok({ ...facts(FULL), history: [] })).toBe(false);
  });
  it("örnek kurulum iki karttan biriyle her tohumda üç yıldız alır", () => {
    for (const seed of SEEDS)
      for (const cards of [["dbTune"], [undefined, "cacheWarm"]])
        expect(starsOf(playRun("office-portal", designOf("office-portal").run, seed, cards).at(-1)!.run), `${cards.at(-1)}, tohum ${seed}`).toEqual([true, true, true]);
  });
});
