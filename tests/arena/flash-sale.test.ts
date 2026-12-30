import { describe, expect, it } from "vitest";
import { wholeRate } from "@/components/game/levelInfo";
import { analyze, type Board } from "@/lib/game/board";
import type { ComponentKind } from "@/lib/game/components";
import { level as built } from "@/lib/game/levels/flash-sale";
import type { Build, RunFacts } from "@/lib/game/levels/types";
import { boardOf, checkLevel, designOf, finalBuild, forecastOf, playRun, SEEDS, simulateOf } from "./kit";

checkLevel(built);

/** Beklenen sayılar elle hesaplandı: docs/arena/levels/19-flash-sale.md → "Load model". */
const level = built!;
const id = level.id;
const { run } = designOf(id);
const after = (w: number): Build => finalBuild(id, run.slice(0, w));
const FULL = after(5);
type Setup = Parameters<typeof forecastOf>[3];
const at = (wave: number, build: Build = after(wave), setup: Setup = {}) => forecastOf(id, boardOf(id, build), wave, setup);
const util = (wave: number, part: string, build?: Build, setup?: Setup) => at(wave, build, setup).loads[part].util;
/** MySQL 50 okuma ve 30 yazma taşır /sn. */
const mysql = (reads: number, writes: number) => reads / 50 + writes / 30;
/** Kökene inen istek: CDN okumaların %30'unu (0,5 × 0,6) kenarda yanıtlar, botların %80'ini keser. */
const origin = (users: number, reads: number, bots = 0) => users * (1 - reads * 0.3) + bots * 0.2;

describe("Flaş İndirim: yük", () => {
  it("1. dalga: podlar yokken mağazalar birbirini %25 yavaşlatır; kampanya yazma payını %30'a çıkarır", () => {
    expect(util(1, "node-1")).toBeCloseTo((15 * 1.25) / 30, 5);
    expect(util(1, "mysql-1")).toBeCloseTo(mysql(15 * 0.7 * 1.25, 15 * 0.3 * 1.25), 5);
  });
  it("coşan mağaza podlar yokken yükü %60 artırır; podlar varken veritabanı işin yarısını görür", () => {
    expect(util(2, "mysql-1")).toBeCloseTo(mysql(33 * 0.8 * 0.5, 33 * 0.2 * 0.5), 5);
    expect(util(2, "mysql-1", { ...after(2), "pod-router": 0 })).toBeCloseTo(mysql(33 * 0.8 * 1.6, 33 * 0.2 * 1.6), 5);
    expect(util(2, "node-1", { ...after(2), "pod-router": 0 })).toBeCloseTo((33 * 1.6 * 0.7) / 30, 5);
  });
  it("CDN ürün sayfalarını kenarda yanıtlar ve botların %80'ini keser; yazmalara dokunmaz", () => {
    const O = origin(55.2, 0.75, 55.2 * 0.35);
    expect(util(3, "node-1")).toBeCloseTo((O * 0.7) / 2 / 30, 5);
    expect(util(3, "mysql-1")).toBeCloseTo(mysql(O * 0.75 * 0.5, 55.2 * 0.25 * 0.5), 5);
    // Pod yönlendirici ile CDN'den bütün istekler geçer
    expect([util(3, "cdn-1"), util(3, "pod-router-1")]).toEqual([expect.closeTo(74.52 / 5000, 5), expect.closeTo(74.52 / 250, 5)]);
  });
  it("Redis okumaların %60'ını veritabanından alır, bütün okumalar ona sorulur", () => {
    const f = at(3, { ...after(3), cdn: 0, redis: 1 });
    expect(f.loads["redis-1"].util).toBeCloseTo((74.52 * 0.75) / 600, 5);
    expect(f.loads["mysql-1"].util).toBeCloseTo(mysql(74.52 * 0.75 * 0.4 * 0.5, 55.2 * 0.25 * 0.5), 5);
  });
  it("kuyruk ve işçi varken satın alma sırasında yazmaların yalnız %35'i kalır; ikisinden biri yetmez", () => {
    const reads = origin(80, 0.7) * 0.7 * 0.5;
    expect(util(4, "mysql-1")).toBeCloseTo(mysql(reads, 24 * 0.35 * 0.5), 5);
    expect(util(4, "mysql-1", { ...after(4), rabbitmq: 0, "order-worker": 0 })).toBeCloseTo(mysql(reads, 24 * 0.5), 5);
    expect(util(4, "mysql-1", { ...after(4), rabbitmq: 0 })).toBeCloseTo(mysql(reads, 24 * 0.5), 5);
  });
  it("her satın alma stok sayacından ve kuyruktan geçer; işçi onları iki kat sürede yazar", () => {
    const { loads } = at(5);
    expect(["stock-counter-1", "rabbitmq-1", "order-worker-1"].map((n) => loads[n].load)).toEqual([33.6, 33.6, 16.8]);
    expect(["stock-counter-1", "rabbitmq-1", "order-worker-1"].map((n) => loads[n].util)).toEqual([33.6 / 400, 33.6 / 200, 16.8 / 20].map((x) => expect.closeTo(x, 5)));
  });
  it("son dalgada ilk sunucu çöker, kalan üçü işi paylaşır", () => {
    const { loads } = at(5);
    expect(loads["node-1"].down).toBe(true);
    expect(loads["node-2"].util).toBeCloseTo((origin(112, 0.7) * 0.7) / 3 / 30, 5);
  });
});

describe("Flaş İndirim: ayar", () => {
  it("kapalı ölçekleyici yardım etmez; açıkken sunucu yükünün %30'unu alır", () => {
    expect(level.dial?.initial).toBe("off");
    expect(util(2, "node-1", after(2), { dial: "off" })).toBeCloseTo(33 / 30, 5);
    for (const dial of ["cpu", "schedule"]) expect(util(2, "node-1", after(2), { dial }), dial).toBeCloseTo((33 * 0.7) / 30, 5);
    const bare = { ...after(3), autoscaler: 0 };
    expect(at(3, bare, { dial: "schedule" }).loads).toEqual(at(3, bare, { dial: "off" }).loads);
  });
  it("yanlış ayarla örnek kurulum kaybeder: kapalıyken 2, 4 ve 5, işlemciye bakarken yalnız 5", () => {
    const lost = (dial: string) => [1, 2, 3, 4, 5].filter((w) => SEEDS.every((seed) => !simulateOf(id, boardOf(id, after(w)), w, seed, { dial }).survived));
    expect([lost("off"), lost("cpu"), lost("schedule")]).toEqual([[2, 4, 5], [5], []]);
    expect(at(5, FULL, { dial: "cpu" }).broken).toEqual([4]);
  });
  it("ölçekleyici satılmışsa ayar kural bozmaz", () => {
    expect(at(5, { ...FULL, autoscaler: 0 }, { dial: "cpu" }).broken).toEqual([]);
  });
});

describe("Flaş İndirim: kurallar", () => {
  it("her parça kendi dalgasında aranır", () => {
    const gone = (wave: number, ...kinds: ComponentKind[]) => at(wave, { ...after(wave), ...Object.fromEntries(kinds.map((k) => [k, 0])) }).broken;
    expect(gone(2, "pod-router")).toEqual([0]);
    expect([gone(4, "stock-counter"), gone(5, "stock-counter")]).toEqual([[1], []]);
    expect([gone(4, "rabbitmq", "order-worker"), gone(5, "rabbitmq", "order-worker")]).toEqual([[], [2]]);
    expect(at(5, { node: 1, mysql: 1, "stock-counter": 1, rabbitmq: 1, "order-worker": 1 }).broken).toEqual([3]);
    expect(level.rules.map((r) => r.damage)).toEqual(["down", "duplicate", "lost", "down", "lost"]);
  });

  const without = (wave: number, cut: (l: Board["links"][number]) => boolean): Board => {
    const board = boardOf(id, after(wave));
    const links = board.links.filter((l) => !cut(l));
    expect(links.length, "kesilen bağlantı var").toBeLessThan(board.links.length);
    return { ...board, links };
  };
  it("sunuculara bağlı olmayan stok sayacı stok düşmez", () => {
    const board = without(4, (l) => l.from.startsWith("node") && l.to === "stock-counter-1");
    expect(forecastOf(id, board, 4).broken).toEqual([1]);
  });
  it("siparişi veritabanına yazamayan işçiyle dalga başlamaz; oyun eksik bağlantıyı söyler", () => {
    const f = analyze(without(5, (l) => l.from === "order-worker-1" && l.to === "mysql-1"));
    expect([f.valid, f.idle]).toEqual([false, ["order-worker-1"]]);
    expect(f.issues.map((i) => i.text)).toEqual([expect.stringContaining("ondan MySQL parçasına bağlantı çizin")]);
  });
  it("sipariş, sunuculardan da stok sayacından da kuyruğa girebilir", () => {
    for (const from of ["node", "stock-counter"]) {
      const board = without(5, (l) => l.to === "rabbitmq-1" && l.from.startsWith(from));
      expect(forecastOf(id, board, 5).broken, `${from} bağlantısı yokken`).toEqual([]);
    }
  });
});

describe("Flaş İndirim: kartlar ve yıldızlar", () => {
  it("\"İndirim için sıra numarası\" her yükü %20 azaltır", () => {
    const [plain, card] = [at(5).loads, at(5, FULL, { cards: ["virtual-queue"] }).loads];
    for (const part of ["cdn-1", "pod-router-1", "node-2", "mysql-1", "stock-counter-1", "rabbitmq-1", "order-worker-1"]) expect(card[part].util, part).toBeCloseTo(plain[part].util * 0.8, 5);
  });
  it("\"Genel prova\" ölçekleyicinin payını %40'a çıkarır; ölçekleyici kapalıysa etkisizdir", () => {
    const card: Setup = { cards: ["rehearsal"] };
    expect(util(5, "node-2", FULL, card)).toBeCloseTo((origin(112, 0.7) * 0.6) / 3 / 30, 5);
    expect(at(5, FULL, { ...card, dial: "off" }).loads).toEqual(at(5, FULL, { dial: "off" }).loads);
    expect(at(5, FULL, { ...card, dial: "cpu" }).broken, "prova geç açılan sunucuyu erken açmaz").toEqual([4]);
    expect(level.cards.map((c) => c.needs)).toEqual([undefined, ["autoscaler"]]);
  });

  const third = (history: RunFacts["history"]) => level.stars.third.ok({ spent: 0, history, rightAnswers: 0, cards: [], dial: "", n: () => 0 });
  it("üçüncü yıldız: örnek kurulum 200 ms'yi aşar; Go sunucularla aynı paraya kartsız alınır", () => {
    const go: Build[] = [run[0], { go: 1, "pod-router": 1 }, { cdn: 1 }, { autoscaler: 1, rabbitmq: 1, "order-worker": 1, "stock-counter": 1 }, { go: 1 }];
    for (const seed of SEEDS) {
      expect(third(playRun(id, run, seed).at(-1)!.run.history), `${seed}`).toBe(false);
      const end = playRun(id, go, seed).at(-1)!.run;
      expect([end.phase, third(end.history), end.spent], `${seed}`).toEqual(["won", true, 330]);
    }
    const fake = (latencyMs: number) => third([{ ...at(1), latencyMs }]);
    expect([fake(200), fake(201)]).toEqual([true, false]);
  });
  it("ikinci yıldızın sınırı örnek kurulumun fiyatı", () => expect(level.stars.spent).toBe(playRun(id, run).at(-1)!.run.spent));
  it("kuyruksuz ucuz kurulum artık son dalgada kaybeder", () => {
    const cheap: Build = { node: 4, mysql: 1, redis: 1, "pod-router": 1, autoscaler: 1, "stock-counter": 1 };
    for (const seed of SEEDS) expect(simulateOf(id, boardOf(id, cheap), 5, seed).survived, `${seed}`).toBe(false);
    expect(at(5, cheap).broken).toEqual([2]);
  });
});

it("Flaş İndirim: giriş, son dalganın sayılarını söyler", () => {
  const last = level.data.waves.at(-1)!;
  expect(level.story.intro[0].text).toContain(`Saniyede ${wholeRate((last.requests / 10) * last.spike)} istek`);
  expect(1 - last.readShare).toBeCloseTo(0.3, 5);
});
