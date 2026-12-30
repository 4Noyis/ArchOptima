import { describe, expect, it } from "vitest";
import { wholeRate } from "@/components/game/levelInfo";
import { analyze, canConnect, type Board } from "@/lib/game/board";
import { SPECS, type ComponentKind } from "@/lib/game/components";
import { level as built } from "@/lib/game/levels/release-day";
import type { Build, RunFacts } from "@/lib/game/levels/types";
import { newRun, reduceRun } from "@/lib/game/run";
import { boardOf, checkLevel, designOf, finalBuild, forecastOf, playRun, SEEDS, simulateOf } from "./kit";

checkLevel(built);

/** Beklenen sayılar elle hesaplandı: docs/arena/levels/20-release-day.md → "Load model". */
const level = built!;
const id = level.id;
const { run } = designOf(id);
const after = (w: number): Build => finalBuild(id, run.slice(0, w));
const FULL = after(5);
type Setup = Parameters<typeof forecastOf>[3];
const at = (wave: number, build: Build = after(wave), setup: Setup = {}) => forecastOf(id, boardOf(id, build), wave, setup);
const util = (wave: number, part: string, build?: Build, setup?: Setup) => at(wave, build, setup).loads[part].util;
/** PostgreSQL 65 okuma ve 40 yazma taşır /sn; okumaların %60'ını Redis yanıtlar. */
const postgres = (rate: number) => (rate * 0.8 * 0.4) / 65 + (rate * 0.2) / 40;

describe("Sürüm Günü: yük", () => {
  it("hazır tahtadaki parçalar yükü paylaşır: iki sunucu, Redis, PostgreSQL ve HAProxy", () => {
    const { loads } = at(1, finalBuild(id, []));
    expect(["node-1", "redis-1", "postgres-1", "haproxy-1"].map((n) => loads[n].util)).toEqual([25 / 2 / 30, (25 * 0.8) / 600, postgres(25), 25 / 250].map((x) => expect.closeTo(x, 5)));
  });
  it("son dalgada dört sunucu, en dolu parça PostgreSQL", () => {
    expect(util(5, "node-4")).toBeCloseTo(82.8 / 4 / 30, 5);
    expect(util(5, "postgres-1")).toBeCloseTo(postgres(82.8), 5);
  });
  it("yavaş açılan sunucular yükü %50 artırır; hazırlık denetimi bunu önler, öteki dalgada etkisizdir", () => {
    expect(util(2, "node-1")).toBeCloseTo(37.8 / 3 / 30, 5);
    expect(util(2, "node-1", { ...after(2), readiness: 0 })).toBeCloseTo((37.8 * 1.5) / 3 / 30, 5);
    expect(util(3, "node-1", { ...after(3), readiness: 0 })).toBeCloseTo(52.8 / 3 / 30, 5);
  });
  it("denetim parçaları trafik taşımaz ve gecikmeye eklenmez", () => {
    for (const part of ["rollouts-1", "canary-analysis-1", "feature-flags-1", "readiness-1"]) expect(util(5, part), part).toBe(0);
    expect(at(3).latencyMs).toBe(at(3, { ...after(3), rollouts: 0, "feature-flags": 0, readiness: 0 }).latencyMs);
  });
});

describe("Sürüm Günü: ayar", () => {
  const lost = (dial: string) => [1, 2, 3, 4, 5].filter((w) => SEEDS.every((seed) => !simulateOf(id, boardOf(id, after(w)), w, seed, { dial }).survived));
  it("%50 hatayı yarıya gösterir, bir dakikalık canary sızıntıyı kaçırır: yalnız %5 her dalgayı geçer", () => {
    expect(level.dial).toMatchObject({ on: "rollouts", initial: "50" });
    expect([lost("50"), lost("1"), lost("5")]).toEqual([[1, 4], [4], []]);
    expect([at(1, after(1), { dial: "50" }).broken, at(4, after(4), { dial: "50" }).broken, at(4, after(4), { dial: "1" }).broken]).toEqual([[1], [5], [5]]);
  });
  it("Argo Rollouts yokken ayar kilitlidir ve kural bozmaz", () => {
    const start = reduceRun(newRun(1), { type: "start", scenario: id });
    expect(reduceRun(start, { type: "dial", option: "5" }).dial).toBe("50");
    expect(reduceRun(reduceRun(start, { type: "place", kind: "rollouts" }), { type: "dial", option: "5" }).dial).toBe("5");
    expect(at(1, { ...after(1), rollouts: 0 }, { dial: "50" }).broken).toEqual([0]);
    expect(at(4, { ...after(4), rollouts: 0 }, { dial: "50" }).broken).toEqual([4]);
  });
  it("kaybettiren %50 metni sayıyı doğru verir: beşte birin yarısı on kişiden biridir", () => {
    expect(0.2 * 0.5).toBe(1 / 10);
    expect([level.rules[1].hint, level.rules[1].why]).toEqual([expect.stringContaining("kullanıcıların yarısı bunu görür"), expect.stringContaining("On kişiden biri")]);
  });
});

const without = (wave: number, cut: (l: Board["links"][number]) => boolean, ...links: [string, string][]): Board => {
  const board = boardOf(id, after(wave));
  const kept = board.links.filter((l) => !cut(l));
  expect(kept.length, "kesilen bağlantı var").toBeLessThan(board.links.length);
  return links.reduce<Board>((b, [from, to]) => {
    expect(canConnect(b, from, to), `${from} > ${to}`).toEqual({ ok: true });
    return { ...b, links: [...b.links, { from, to }] };
  }, { ...board, links: kept });
};
const from = (part: string) => (l: Board["links"][number]) => l.from === part;

describe("Sürüm Günü: kurallar", () => {
  it("her parça kendi dalgasında aranır", () => {
    const gone = (wave: number, kind: ComponentKind) => at(wave, { ...after(wave), [kind]: 0 }).broken;
    expect([gone(1, "rollouts"), gone(2, "readiness"), gone(3, "feature-flags"), gone(4, "canary-analysis"), gone(5, "canary-analysis")]).toEqual([[0], [2], [3], [4], [6]]);
    expect([gone(3, "readiness"), gone(4, "feature-flags")]).toEqual([[], []]);
    expect(level.rules.map((r) => r.damage)).toEqual(["down", "down", "down", "wrong", "down", "down", "wrong"]);
  });
  it("yeşil ortam ilk dalgayı geçirir; canary olmadığı için analiz boşta kalır ve 4. dalga kaybedilir", () => {
    const green: Build = { ...after(4), rollouts: 0, "green-env": 1 };
    expect(at(1, { ...after(1), rollouts: 0, "green-env": 1 }).broken).toEqual([]);
    expect(analyze(boardOf(id, green)).idle).toEqual(["canary-analysis-1"]);
    expect(at(4, green).broken).toEqual([4]);
  });
  it("yanlış yere bağlı parça sayılmaz", () => {
    expect(forecastOf(id, without(1, from("rollouts-1"), ["rollouts-1", "node-1"]), 1).broken, "trafiği HAProxy böler").toEqual([0]);
    expect(forecastOf(id, without(2, from("readiness-1"), ["readiness-1", "haproxy-1"]), 2).broken).toEqual([2]);
    expect(forecastOf(id, without(3, from("feature-flags-1"), ["feature-flags-1", "postgres-1"]), 3).broken).toEqual([3]);
    expect(forecastOf(id, without(4, from("canary-analysis-1"), ["canary-analysis-1", "node-1"], ["canary-analysis-1", "haproxy-1"]), 4).broken, "karşılaştıracak canary yok").toEqual([4]);
    expect(forecastOf(id, without(4, from("canary-analysis-1"), ["canary-analysis-1", "rollouts-1"]), 4).broken).toEqual([]);
  });
});

describe("Sürüm Günü: kartlar ve yıldızlar", () => {
  it("iki kart da $20 verir; yükü, gecikmeyi ve kuralları değiştirmez", () => {
    expect(level.cards.map((c) => [c.needs, c.grant])).toEqual([[undefined, { budget: 20 }], [["rollouts"], { budget: 20 }]]);
    for (const { id: card, benefit } of level.cards) {
      expect(benefit).toContain("bütçene $20 kalır");
      for (const w of [1, 2, 3, 4, 5]) expect(at(w, after(w), { cards: [card] }), `${card} ${w}`).toEqual(at(w));
      const cards = { ...playRun(id, run)[0].run, phase: "cards" as const, offer: [card] };
      const next = reduceRun(cards, { type: "pick", card });
      expect([next.budget - cards.budget, next.spent - cards.spent], card).toEqual([20, 0]);
    }
  });

  const third = (history: RunFacts["history"]) => level.stars.third.ok({ spent: 0, history, rightAnswers: 0, cards: [], dial: "", n: () => 0 });
  it("üçüncü yıldız: analiz ilk dalgada, üçüncü sunucu 3. dalgada alınınca aynı paraya gelir", () => {
    const early: Build[] = [{ rollouts: 1, "canary-analysis": 1 }, run[1], { "feature-flags": 1, node: 1 }, {}, run[4]];
    for (const seed of SEEDS) {
      expect(third(playRun(id, run, seed).at(-1)!.run.history), `${seed}`).toBe(false);
      const end = playRun(id, early, seed).at(-1)!.run;
      expect([end.phase, third(end.history), end.spent], `${seed}`).toEqual(["won", true, 130]);
    }
    const loose = forecastOf(id, without(4, from("canary-analysis-1"), ["canary-analysis-1", "node-1"]), 4);
    expect([third([at(4)]), third([loose])], "bağlı olmayan analiz sayılmaz").toEqual([true, false]);
  });
  it("ikinci yıldızın sınırı örnek kurulumun fiyatı", () => expect(level.stars.spent).toBe(playRun(id, run).at(-1)!.run.spent));
  it("üçüncü sunucu geç kalırsa 3. dalga kıl payıdır: tohumların bir kısmı kaybeder", () => {
    const two: Build = { ...FULL, node: 2, "canary-analysis": 0 };
    const won = SEEDS.filter((seed) => simulateOf(id, boardOf(id, two), 3, seed).survived);
    expect([won.length > 0, won.length < SEEDS.length]).toEqual([true, true]);
  });
});

describe("Sürüm Günü: çıkmaz yok", () => {
  it("ilk dalgada yeşil ortam alan, işi biten parçaları yarı fiyatına satıp kartsız da kazanabilir", () => {
    const steps: Build[] = [{ "green-env": 1 }, { readiness: 1 }, { "green-env": -1, readiness: -1, "feature-flags": 1, node: 1 }, { rollouts: 1, "canary-analysis": 1 }, { node: 1 }];
    let money = level.data.budget;
    steps.forEach((step, i) => {
      for (const [kind, n] of Object.entries(step)) money -= n > 0 ? SPECS[kind as ComponentKind].cost * n : -Math.floor(SPECS[kind as ComponentKind].cost / 2);
      expect(money, `dalga ${i + 1}`).toBeGreaterThanOrEqual(0);
      const build = finalBuild(id, steps.slice(0, i + 1));
      for (const seed of SEEDS) expect(simulateOf(id, boardOf(id, build), i + 1, seed).survived, `dalga ${i + 1}, tohum ${seed}`).toBe(true);
      money += level.data.waves[i].reward;
    });
  });
  it("satılan HAProxy ya da Redis geri alınabilir; geri alınamayacak kadar pahalı PostgreSQL mağazada yoktur, panel uyarır", () => {
    const spare = level.data.budget + level.data.waves.slice(0, -1).reduce((sum, w) => sum + w.reward, 0) - level.stars.spent;
    for (const kind of ["haproxy", "redis"] as const) expect([level.data.catalog.includes(kind), SPECS[kind].cost <= spare], kind).toEqual([true, true]);
    expect([level.data.catalog.includes("postgres"), SPECS.postgres.cost <= spare]).toEqual([false, false]);
  });
});

it("Sürüm Günü: giriş, son dalganın sayılarını söyler", () => {
  const last = level.data.waves.at(-1)!;
  expect(level.story.intro[0].text).toContain(`saniyede ${wholeRate((last.requests / 10) * last.spike)} istek`);
  expect(level.data.waves).toHaveLength(5);
});
