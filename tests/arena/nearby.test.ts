import { describe, expect, it } from "vitest";
import { wholeRate } from "@/components/game/levelInfo";
import { analyze, canConnect, type Board } from "@/lib/game/board";
import { eligibleCards } from "@/lib/game/cards";
import { SPECS, type ComponentKind } from "@/lib/game/components";
import { level as built } from "@/lib/game/levels/nearby";
import { starsOf } from "@/lib/game/levels/stars";
import type { Build } from "@/lib/game/levels/types";
import type { Mods } from "@/lib/game/simulation";
import { boardOf, checkLevel, designOf, finalBuild, forecastOf, playRun, simulateOf, SEEDS } from "./kit";

checkLevel(built);

/** Beklenen sayılar elle hesaplandı: docs/arena/levels/12-nearby.md → "Load model". */
const level = built!;
const { data } = level;
const id = "nearby";
const { run } = designOf(id);
const LAST: Build = finalBuild(id, run);
const at = (build: Build, wave: number, setup?: Partial<Mods>) => forecastOf(id, boardOf(id, build), wave, setup);
const util = (build: Build, wave: number, kind: ComponentKind, setup?: Partial<Mods>) => at(build, wave, setup).loads[`${kind}-1`]?.util;

describe("Yakındaki Araçlar: yük", () => {
  // 5. dalga: 700 / 10 × 1,25 = 87,5 istek; %35'i konum (30,625), kalanı arama (56,875)
  it("konumlar sunucuya uğramaz: sunucular yalnız aramaları, Kafka yalnız konumları taşır", () => {
    expect(util(LAST, 5, "node")).toBeCloseTo(56.875 / 3 / 30, 5);
    expect(util(LAST, 5, "kafka")).toBeCloseTo(30.625 / 400, 5);
    expect(util(LAST, 5, "envoy")).toBeCloseTo(87.5 / 300, 5);
  });
  it("Redis yalnız aramaları taşır, PostgreSQL Redis'in kaçırdığını okur", () => {
    expect(util(LAST, 5, "redis")).toBeCloseTo(56.875 / 600, 5);
    expect(util(LAST, 5, "postgres")).toBeCloseTo((56.875 * 0.4) / 65 + (56.875 * 0.12) / 40, 5);
  });
  it("indeks de Kafka da yokken konumların hepsi veritabanına yazılır: 2. dalga kaybedilir", () => {
    const plain = { ...LAST, "geo-index": 0, kafka: 0 };
    const [search, moving] = [37.4 * 0.25, 37.4 * 0.75];
    expect(util(plain, 2, "postgres")).toBeCloseTo((search * 4.4) / 65 + (search * 0.12 + moving) / 40, 5);
    for (const seed of SEEDS) expect(simulateOf(id, boardOf(id, plain), 2, seed).survived, `tohum ${seed}`).toBe(false);
  });
  it("kalabalık hücre yalnız son dalgada konum indeksinin işini ikiye katlar", () => {
    expect(util(LAST, 5, "geo-index")).toBeCloseTo(((30.625 + 56.875 * 1.3) * 2) / 250, 5);
    // 4. dalga: 67,2 istek, %45'i konum
    expect(util(LAST, 4, "geo-index")).toBeCloseTo((67.2 * 0.45 + 67.2 * 0.55 * 1.3) / 250, 5);
  });
  it("Kafka yokken her konum bir de veritabanına yazılır", () => {
    // 2. dalga: 37,4 istek, %75'i konum. PostgreSQL: saniyede 65 okuma, 40 yazma.
    const [search, moving] = [37.4 * 0.25, 37.4 * 0.75];
    expect(util(LAST, 2, "postgres")).toBeCloseTo((search * 0.4) / 65 + (search * 0.12) / 40, 5);
    expect(util({ ...LAST, kafka: 0 }, 2, "postgres")).toBeCloseTo((search * 0.4) / 65 + (search * 0.12 + moving) / 40, 5);
  });
  it("indeks yokken her arama veritabanından 4 okuma daha ister", () => {
    expect(at({ ...LAST, "geo-index": 0, kafka: 0 }, 3).dbReads).toBeCloseTo(50.6 * 0.6 * 4.4, 1);
  });
});

describe("Yakındaki Araçlar: hücre boyu", () => {
  it("tek bina 4 kat hücre okutur, semt 3 kat araç getirir", () => {
    const lookups = (dial: string) => util(LAST, 4, "geo-index", { dial })! * 250 - 67.2 * 0.45;
    expect(lookups("building") / lookups("blocks")).toBeCloseTo(4, 5);
    expect(at(LAST, 4, { dial: "district" }).dbReads / at(LAST, 4, { dial: "building" }).dbReads).toBeCloseTo(3, 1);
    expect(util(LAST, 4, "redis", { dial: "district" })! / util(LAST, 4, "redis")!).toBeCloseTo(3, 5);
  });
  it("yalnız birkaç sokak beş dalgayı da geçer: semt veritabanını, tek bina son dalgada indeksi taşırır", () => {
    const survives = (dial: string) => data.waves.map((_, i) => SEEDS.every((seed) => simulateOf(id, boardOf(id, LAST), i + 1, seed, { dial }).survived));
    expect(survives("blocks")).toEqual([true, true, true, true, true]);
    expect(survives("district").slice(3)).toEqual([false, false]);
    expect(survives("building").slice(0, 3)).toEqual([true, true, true]);
    expect(survives("building")[4]).toBe(false);
    expect(at(LAST, 5, { dial: "district" }).bottleneck.id).toBe("postgres-1");
    expect(at(LAST, 5, { dial: "building" }).bottleneck.id).toBe("geo-index-1");
  });
});

describe("Yakındaki Araçlar: bağlantılar", () => {
  const whole = boardOf(id, LAST);
  const without: Board = { ...whole, links: whole.links.filter((l) => l.to !== "kafka-1") };
  it("konumları yalnız PostgreSQL'e yazan Kafka dalgayı başlatmaz; oyun indeksi gösterir", () => {
    const { valid, issues } = analyze({ ...whole, links: whole.links.filter((l) => !(l.from === "kafka-1" && l.to === "geo-index-1")) });
    expect(valid).toBe(false);
    expect(issues.find((i) => i.level === "error")).toMatchObject({ nodes: ["kafka-1"], text: expect.stringContaining(SPECS["geo-index"].name) });
    // İndeks hiç yokken de öneri veritabanı değil, indekstir.
    const text = analyze(boardOf(id, { ...LAST, "geo-index": 0 })).issues.filter((i) => i.level === "error").map((i) => i.text).join(" ");
    expect(text).toContain(SPECS["geo-index"].name);
    expect(text).not.toContain("PostgreSQL");
  });
  it("yalnız Kafka'ya bağlı konum indeksi sayılmaz: aramaları sunucular yapar", () => {
    const board: Board = { ...whole, links: [...whole.links.filter((l) => l.to !== "geo-index-1"), { from: "kafka-1", to: "geo-index-1" }] };
    expect(analyze(board).idle).toEqual(["geo-index-1"]);
    for (const seed of SEEDS) expect(simulateOf(id, board, 2, seed).survived, `tohum ${seed}`).toBe(false);
    const read: Board = { ...board, links: [...board.links, { from: "node-1", to: "geo-index-1" }] };
    expect(analyze(read).idle).toEqual([]);
  });
  it("Envoy konumları doğrudan Kafka'ya verir, ama başka veri parçasına bağlanmaz", () => {
    expect(canConnect(without, "envoy-1", "kafka-1").ok).toBe(true);
    for (const to of ["postgres-1", "redis-1", "geo-index-1"]) expect(canConnect(without, "envoy-1", to).ok, to).toBe(false);
    const board: Board = { ...without, links: [...without.links, { from: "envoy-1", to: "kafka-1" }] };
    expect(forecastOf(id, board, 2).loads["kafka-1"].util).toBeCloseTo((37.4 * 0.75) / 400, 5);
    expect(forecastOf(id, board, 2).loads["postgres-1"]).toEqual(forecastOf(id, whole, 2).loads["postgres-1"]);
  });
});

describe("Yakındaki Araçlar: kart ve yıldız", () => {
  it("kalabalık hücreyi bölmek son dalgadaki ikinci katı siler, öteki dalgalara dokunmaz", () => {
    expect(util(LAST, 5, "geo-index", { cards: ["split"] })! * 2).toBeCloseTo(util(LAST, 5, "geo-index")!, 5);
    for (const wave of [1, 2, 3, 4]) expect(at(LAST, wave, { cards: ["split"] })).toEqual(at(LAST, wave));
  });
  it("duran araçlar susunca konumlar %30 azalır, aramalar aynı kalır", () => {
    const card = { cards: ["moving"] };
    expect(util(LAST, 2, "kafka", card)! / util(LAST, 2, "kafka")!).toBeCloseTo(0.7, 5);
    expect(util(LAST, 2, "envoy", card)).toBeCloseTo((37.4 - 37.4 * 0.75 * 0.3) / 300, 5);
    expect(util(LAST, 2, "node", card)).toBe(util(LAST, 2, "node"));
    expect(level.cards[1].benefit).toContain("%30");
  });
  it("hücre bölme kartı konum indeksi ister", () => {
    const own = (build: Build) => eligibleCards(boardOf(id, build), []).filter((c) => level.cards.some((x) => x.id === c));
    expect(own({ node: 1, postgres: 1 })).toEqual(["moving"]);
    expect(own({ node: 1, postgres: 1, "geo-index": 1 })).toEqual(["split", "moving"]);
  });
  it("üçüncü yıldız: örnek koşuda indeks %84 dolu; ikinci indeks yıldızı getirir ama ikincisini götürür, kart ikisini de bırakır", () => {
    const half = [{ ...run[0], postgres: 0, mysql: 1 }, ...run.slice(1, 4), { ...run[4], "geo-index": 1 }];
    const end = (steps: readonly Build[], seed: number, cards?: string[]) => playRun(id, steps, seed, cards).at(-1)!.run;
    for (const seed of SEEDS) {
      expect(starsOf(end(run, seed))).toEqual([true, true, false]);
      expect(starsOf(end(half, seed))).toEqual([true, false, true]);
      expect(starsOf(end(run, seed, ["split"]))).toEqual([true, true, true]);
    }
    expect([end(run, 1).spent, end(half, 1).spent]).toEqual([265, 275]);
    expect(level.stars.third.text).toContain("%50");
  });
});

describe("Yakındaki Araçlar: ilk kaybedilen dalga", () => {
  it("belgedeki kaybeden kurulumlar, yazan dalgadan önceki dalgaları geçer", () => {
    for (const { name, build, wave } of designOf(id).loses)
      for (let w = 1; w < wave; w++) expect(forecastOf(id, boardOf(id, build), w).survived, `${name}, dalga ${w}`).toBe(true);
  });
  it("1. dalgada oyunun hazır dediği en ucuz kurulum (konum indeksi olmayan tek sunucu) her tohumda kazanır", () => {
    const board = boardOf(id, { postgres: 1, node: 1 });
    expect(forecastOf(id, board, 1).survived).toBe(true);
    for (const seed of SEEDS) expect(simulateOf(id, board, 1, seed).survived, `tohum ${seed}`).toBe(true);
  });
});

describe("Yakındaki Araçlar: metindeki sayılar", () => {
  it("giriş, dalga verisindeki sayıları söyler", () => {
    const { requests, spike, x } = data.waves[4];
    const intro = level.story.intro.map((l) => l.text).join(" ");
    for (const part of [`saniyede ${wholeRate((requests / 10) * spike)} istek`, `$${data.budget}`, `${data.waves.length} dalga`, `${data.latencyGoalMs} ms`]) expect(intro).toContain(part);
    expect(Math.round(1 / x!.up)).toBe(3);
  });
});
