import { describe, expect, it } from "vitest";
import { wholeRate } from "@/components/game/levelInfo";
import { analyze, type Board } from "@/lib/game/board";
import { applyMods, eligibleCards } from "@/lib/game/cards";
import type { ComponentKind } from "@/lib/game/components";
import { level as built } from "@/lib/game/levels/news-feed";
import { starsOf } from "@/lib/game/levels/stars";
import type { Build } from "@/lib/game/levels/types";
import { baseMods, type Mods } from "@/lib/game/simulation";
import { boardOf, checkLevel, designOf, forecastOf, playRun, simulateOf, SEEDS } from "./kit";

checkLevel(built);

/** Beklenen sayılar elle hesaplandı: docs/arena/levels/09-news-feed.md → "Load model". */
const level = built!;
const { data } = level;
const id = "news-feed";
const PIPE: Build = { rabbitmq: 1, fanout: 1, neo4j: 1 };
const BASE: Build = { node: 2, postgres: 1, haproxy: 1, redis: 1 };
const W5: Build = { ...BASE, ...PIPE, node: 4 };
const at = (build: Build, wave: number, setup?: Partial<Mods>) => forecastOf(id, boardOf(id, build), wave, setup);
/** Türün bir parçasının doluluğu; çalışmıyorsa tanımsız. */
const util = (build: Build, wave: number, kind: ComponentKind, setup?: Partial<Mods>) => at(build, wave, setup).loads[`${kind}-1`]?.util;
const cut = (board: Board, from: RegExp, to: RegExp): Board => ({ ...board, links: board.links.filter((l) => !(from.test(l.from) && to.test(l.to))) });

describe("Haber Akışı: yük", () => {
  // 5. dalga: 640 / 10 × 1,25 = 80 istek, %88'i okuma
  it("hat yokken her akış açılışı veritabanından 5 okuma ister", () => {
    expect(at(BASE, 5).dbReads).toBeCloseTo(80 * 0.88 * 5, 1);
    // 1. dalga: 12 istek, kampanya okuma payını 10 puan indirir
    expect(util({ node: 1, postgres: 1 }, 1, "postgres")).toBeCloseTo((12 * 0.75 * 5) / 65 + (12 * 0.25) / 40, 5);
  });
  it("karma yol, önbelleğin kaçırdığı okumaları metindeki gibi %20 artırır", () => {
    expect(at(W5, 5, { dial: "push" }).dbReads).toBeCloseTo(80 * 0.88 * 0.35, 1);
    expect(at(W5, 5, { dial: "hybrid" }).dbReads).toBeCloseTo(80 * 0.88 * 0.35 * 1.2, 1);
    expect(level.dial!.options[2].effect).toContain("%20");
  });
  it("her gönderi 10 akışa kopyalanır; işçi, dalgadan sonraki 10 saniyede de çalışır", () => {
    expect(util(W5, 5, "fanout")).toBeCloseTo((80 * 0.12 * 10) / 2 / 60, 5);
    expect(util(W5, 5, "redis")).toBeCloseTo((80 * 0.88 + 80 * 0.12 * 10) / 600, 5);
  });
  it("ünlü 4. dalgada gelir ve kalır: herkese kopyalama işi 8 katına çıkar", () => {
    for (const wave of [2, 3]) expect(util(W5, wave, "fanout", { dial: "push" })).toBe(util(W5, wave, "fanout"));
    for (const wave of [4, 5]) expect(util(W5, wave, "fanout", { dial: "push" })! / util(W5, wave, "fanout")!, `dalga ${wave}`).toBeCloseTo(8, 5);
    expect(level.dial!.options[0].effect).toContain("8 katına");
  });
  it("açılınca toplama hiç kopya istemez, okumaları 5'e katlar", () => {
    expect(util(W5, 3, "fanout", { dial: "pull" })).toBe(0);
    expect(at(W5, 5, { dial: "pull" }).dbReads).toBeCloseTo(80 * 0.88 * 5, 1);
  });
});

describe("Haber Akışı: hiç dolmayan parçaların yükü", () => {
  it("sunucu ve HAProxy her isteği, RabbitMQ ve Neo4j yalnız gönderileri taşır", () => {
    expect(util(W5, 5, "node")).toBeCloseTo(80 / 4 / 30, 5);
    expect(util(W5, 5, "haproxy")).toBeCloseTo(80 / 250, 5);
    expect(util(W5, 5, "rabbitmq")).toBeCloseTo((80 * 0.12) / 200, 5);
    expect(util(W5, 5, "neo4j")).toBeCloseTo((80 * 0.12) / 80, 5);
    // PostgreSQL, yedek sırasında kapasitesinin dörtte üçüyle çalışır.
    expect(util(W5, 5, "postgres", { dial: "hybrid" })).toBeCloseTo((80 * 0.88 * 0.35 * 1.2) / (65 * 0.75) + (80 * 0.12) / (40 * 0.75), 5);
  });
});

describe("Haber Akışı: ayar ve kural", () => {
  const survives = (setup: Partial<Mods>) => data.waves.map((_, i) => SEEDS.every((seed) => simulateOf(id, boardOf(id, W5), i + 1, seed, setup).survived));
  it("yalnız karma yol beş dalgayı da geçer; herkese kopyalama ünlüye, açılınca toplama 2. dalgaya kadar yeter", () => {
    expect(survives({ dial: "hybrid" })).toEqual([true, true, true, true, true]);
    expect(survives({ dial: "push" })).toEqual([true, true, true, false, false]);
    expect(survives({ dial: "pull" })).toEqual([true, false, false, false, false]);
  });
  it("hattın parçalarından biri eksikse 2. dalganın kuralı bozulur, akışlar açılınca toplanır", () => {
    for (const kind of ["rabbitmq", "neo4j", "redis"] as const) {
      const f = at({ ...BASE, ...PIPE, [kind]: 0 }, 2);
      expect([f.broken, f.survived], kind).toEqual([[0], false]);
      expect(f.dbReads, kind).toBeCloseTo(at(BASE, 2).dbReads, 1);
    }
    // Yayma işçisi yoksa kuyruğu boşaltan da yoktur: dalga başlamaz.
    const noWorker = analyze(boardOf(id, { ...BASE, ...PIPE, fanout: 0 }));
    expect([noWorker.valid, noWorker.issues[0].text.includes("Yayma işçisi")]).toEqual([false, true]);
    expect(at({ ...BASE, ...PIPE }, 2).broken).toEqual([]);
    expect(level.rules[0].damage).toBe("late");
  });
  it("yan yana duran parçalar hat sayılmaz: işçi RabbitMQ'dan, Neo4j işçiden bağlantı ister, akışlar Redis'e yazılır", () => {
    const whole = boardOf(id, { ...BASE, ...PIPE });
    const noGraph = cut(whole, /^fanout/, /^neo4j/);
    expect(analyze(noGraph).idle).toEqual(["neo4j-1"]);
    expect(forecastOf(id, noGraph, 2).broken).toEqual([0]);
    const noJobs = cut(whole, /^rabbitmq/, /^fanout/);
    const board = { ...noJobs, links: [...noJobs.links, { from: "rabbitmq-1", to: "postgres-1" }] };
    expect(analyze(board).idle).toEqual(expect.arrayContaining(["fanout-1", "neo4j-1"]));
    expect(analyze(board).valid).toBe(false);
    const nowhere = cut(whole, /^fanout/, /^redis/);
    expect(analyze(nowhere)).toMatchObject({ valid: true, idle: ["redis-1"] });
    expect(analyze(nowhere).issues[0].text).toMatch(/Redis.*Yayma işçisi/);
    for (const seed of SEEDS) expect(simulateOf(id, nowhere, 2, seed).broken, `tohum ${seed}`).toEqual([0]);
  });
});

describe("Haber Akışı: kart ve yıldız", () => {
  const { run } = designOf(id);
  it("yalnız etkin kullanıcılar kartı kopyaları %40 azaltır, okumalara dokunmaz", () => {
    const [plain, card] = [at(W5, 4), at(W5, 4, { cards: ["active"] })];
    expect(card.loads["fanout-1"].util / plain.loads["fanout-1"].util).toBeCloseTo(0.6, 5);
    expect(card.dbReads).toBe(plain.dbReads);
    expect(level.cards[0].benefit).toContain("%40");
  });
  it("akış uzunluğu kartı önbellek isabetini 5 puan artırır; akış açılınca toplanıyorsa veritabanını rahatlatmaz", () => {
    const mods = applyMods(baseMods(data.cacheHit), "feed200", level);
    expect(Math.round(mods.cacheHit * 100)).toBe(Math.round(data.cacheHit * 100) + 5); // ekranda yazan isabet de budur
    // 5. dalga: okumaların %35'i değil %30'u veritabanına iner; ayar "karma" iken her biri 1,2 kat
    expect(at(W5, 5, { cacheHit: mods.cacheHit }).dbReads / at(W5, 5).dbReads).toBeCloseTo(0.3 / 0.35, 2);
    expect(at(W5, 5).latencyMs - at(W5, 5, { cacheHit: mods.cacheHit }).latencyMs).toBeGreaterThan(20);
    expect(at(W5, 3, { cacheHit: mods.cacheHit, dial: "pull" }).dbReads).toBe(at(W5, 3, { dial: "pull" }).dbReads);
    expect(level.cards[1].benefit).toContain("+5 puan");
  });
  it("kartlar kendi parçasını ister", () => {
    const own = (build: Build) => eligibleCards(boardOf(id, build), []).filter((c) => level.cards.some((x) => x.id === c));
    expect(own({ node: 1, postgres: 1 })).toEqual([]);
    expect(own({ ...BASE })).toEqual(["feed200"]);
    expect(own(W5)).toEqual(["active", "feed200"]);
  });
  it("üçüncü yıldız: örnek koşuda işçi %76 dolu; ikinci işçi yıldızı getirir ama ikincisini götürür, kart ikisini de bırakır", () => {
    const two = run.map((step, i) => (i === 3 ? { ...step, fanout: 1 } : step));
    const end = (steps: readonly Build[], seed: number, cards?: string[]) => playRun(id, steps, seed, cards).at(-1)!.run;
    for (const seed of SEEDS) {
      expect(starsOf(end(run, seed))).toEqual([true, true, false]);
      expect(starsOf(end(two, seed))).toEqual([true, false, true]);
      expect(starsOf(end(run, seed, ["funding", "active"]))).toEqual([true, true, true]);
    }
    expect([end(run, 1).spent, end(two, 1).spent]).toEqual([310, 335]);
    expect(util(W5, 4, "fanout", { cards: ["active"] })).toBeLessThan(0.5);
    expect(level.stars.third.text).toContain("%50");
  });
});

describe("Haber Akışı: ilk kaybedilen dalga", () => {
  it("belgedeki kaybeden kurulumlar, yazan dalgadan önceki dalgaları geçer", () => {
    for (const { name, build, wave } of designOf(id).loses)
      for (let w = 1; w < wave; w++) expect(forecastOf(id, boardOf(id, build), w).survived, `${name}, dalga ${w}`).toBe(true);
  });
});

it("Haber Akışı: Cassandra ile başlayan da kurtulur: 1. dalganın ödülü 2. dalganın eksiğine yeter", () => {
  const start: Build = { node: 1, cassandra: 1, redis: 1, ...PIPE };
  const more: Build = { haproxy: 1, node: 1 };
  for (const seed of SEEDS) {
    const steps = playRun(id, [start, more], seed);
    expect(steps.map((s) => s.run.history.at(-1)!.survived), `tohum ${seed}`).toEqual([true, true]);
    expect(steps[0].run.budget).toBe(data.waves[0].reward);
  }
});

describe("Haber Akışı: metindeki sayılar", () => {
  it("giriş, dalga verisindeki sayıları söyler", () => {
    const { requests, spike, readShare } = data.waves[4];
    const intro = level.story.intro.map((l) => l.text).join(" ");
    for (const part of [`saniyede ${wholeRate((requests / 10) * spike)} istek`, `$${data.budget}`, `${data.waves.length} dalga`, `${data.latencyGoalMs} ms`]) expect(intro).toContain(part);
    expect(Math.round(readShare * 10)).toBe(9);
  });
});
