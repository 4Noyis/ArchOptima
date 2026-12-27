import { describe, expect, it } from "vitest";
import { wholeRate } from "@/components/game/levelInfo";
import { analyze, canConnect, type Board } from "@/lib/game/board";
import type { ComponentKind } from "@/lib/game/components";
import { level as built } from "@/lib/game/levels/ledger";
import type { Build, RunFacts } from "@/lib/game/levels/types";
import { newRun, reduceRun } from "@/lib/game/run";
import { boardOf, checkLevel, designOf, finalBuild, forecastOf, playRun, SEEDS, simulateOf } from "./kit";

checkLevel(built);

/** Beklenen sayılar elle hesaplandı: docs/arena/levels/22-ledger.md → "Load model". */
const level = built!;
const id = level.id;
const { run } = designOf(id);
const after = (w: number): Build => finalBuild(id, run.slice(0, w));
const FULL = after(5);
type Setup = Parameters<typeof forecastOf>[3];
const at = (wave: number, build: Build = after(wave), setup: Setup = {}) => forecastOf(id, boardOf(id, build), wave, setup);
const util = (wave: number, part: string, build?: Build, setup?: Setup) => at(wave, build, setup).loads[part].util;
/** PostgreSQL 65 okuma ve 40 yazma taşır /sn. Ödeme iki satırdır; satır başına 0,9 yazma, okuma başına 0,4 sorgu düşer. */
const postgres = (reads: number, payments: number) => (reads * 0.4) / 65 + (payments * 2 * 0.9) / 40;

describe("Ödeme Sistemi: yük", () => {
  it("her ödeme deftere iki satır yazar; kampanya ödeme payını %35'e çıkarır", () => {
    expect(util(1, "postgres-1")).toBeCloseTo(postgres(12 * 0.65, 12 * 0.35), 5);
    expect(util(1, "go-1")).toBeCloseTo(12 / 45, 5);
  });
  it("sağlayıcı çağrısı üç iş kadar sürer, dalganın iki katı sürede biter", () => {
    expect(util(1, "psp-adapter-1")).toBeCloseTo((12 * 0.35 * 3) / 2 / 60, 5);
    expect(util(3, "psp-adapter-1")).toBeCloseTo((33.35 * 0.25 * 3) / 2 / 60, 5);
  });
  it("yanıt gelmeyince ödemelerin %40'ı yeniden gönderilir: çağrı ve anahtar artar, kuyruk ile defter artmaz", () => {
    const paid = 22 * 0.25;
    expect(util(2, "psp-adapter-1")).toBeCloseTo((paid * 1.4 * 3) / 2 / 60, 5);
    expect(util(2, "idem-store-1")).toBeCloseTo((paid * 1.4) / 500, 5);
    expect(util(2, "rabbitmq-1")).toBeCloseTo(paid / 200, 5);
    expect(util(2, "postgres-1")).toBeCloseTo(postgres(22 * 0.75, paid), 5);
    expect(util(3, "idem-store-1")).toBeCloseTo((33.35 * 0.25) / 500, 5);
  });
  it("A sağlayıcısı çökünce bütün ödemeleri ikinci bağlayıcı taşır", () => {
    const { loads } = at(4);
    expect(loads["psp-adapter-2"].util).toBeCloseTo((45.6 * 0.25 * 1.4 * 3) / 2 / 60, 5);
    expect([loads["go-2"].util, loads["haproxy-1"].util]).toEqual([expect.closeTo(45.6 / 2 / 45, 5), expect.closeTo(45.6 / 250, 5)]);
  });
  it("son dalgada defterin yükü yedeğe geçer", () => {
    const { loads } = at(5);
    expect([loads["postgres-1"].down, loads["standby-1"].util]).toEqual([true, expect.closeTo(postgres(52.8 * 0.75, 52.8 * 0.25), 5)]);
  });
  it("Redis okumayı azaltmaz: bakiye deftere sorulur", () => {
    expect(util(3, "postgres-1", { ...after(3), redis: 1 })).toBeCloseTo(util(3, "postgres-1"), 10);
  });
});

describe("Ödeme Sistemi: ayar", () => {
  it("yalnız aynı anahtar 2. dalgayı kazandırır; öteki dalgalarda ayar bir şey değiştirmez", () => {
    expect(level.dial).toMatchObject({ on: "psp-adapter", initial: "nothing" });
    const lost = (dial: string) => [1, 2, 3, 4, 5].filter((w) => SEEDS.every((seed) => !simulateOf(id, boardOf(id, after(w)), w, seed, { dial }).survived));
    expect([lost("nothing"), lost("new-key"), lost("same-key")]).toEqual([[2], [2], []]);
    expect(at(2, after(2), { dial: "new-key" }).broken).toEqual([4]);
    for (const w of [1, 3, 4, 5]) expect(at(w, after(w), { dial: "nothing" })).toEqual(at(w));
  });
  it("ayar ödeme bağlayıcısı alınınca açılır", () => {
    const start = reduceRun(newRun(1), { type: "start", scenario: id });
    expect(reduceRun(start, { type: "dial", option: "same-key" }).dial).toBe("nothing");
    expect(reduceRun(reduceRun(start, { type: "place", kind: "psp-adapter" }), { type: "dial", option: "same-key" }).dial).toBe("same-key");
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
const touches = (part: string) => (l: Board["links"][number]) => l.from === part || l.to === part;

describe("Ödeme Sistemi: kurallar", () => {
  it("her parça kendi dalgasında, kendi kuralıyla aranır", () => {
    const gone = (wave: number, kind: ComponentKind, left = 0) => at(wave, { ...after(wave), [kind]: left }).broken;
    expect([gone(1, "psp-adapter"), gone(2, "idem-store"), gone(2, "rabbitmq"), gone(3, "recon")]).toEqual([[0], [2], [3], [5]]);
    expect([gone(4, "breaker"), gone(4, "psp-adapter", 1), gone(4, "dlq"), gone(5, "standby")]).toEqual([[6], [7], [8], [9]]);
    for (const w of [1, 2]) expect(at(w, { ...after(w), postgres: 0, cassandra: 1 }).broken, `Cassandra ${w}`).toEqual([1]);
    expect(level.rules.map((r) => r.damage)).toEqual(["down", "wrong", "duplicate", "lost", "duplicate", "wrong", "down", "down", "lost", "lost"]);
  });

  it("mutabakat işi iki tarafa da bağlı olmalı: yalnız biriyle karşılaştıracak şeyi yoktur", () => {
    for (const other of ["psp-adapter-1", "postgres-1"]) {
      const board = without(3, touches("recon-1"), ["recon-1", other]);
      expect(analyze(board).idle, other).toEqual(["recon-1"]);
      expect(forecastOf(id, board, 3).broken, other).toEqual([5]);
    }
    expect(forecastOf(id, without(3, touches("recon-1"), ["recon-1", "psp-adapter-1"], ["recon-1", "postgres-1"]), 3).broken).toEqual([]);
  });
  it("devre kesici sunucuya, ikinci bağlayıcı yük dengeleyiciye, mutabakat sunucuya bağlanınca sayılmaz", () => {
    expect(forecastOf(id, without(4, touches("breaker-1"), ["breaker-1", "go-1"]), 4).broken).toEqual([6]);
    expect(forecastOf(id, without(4, (l) => l.to === "psp-adapter-2" && l.from !== "breaker-1", ["haproxy-1", "psp-adapter-2"]), 4).broken).toEqual([7]);
    const board = without(4, (l) => l.from === "haproxy-1" && l.to === "go-2", ["recon-1", "go-2"]);
    expect(analyze(board).idle, "mutabakat işi sunucuya istek göndermez").toContain("go-2");
  });
  it("ödemeyi bağlayıcıya vermeyen kuyrukla dalga başlamaz", () => {
    const f = analyze(without(2, (l) => l.from === "rabbitmq-1" && l.to === "psp-adapter-1"));
    expect([f.valid, f.issues.map((i) => i.text)]).toEqual([false, [expect.stringContaining("Ödeme bağlayıcısı")]]);
  });
});

describe("Ödeme Sistemi: kartlar ve yıldızlar", () => {
  it("\"İkinci göz\" okumaların %20'sini siler, ödemelere dokunmaz; mutabakat işi yoksa etkisizdir", () => {
    const card: Setup = { cards: ["second-eyes"] };
    const { loads } = at(4, after(4), card);
    const left = 45.6 * (0.75 * 0.8 + 0.25);
    expect([loads["go-1"].util, loads["haproxy-1"].util]).toEqual([expect.closeTo(left / 2 / 45, 5), expect.closeTo(left / 250, 5)]);
    expect(loads["postgres-1"].util).toBeCloseTo(postgres(45.6 * 0.75 * 0.8, 45.6 * 0.25), 5);
    for (const part of ["psp-adapter-1", "idem-store-1", "rabbitmq-1"]) expect(loads[part].util, part).toBe(util(4, part));
    expect(at(2, after(2), card).loads).toEqual(at(2).loads);
    expect(level.cards.map((c) => c.needs)).toEqual([["recon"], ["psp-adapter"]]);
  });
  it("\"Sağlayıcı indirimi\" bütçeye $20 ekler, harcamayı değiştirmez", () => {
    expect(level.cards[1].grant).toEqual({ budget: 20 });
    const cards = { ...playRun(id, run)[0].run, phase: "cards" as const, offer: ["provider-discount"] };
    const next = reduceRun(cards, { type: "pick", card: "provider-discount" });
    expect([next.budget - cards.budget, next.spent - cards.spent, next.phase]).toEqual([20, 0, "build"]);
  });

  const third = (history: RunFacts["history"]) => level.stars.third.ok({ spent: 0, history, rightAnswers: 0, cards: [], dial: "", n: () => 0 });
  it("üçüncü yıldız: mutabakat işi 2. dalgada alınınca aynı paraya gelir", () => {
    const early: Build[] = [run[0], { ...run[1], recon: 1 }, {}, run[3], run[4]];
    for (const seed of SEEDS) {
      expect(third(playRun(id, run, seed).at(-1)!.run.history), `${seed}`).toBe(false);
      const end = playRun(id, early, seed).at(-1)!.run;
      expect([end.phase, third(end.history), end.spent], `${seed}`).toEqual(["won", true, 350]);
    }
    const loose = forecastOf(id, without(3, touches("recon-1"), ["recon-1", "postgres-1"]), 3);
    expect(third([at(1), loose]), "bağlı olmayan iş sayılmaz").toBe(false);
    expect(third([at(1), at(3)]), "1. dalgada aranmaz").toBe(true);
  });
  it("ikinci yıldızın sınırı örnek kurulumun fiyatı", () => expect(level.stars.spent).toBe(playRun(id, run).at(-1)!.run.spent));
});

it("Ödeme Sistemi: giriş, son dalganın sayılarını söyler", () => {
  const last = level.data.waves.at(-1)!;
  expect(level.story.intro[0].text).toContain(`saniyede ${wholeRate((last.requests / 10) * last.spike)} istek`);
  expect(1 - last.readShare).toBe(0.25);
});
