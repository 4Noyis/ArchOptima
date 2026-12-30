import { describe, expect, it } from "vitest";
import { wholeRate } from "@/components/game/levelInfo";
import { analyze, type Board } from "@/lib/game/board";
import { eligibleCards } from "@/lib/game/cards";
import { SPECS, type ComponentKind } from "@/lib/game/components";
import { level as built } from "@/lib/game/levels/video";
import { starsOf } from "@/lib/game/levels/stars";
import type { Build } from "@/lib/game/levels/types";
import type { Mods } from "@/lib/game/simulation";
import { boardOf, checkLevel, designOf, finalBuild, forecastOf, playRun, simulateOf, SEEDS } from "./kit";

checkLevel(built);

/** Beklenen sayılar elle hesaplandı: docs/arena/levels/16-video.md → "Load model". */
const level = built!;
const { data } = level;
const id = "video";
const { run } = designOf(id);
const LAST: Build = finalBuild(id, run);
const at = (build: Build, wave: number, setup?: Partial<Mods>) => forecastOf(id, boardOf(id, build), wave, setup);
const util = (build: Build, wave: number, kind: ComponentKind, setup?: Partial<Mods>) => at(build, wave, setup).loads[`${kind}-1`]?.util;

describe("Video Platformu: yük", () => {
  // 5. dalga: 1300 / 10 × 1,25 = 162,5 istek; yarısı (81,25) liste ve başlık, yarısı yayın. Yayınların %75'i popüler, yüklemeler %2
  const HALF = 81.25;
  it("görüntü sunuculardan ve HAProxy'den geçmez: ikisi de isteklerin yarısını görür", () => {
    expect(util(LAST, 5, "haproxy")).toBeCloseTo(HALF / 250, 5);
    expect(util(LAST, 5, "node")).toBeCloseTo(HALF / 4 / 30, 5);
    expect(util(LAST, 5, "redis")).toBeCloseTo(HALF / 600, 5);
  });
  it("popüler yayınlar CDN'den, kalanı yayın sunucusundan gider; yayın sunucusu depodan okur", () => {
    expect(util(LAST, 5, "cdn")).toBeCloseTo((HALF * 0.75) / 5000, 5);
    expect(util(LAST, 5, "stream-origin")).toBeCloseTo((HALF * 0.25) / 80, 5);
    // yükleme başına depoya dört dosya: 162,5 × 0,02 × 4 = 13
    expect(util(LAST, 5, "minio")).toBeCloseTo((HALF * 0.25 + 13) / 300, 5);
  });
  it("yükleme yolu: izin ve kuyruk yükleme başına bir, kodlayıcı iki iş taşır; kuyruk işi 20 saniyeye yayar", () => {
    expect(util(LAST, 5, "presigner")).toBeCloseTo(3.25 / 150, 5);
    expect(util(LAST, 5, "rabbitmq")).toBeCloseTo(3.25 / 200, 5);
    expect(util(LAST, 5, "encoder")).toBeCloseTo(6.5 / 2 / 2 / 3, 5);
  });
  it("MySQL kaçan okumaları, yazmaları ve yükleme kayıtlarını taşır", () => {
    // isabet 0,75 + 0,15 (sıcak anahtar)
    expect(util(LAST, 5, "mysql")).toBeCloseTo((HALF * 0.97 * 0.1) / 50 + (HALF * 0.03 + 3.25) / 30, 5);
  });
  it("yükleme izni olmadan videolar sunucudan geçer: sınav haftasında yük %80 artar", () => {
    expect(util({ ...LAST, presigner: 0 }, 2, "node")! / util(LAST, 2, "node")!).toBeCloseTo(1.8, 5);
  });
});

describe("Video Platformu: CDN, ayar ve fatura", () => {
  const bills = (dial: string, cards: string[] = []) => data.waves.map((_, i) => at(LAST, i + 1, { dial, cards }).bill ?? 0);
  it("fatura ayarın dağıttığı kadardır; son dalgada ve CDN yokken kesilmez", () => {
    expect(bills("all")).toEqual([20, 20, 20, 20, 0]);
    expect(bills("popular")).toEqual([6, 6, 6, 6, 0]);
    expect(bills("none")).toEqual([0, 0, 0, 0, 0]);
    expect(at({ ...LAST, cdn: 0 }, 3).bill ?? 0).toBe(0);
    for (const [option, amount] of [["all", "$20"], ["popular", "$6"]]) expect(level.dial!.options.find((o) => o.id === option)!.effect).toContain(amount);
  });
  it("ayar yayınları böler: her şey, yalnız popüler, hiçbir şey", () => {
    // 3. dalga: 71,3 istek, 35,65 yayın, yarısı popüler
    expect(util(LAST, 3, "stream-origin", { dial: "all" })).toBe(0);
    expect(util(LAST, 3, "stream-origin", { dial: "popular" })).toBeCloseTo(17.825 / 80, 5);
    expect(util(LAST, 3, "stream-origin", { dial: "none" })).toBeCloseTo(35.65 / 80, 5);
  });
  it("“Hiçbir şey” yalnız herkesin aynı videoyu açtığı dalgaları kaybettirir", () => {
    expect(data.waves.map((_, i) => at(LAST, i + 1, { dial: "none" }).broken)).toEqual([[], [], [3], [], [4]]);
    for (const dial of ["all", "popular"]) for (let w = 1; w <= 5; w++) expect(at(LAST, w, { dial }).survived, `${dial}, dalga ${w}`).toBe(true);
  });
  it("CDN'siz kurulum her tohumda 3. dalgada kaybeder; belgede yazan dalgadan öncesini geçer", () => {
    for (const { name, build, wave } of designOf(id).loses) {
      for (let w = 1; w < wave; w++) expect(at(build, w).survived, `${name}, dalga ${w}`).toBe(true);
      for (const seed of SEEDS) expect(simulateOf(id, boardOf(id, build), wave, seed).survived, `${name}, tohum ${seed}`).toBe(false);
    }
    expect(designOf(id).loses.map((l) => l.wave)).toEqual([3, 2]);
  });
});

describe("Video Platformu: bağlantılar", () => {
  const whole = boardOf(id, LAST);
  const cut = (test: (from: string, to: string) => boolean): Board => ({ ...whole, links: whole.links.filter((l) => !test(l.from, l.to)) });
  const errors = (board: Board) => analyze(board).issues.filter((i) => i.level === "error").map((i) => i.text).join(" ");
  it("belgedeki oklar tahtaya çizilir", () => {
    for (const [from, to] of [["client", "stream-origin-1"], ["cdn-1", "stream-origin-1"], ["client", "minio-1"], ["minio-1", "rabbitmq-1"], ["rabbitmq-1", "encoder-1"], ["encoder-2", "minio-1"], ["stream-origin-1", "minio-1"]])
      expect(whole.links, `${from} → ${to}`).toContainEqual(expect.objectContaining({ from, to }));
  });
  it("yalnız sunucuya bağlı yayın sunucusu yayın yapmaz", () => {
    const board = cut((from, to) => to === "stream-origin-1" && !from.startsWith("node"));
    expect(analyze(board).idle).toContain("stream-origin-1");
    expect(forecastOf(id, board, 1).broken).toContain(0);
  });
  it("depoya bağlı olmayan yayın sunucusu izletemez", () => {
    expect(forecastOf(id, cut((from, to) => from === "stream-origin-1" && to === "minio-1"), 1).broken).toContain(0);
  });
  it("kuyruktan okumayan ya da depoya yazmayan kodlayıcı dalgayı başlatmaz, uyarı parçayı söyler", () => {
    for (const board of [cut((from, to) => from === "rabbitmq-1" && to.startsWith("encoder")), cut((from, to) => from.startsWith("encoder") && to === "minio-1")]) {
      expect(analyze(board).valid).toBe(false);
      expect(errors(board)).toMatch(/kodlayıcı/i);
    }
  });
});

describe("Video Platformu: kart ve yıldız", () => {
  it("istendikçe kodlamak yalnız kodlayıcının yükünü %30 azaltır", () => {
    const setup = { cards: ["onDemand"] };
    expect(util(LAST, 2, "encoder", setup)! / util(LAST, 2, "encoder")!).toBeCloseTo(0.7, 5);
    for (const kind of ["node", "mysql", "minio", "rabbitmq"] as const) expect(util(LAST, 2, kind, setup), kind).toBe(util(LAST, 2, kind));
    expect(level.cards[0].benefit).toContain("%30");
  });
  it("gece doldurulan CDN 10 puan fazla yayın taşır ve $2 az keser", () => {
    const setup = { dial: "popular", cards: ["offPeak"] };
    // 4. dalga: 51,6 yayın; popüler pay %35 → %45
    expect(util(LAST, 4, "stream-origin", setup)).toBeCloseTo((51.6 * 0.55) / 80, 5);
    expect(util(LAST, 4, "cdn", setup)).toBeCloseTo((51.6 * 0.45) / 5000, 5);
    expect(at(LAST, 4, setup).bill).toBe(4);
    expect(at(LAST, 4, { ...setup, dial: "all" }).bill).toBe(18);
    expect(at(LAST, 4, { ...setup, dial: "none" })).toEqual(at(LAST, 4, { dial: "none" }));
  });
  it("kartlar parçalarını ister", () => {
    const own = (build: Build) => eligibleCards(boardOf(id, build), []).filter((c) => level.cards.some((x) => x.id === c));
    expect(own(run[0])).toEqual(["onDemand"]);
    expect(own(LAST)).toEqual(["onDemand", "offPeak"]);
  });
  it("örnek koşu üç yıldız alır, faturaları toplam $12 tutar", () => {
    for (const seed of SEEDS) {
      const end = playRun(id, run, seed).at(-1)!.run;
      expect(starsOf(end), `tohum ${seed}`).toEqual([true, true, true]);
      expect(end.spent).toBe(417);
      expect(end.history.reduce((sum, w) => sum + (w.bill ?? 0), 0)).toBe(12);
    }
  });
  it("üçüncü yıldızı ayar belirler: 2. dalgadan beri popüler $18, 3. dalgadan beri her şey $40", () => {
    const end = playRun(id, run).at(-1)!.run;
    const star = (from: number, dial: string) => {
      const history = data.waves.map((_, i) => at(i + 1 >= from ? LAST : { ...LAST, cdn: 0 }, i + 1, { dial }));
      return [history.reduce((sum, w) => sum + (w.bill ?? 0), 0), level.stars.third.ok({ ...end, n: () => 0, history } as never)];
    };
    expect(star(2, "popular")).toEqual([18, true]);
    expect(star(3, "all")).toEqual([40, false]);
    expect(level.stars.third.text).toContain("$20");
  });
  it("ilk dalganın parasıyla CDN alınamaz: zorunlu parçalardan $30 kalır", () => {
    const must = Object.keys(run[0]).filter((kind) => kind !== "presigner") as ComponentKind[];
    expect(data.budget - must.reduce((sum, kind) => sum + SPECS[kind].cost, 0)).toBe(30);
    expect(SPECS.cdn.cost).toBe(50);
  });
});

describe("Video Platformu: metindeki sayılar", () => {
  it("giriş, dalga verisindeki sayıları söyler", () => {
    const { requests, spike } = data.waves[4];
    const intro = level.story.intro.map((l) => l.text).join(" ");
    for (const part of [`saniyede ${wholeRate((requests / 10) * spike)} istek`, `$${data.budget}`, `${data.waves.length} dalga`, `${data.latencyGoalMs} ms`]) expect(intro).toContain(part);
  });
  it("belgedeki tepe hızları dalga çubuğundaki gibi yuvarlanır", () => {
    expect(data.waves.map((w) => wholeRate((w.requests / 10) * w.spike))).toEqual([20, 44, 71, 103, 163]);
  });
});

it("Video Platformu: ikinci yayın sunucusu CDN'in yerini tutmaz; kayıp metni sayıya değil uzaklığa dayanır", () => {
  const two = { ...LAST, cdn: 0, "stream-origin": 2 };
  expect([3, 5].map((w) => at(two, w).broken)).toEqual([[3], [4]]);
  for (const w of [3, 5]) expect(at(two, w).bottleneck.util, `dalga ${w}`).toBeLessThan(1);
  for (const rule of [level.rules[3], level.rules[4]]) expect(rule.why).toContain("uzaktaki yayın sunucusu");
});
