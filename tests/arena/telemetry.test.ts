import { describe, expect, it } from "vitest";
import { wholeRate } from "@/components/game/levelInfo";
import { analyze, type Board } from "@/lib/game/board";
import { SPECS, type ComponentKind } from "@/lib/game/components";
import { EVENTS } from "@/lib/game/events";
import { starsOf } from "@/lib/game/levels/stars";
import type { Build, RunFacts } from "@/lib/game/levels/types";
import { level as built } from "@/lib/game/levels/telemetry";
import { baseMods } from "@/lib/game/simulation";
import { boardOf, checkLevel, designOf, expectWins, finalBuild, forecastOf, playRun, SEEDS, simulateOf } from "./kit";

checkLevel(built);

/** Beklenen sayılar elle hesaplandı: docs/arena/levels/13-telemetry.md → "Load model". */
const level = built!;
const id = level.id;
const { run } = designOf(id);
const START: Build = { collector: 1, influxdb: 1 };
const FULL = finalBuild(id, run);
const at = (wave: number, build: Build = FULL, cards: string[] = []) => forecastOf(id, boardOf(id, build), wave, { cards });
/** Veritabanının doluluğu: okuma 30, yazma 150 /sn. */
const store = (reads: number, writes: number) => reads / 30 + writes / 150;
const util = (wave: number, build?: Build, cards?: string[]) => at(wave, build, cards).loads["influxdb-1"].util;

describe("Cihaz Telemetrisi: yük", () => {
  it("1. dalga: 40 istek, 5 sorgu ve 38 yazma", () => {
    const f = at(1, START);
    expect([f.loads.client.load, f.dbReads, f.loads["collector-1"].load]).toEqual([40, 5, 38]);
    expect(util(1, START)).toBeCloseTo(store(5, 38), 5);
    // 60 ms sabit + 18 ms · %42 / %58
    expect(f.latencyMs).toBe(73);
  });
  it("özetleme olmadan her dalga sorguları %90 pahalılaştırır; özetleme bunu sıfırlar", () => {
    const raw: Build = { ...FULL, downsampler: 0 };
    expect([1, 2, 3].map((w) => at(w, raw).dbReads)).toEqual([5, 9.5, 14]);
    expect([1, 2, 3].map((w) => at(w).dbReads)).toEqual([5, 5, 5]);
  });
  it("Kafka yazmaları mağazada yazdığı gibi yarıya indirir, yeni etiket %60 artırır: 3. dalga 88 istek", () => {
    expect(SPECS.kafka.stats).toContain("−%50");
    expect(util(3)).toBeCloseTo(store(5, 88 * 0.95 * 1.6 * 0.5), 5);
    expect(util(3, { ...FULL, kafka: 0 })).toBeCloseTo(store(5, 88 * 0.95 * 1.6), 5);
    expect(at(3).loads["kafka-1"].load).toBe(83.6);
  });
  it("yavaşlayan veritabanı kapasitesinin %25'ini kaybeder", () => {
    expect(util(4)).toBeCloseTo(store(5, 132.25 * 0.95 * 0.5) / 0.75, 5);
  });
  it("alarm fırtınası kural sorgularını ikiye katlar, toplam sorgu %40 artar", () => {
    // Saniyede 3 pano + 2 kural sorgusu; fırtınada 3 + 4
    expect(at(5).dbReads).toBe(7);
    expect(at(5).dbReads / at(1).dbReads).toBeCloseTo(1.4, 5);
    expect(EVENTS.alertStorm.effect).toContain("%40");
  });
  it("toplayıcılar yükü paylaşır; Kafka ile veritabanı her ölçümü görür: 5. dalga 174 istek", () => {
    const f = at(5);
    expect([f.loads["collector-1"].load, f.loads["kafka-1"].load]).toEqual([82.6, 165.3]); // ekranda bir ondalık basamak
    expect(f.loads["collector-1"].util).toBeCloseTo((174 * 0.95) / 2 / 100, 5);
    expect(f.loads["kafka-1"].util).toBeCloseTo((174 * 0.95) / 400, 5);
    expect(util(5)).toBeCloseTo(store(7, 174 * 0.95 * 0.5), 5);
  });
});

describe("Cihaz Telemetrisi: kurallar", () => {
  const broken = (wave: number, gone: ComponentKind) => at(wave, { ...FULL, [gone]: 0 }).broken;
  it("toplayıcı her dalgada, alarm motoru 2. ve 5. dalgada, Kafka 4. dalgada aranır", () => {
    expect([1, 2, 3, 4, 5].map((w) => broken(w, "alerting"))).toEqual([[], [1], [], [], [3]]);
    expect([1, 2, 3, 4, 5].map((w) => broken(w, "kafka"))).toEqual([[], [], [], [2], []]);
    expect([1, 2, 3, 4, 5].map((w) => broken(w, "collector"))).toEqual([[0], [0, 1], [0], [0], [0]]);
  });
  it("zarar türleri: kayıp ölçüm ve geç kalan alarm", () => expect(level.rules.map((r) => r.damage)).toEqual(["lost", "late", "lost", "late"]));

  /** Yardımcıyı yalnız verilen parçaya bağlar. */
  const moved = (kind: ComponentKind, to: string): Board => {
    const board = boardOf(id, FULL);
    const own = `${kind}-1`;
    return { ...board, links: [...board.links.filter((l) => l.from !== own && l.to !== own), { from: own, to }] };
  };
  it("alarm motoru Kafka'ya ya da toplayıcıya bağlıyken işe yaramaz: 2. dalga kaybedilir", () => {
    for (const to of ["kafka-1", "collector-1"]) {
      expect(forecastOf(id, moved("alerting", to), 2).broken, to).toEqual([1]);
      expect(analyze(moved("alerting", to)).issues.map((i) => i.text).join(" "), to).toContain("InfluxDB");
    }
    expect(forecastOf(id, moved("alerting", "influxdb-1"), 2).broken).toEqual([]);
  });
  it("ölçümler veritabanına varmıyorsa toplayıcı da Kafka da çalışmış sayılmaz", () => {
    const board = boardOf(id, FULL);
    /** Parçadan çıkan bağlantıların yerine yalnız verileni koyar. */
    const only = (from: string[], to: string): Board => ({ ...board, links: [...board.links.filter((l) => !from.includes(l.from)), ...from.map((f) => ({ from: f, to }))] });
    const nowhere = only(["collector-1", "collector-2"], "alerting-1");
    expect([analyze(nowhere).valid, analyze(nowhere).idle]).toEqual([false, expect.arrayContaining(["collector-1", "collector-2", "kafka-1"])]);
    const aside = only(["kafka-1"], "downsampler-1");
    expect(analyze(aside).valid).toBe(false);
    expect(analyze(aside).issues.map((i) => i.text).join(" ")).toContain("InfluxDB");
    // Kafka yalnız alarm motorundan beslenince 4. dalga kaybedilir
    const fedByAlerts: Board = { ...board, links: [...board.links.filter((l) => l.to !== "kafka-1"), { from: "alerting-1", to: "kafka-1" }] };
    expect(analyze(fedByAlerts).idle).toEqual(["kafka-1"]);
    expect(forecastOf(id, fedByAlerts, 4).broken).toEqual([2]);
  });
  it("özetleme görevi veritabanına bağlı değilken sorguları küçültmez", () => {
    expect(forecastOf(id, moved("downsampler", "kafka-1"), 3).dbReads).toBe(14);
    expect(forecastOf(id, moved("downsampler", "influxdb-1"), 3).dbReads).toBe(5);
  });
});

describe("Cihaz Telemetrisi: kartlar ve yıldızlar", () => {
  it("\"Gereksiz etiketleri sil\" etiket patlamasını siler, başka dalgaya dokunmaz", () => {
    expect(util(3, FULL, ["labels"])).toBeCloseTo(store(5, 88 * 0.95 * 0.5), 5);
    for (const w of [1, 2, 4, 5]) expect(util(w, FULL, ["labels"])).toBe(util(w));
  });
  it("\"500'lük paketler\" yazma yükünü %20 azaltır, sorgulara dokunmaz", () => {
    expect(util(5, FULL, ["batch500"])).toBeCloseTo(store(7, 174 * 0.95 * 0.5 * 0.8), 5);
    expect(at(5, FULL, ["batch500"]).dbReads).toBe(7);
  });
  it("üçüncü yıldız: örnek kurulum kartsız alamaz; yazmayı ya da sorguyu hafifleten tek kart yeter", () => {
    const third = (history: RunFacts["history"]) => level.stars.third.ok({ spent: 0, history, rightAnswers: 0, cards: [], dial: "", n: () => 0 });
    /** Kart, 4. dalgadan önce alınmış sayılır. */
    const star = (setup: Parameters<typeof simulateOf>[4], seed: number) => third(run.map((_, i) => simulateOf(id, boardOf(id, finalBuild(id, run.slice(0, i + 1))), i + 1, seed, i < 3 ? {} : setup)));
    const tuned = { ...baseMods(level.data.cacheHit), dbRead: 15, dbWrite: 8 };
    expect(SEEDS.map((s) => star({}, s))).not.toContain(true);
    expect(SEEDS.map((s) => star({ cards: ["batch500"] }, s))).not.toContain(false);
    expect(SEEDS.map((s) => star(tuned, s))).not.toContain(false);
    expect([120, 121].map((latencyMs) => third([{ ...at(1), latencyMs }]))).toEqual([true, false]);
    expect(level.stars.third.text).toContain("120 ms");
  });
  it("3. dalgada panelin önerdiği tek parça, Kafka, yeter; özetleme 4. dalgada gerekir", () => {
    const steps: Build[] = [START, { alerting: 1 }, { kafka: 1 }];
    for (const seed of SEEDS) expect(playRun(id, steps, seed).every(({ run: r }) => r.history.at(-1)!.survived), `tohum ${seed}`).toBe(true);
    expect(util(3, { ...START, alerting: 1, kafka: 1 })).toBeCloseTo(store(14, 88 * 0.95 * 1.6 * 0.5), 5);
    expect(SEEDS.map((s) => simulateOf(id, boardOf(id, { ...FULL, downsampler: 0 }), 4, s).survived)).not.toContain(true);
  });
  it("ikinci yol: Cassandra ilk dalgadan alınır, kartsız bütün tohumlarda kazanır; özetleme olmadan kaybeder", () => {
    const wide: Build[] = [{ collector: 1, cassandra: 1 }, { alerting: 1 }, { downsampler: 1, kafka: 1 }, { collector: 1 }, {}];
    expectWins(id, wide);
    expect(playRun(id, wide).at(-1)!.run.spent).toBe(180);
    expect(at(4, { ...finalBuild(id, wide), downsampler: 0 }).survived).toBe(false);
  });
  it("örnek kurulum iki karttan biriyle her tohumda üç yıldız alır", () => {
    for (const seed of SEEDS)
      for (const cards of [[undefined, "batch500"], ["dbTune"]]) {
        const { run: r } = playRun(id, run, seed, cards).at(-1)!;
        expect(starsOf(r), `${cards.at(-1)}, tohum ${seed}`).toEqual([true, true, true]);
      }
  });
});

it("Cihaz Telemetrisi: giriş, son dalganın sayılarını söyler", () => {
  const last = level.data.waves.at(-1)!;
  expect(level.story.intro[0].text).toContain(`saniyede ${wholeRate((last.requests / 10) * last.spike)} istek`);
  expect(level.story.intro[0].text).toContain(`100 isteğin ${Math.round((1 - last.readShare) * 100)}'i yazma`);
});
