import { describe, expect, it } from "vitest";
import { wholeRate } from "@/components/game/levelInfo";
import { analyze, type Board } from "@/lib/game/board";
import { eligibleCards } from "@/lib/game/cards";
import type { ComponentKind } from "@/lib/game/components";
import { level as built } from "@/lib/game/levels/web-crawler";
import { starsOf } from "@/lib/game/levels/stars";
import type { Build } from "@/lib/game/levels/types";
import type { Mods } from "@/lib/game/simulation";
import { boardOf, checkLevel, designOf, finalBuild, forecastOf, playRun, simulateOf, SEEDS } from "./kit";

checkLevel(built);

/** Beklenen sayılar elle hesaplandı: docs/arena/levels/18-web-crawler.md → "Load model". */
const level = built!;
const { data } = level;
const id = "web-crawler";
const { run } = designOf(id);
const LAST: Build = finalBuild(id, run);
const at = (build: Build, wave: number, setup?: Partial<Mods>) => forecastOf(id, boardOf(id, build), wave, setup);
const util = (build: Build, wave: number, kind: ComponentKind, setup?: Partial<Mods>) => at(build, wave, setup).loads[`${kind}-1`]?.util;

describe("Web Tarayıcı: yük", () => {
  // 4. dalga: 380 / 10 × 1,15 = 43,7 sayfa
  const PAGES = 43.7;
  it("sayfa zincirin her halkasından geçer: URL sırası ikişer, görülenler kümesi altışar iş görür", () => {
    expect(util(LAST, 4, "frontier")).toBeCloseTo((PAGES * 2) / 250, 5);
    expect(util(LAST, 4, "fetcher")).toBeCloseTo(PAGES / 6 / 15, 5);
    expect(util(LAST, 4, "parser")).toBeCloseTo(PAGES / 2 / 35, 5);
    expect(util(LAST, 4, "seen-set")).toBeCloseTo((PAGES * 6) / 500, 5);
    expect(util(LAST, 4, "minio")).toBeCloseTo(PAGES / 300, 5);
  });
  it("Elasticsearch on sayfanın dokuzunu yazar, yirmide biri kadar arama yanıtlar", () => {
    expect(util(LAST, 4, "elasticsearch")).toBeCloseTo((PAGES * 0.05) / 60 + (PAGES * 0.9) / 90, 5);
  });
  it("Kafka belgeleri toplu yazdırır: dizinin yazmaları yarıya iner", () => {
    const fed = { ...LAST, kafka: 1 };
    expect(util(fed, 4, "kafka")).toBeCloseTo((PAGES * 0.9) / 400, 5);
    expect(util(fed, 4, "elasticsearch")).toBeCloseTo((PAGES * 0.05) / 60 + (PAGES * 0.45) / 90, 5);
  });
  it("görülenler kümesi yokken aynı sayfa yine okunur: normalde %30, kopya sitelerde %60 fazla, takvimde dört kat", () => {
    const blind = { ...LAST, "seen-set": 0 };
    expect([1, 2, 3, 4, 5].map((w) => util(blind, w, "parser")! / util(LAST, w, "parser")!)).toEqual([1.3, 1.6, 1.3, 4, 1.3].map((n) => expect.closeTo(n, 5)));
  });
  it("DNS önbelleği yokken indirmek %30, DNS yavaşken %120 uzun sürer; yavaş site %20 ekler", () => {
    const slow = { ...LAST, "dns-cache": 0 };
    expect([1, 2, 3, 4].map((w) => util(slow, w, "fetcher")! / util(LAST, w, "fetcher")!)).toEqual([1.3, 1.3, 2.2, 1.3].map((n) => expect.closeTo(n, 5)));
    expect(util(LAST, 1, "fetcher")).toBeCloseTo((10 * 1.2) / 6 / 15, 5);
  });
});

describe("Web Tarayıcı: bağlantılar", () => {
  const whole = boardOf(id, LAST);
  const cut = (test: (from: string, to: string) => boolean, ...links: Board["links"]): Board => ({ ...whole, links: [...whole.links.filter((l) => !test(l.from, l.to)), ...links] });
  const text = (board: Board) => analyze(board).issues.map((i) => i.text).join(" ");
  const kind = (name: string) => (x: string) => x.startsWith(`${name}-`);
  it("döngü tahtada kapanır: görülenler kümesi yeni linkleri URL sırasına yollar", () => {
    expect(whole.links).toContainEqual(expect.objectContaining({ from: "seen-set-1", to: "frontier-1" }));
    const board = cut((from) => from === "seen-set-1");
    expect(analyze(board).idle).toContain("seen-set-1");
    expect(text(board)).toContain("Görülenler kümesi işe yaramıyor: ondan URL sırası (frontier) parçasına bağlantı çizin.");
    expect(forecastOf(id, board, 4).broken).toEqual([2]);
  });
  it("ayrıştırıcı yalnız indiriciden sayfa alır", () => {
    const board = cut((from, to) => kind("fetcher")(from) && kind("parser")(to));
    expect(analyze(board).valid && forecastOf(id, board, 1).survived).toBe(false);
    expect(text(board)).toContain("Ayrıştırıcı");
  });
  it("sayfaları depoya indirici de ayrıştırıcı da yazabilir; ikisi de yazmazsa kayıt yoktur", () => {
    for (const writer of ["fetcher", "parser"]) expect(forecastOf(id, cut((from, to) => to === "minio-1" && !kind(writer)(from)), 1).broken, writer).toEqual([]);
    expect(forecastOf(id, cut((_, to) => to === "minio-1"), 1).broken).toEqual([0]);
  });
  it("Elasticsearch ayrıştırıcıdan ya da Kafka'dan beslenir", () => {
    expect(forecastOf(id, cut((from, to) => to === "elasticsearch-1" && !kind("parser")(from)), 1).broken).toEqual([]);
    const lonely = cut((from, to) => to === "elasticsearch-1" && kind("parser")(from));
    expect(analyze(lonely).idle).toContain("elasticsearch-1");
  });
  it("DNS önbelleği indiriciye bağlı değilse işe yaramaz", () => {
    const board = cut((from) => from === "dns-cache-1", { from: "dns-cache-1", to: "parser-1" });
    expect(analyze(board).idle).toContain("dns-cache-1");
    expect(text(board)).toContain("DNS önbelleği işe yaramıyor: onu Sayfa indirici parçasına bağlayın.");
  });
  it("çizim sırası sonucu değiştirmez", () => {
    const flip = { ...whole, links: [...whole.links].reverse() };
    for (let w = 1; w <= 5; w++) expect(forecastOf(id, flip, w).latencyMs, `dalga ${w}`).toBe(forecastOf(id, whole, w).latencyMs);
  });
});

describe("Web Tarayıcı: tuzaklar", () => {
  it("Redis ve Nginx hiçbir yükü azaltmaz", () => {
    for (const trap of ["redis", "nginx"] as const)
      for (const k of ["frontier", "fetcher", "parser", "elasticsearch"] as const) expect(util({ ...LAST, [trap]: 1 }, 3, k), `${trap}, ${k}`).toBe(util(LAST, 3, k));
  });
  it("Cassandra sayfaları saklar ama içlerinde aranamaz: daha ilk dalga kaybedilir", () => {
    expect(at({ ...run[0], elasticsearch: 0, cassandra: 1 }, 1)).toMatchObject({ survived: false, broken: [1] });
  });
});

describe("Web Tarayıcı: kart ve yıldız", () => {
  it("önemli sayfalar önce gelince bütün zincire %20 daha az sayfa düşer", () => {
    const setup = { cards: ["importance"] };
    for (const k of ["frontier", "fetcher", "parser", "seen-set", "minio"] as const) expect(util(LAST, 4, k, setup)! / util(LAST, 4, k)!, k).toBeCloseTo(0.8, 5);
    // aramalar aynı kalır, belgeler azalır
    expect(util(LAST, 4, "elasticsearch", setup)).toBeCloseTo((43.7 * 0.05) / 60 + (43.7 * 0.8 * 0.9) / 90, 5);
    expect(level.cards[0].benefit).toContain("%20");
  });
  it("iletişim sayfası her dalgada yalnız indiricilerin yükünü %15 azaltır ve beklemeyi kısaltır", () => {
    const setup = { cards: ["contact"] };
    // 5. dalgada ilk indirici arızalı: ikinciye bakılır
    const second = (w: number, cards: string[]) => at(LAST, w, { cards }).loads["fetcher-2"].util;
    for (let w = 2; w <= 5; w++) {
      expect(second(w, ["contact"]) / second(w, []), `dalga ${w}`).toBeCloseTo(0.85, 5);
      expect(at(LAST, w, setup).latencyMs, `dalga ${w}`).toBeLessThan(at(LAST, w).latencyMs);
      expect(util(LAST, w, "parser", setup)).toBe(util(LAST, w, "parser"));
    }
    expect(level.cards[1].benefit).toContain("%15");
  });
  it("kartlar ilk dalganın parçalarıyla gelir", () => {
    expect(eligibleCards(boardOf(id, run[0]), []).filter((c) => level.cards.some((x) => x.id === c))).toEqual(["importance", "contact"]);
  });
  it("üçüncü yıldız: tek indirici ve DNS önbelleğiyle görülenler kümesine ilk dalgada yer açılır, yine $290", () => {
    const early: Build[] = [{ elasticsearch: 1, frontier: 1, minio: 1, parser: 1, fetcher: 1, "dns-cache": 1, "seen-set": 1 }, { fetcher: 1 }, { fetcher: 1 }, { fetcher: 1, parser: 1 }, { fetcher: 2 }];
    for (const seed of SEEDS) {
      const [late, soon] = [run, early].map((steps) => playRun(id, steps, seed).at(-1)!.run);
      expect(starsOf(late), `tohum ${seed}`).toEqual([true, true, false]);
      expect(starsOf(soon), `tohum ${seed}`).toEqual([true, true, true]);
      expect([late.spent, soon.spent]).toEqual([290, 290]);
    }
  });
});

describe("Web Tarayıcı: ilk kaybedilen dalga", () => {
  it("belgedeki kaybeden kurulumlar, yazan dalgadan önceki dalgaları geçer", () => {
    for (const { name, build, wave } of designOf(id).loses) {
      for (let w = 1; w < wave; w++) expect(at(build, w).survived, `${name}, dalga ${w}`).toBe(true);
      for (const seed of SEEDS) expect(simulateOf(id, boardOf(id, build), wave, seed).survived, `${name}, tohum ${seed}`).toBe(false);
    }
    expect(designOf(id).loses.map((l) => l.wave)).toEqual([4, 3]);
  });
});

describe("Web Tarayıcı: metindeki sayılar", () => {
  it("giriş, dalga verisindeki sayıları söyler", () => {
    const { requests, spike } = data.waves[4];
    const intro = level.story.intro.map((l) => l.text).join(" ");
    for (const part of [`saniyede ${wholeRate((requests / 10) * spike)} istek`, `$${data.budget}`, `${data.waves.length} dalga`, `${data.latencyGoalMs} ms`]) expect(intro).toContain(part);
  });
  it("belgedeki tepe hızları dalga çubuğundaki gibi yuvarlanır", () => {
    expect(data.waves.map((w) => wholeRate((w.requests / 10) * w.spike))).toEqual([10, 19, 31, 44, 58]);
  });
});
