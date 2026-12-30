import { describe, expect, it } from "vitest";
import { wholeRate } from "@/components/game/levelInfo";
import { analyze, type Board } from "@/lib/game/board";
import { eligibleCards } from "@/lib/game/cards";
import type { ComponentKind } from "@/lib/game/components";
import { level as built } from "@/lib/game/levels/order-events";
import { starsOf } from "@/lib/game/levels/stars";
import type { Build } from "@/lib/game/levels/types";
import type { Mods } from "@/lib/game/simulation";
import { boardOf, checkLevel, designOf, finalBuild, forecastOf, playRun, simulateOf, SEEDS } from "./kit";

checkLevel(built);

/** Beklenen sayılar elle hesaplandı: docs/arena/levels/23-order-events.md → "Load model". */
const level = built!;
const { data } = level;
const id = "order-events";
const { run } = designOf(id);
const LAST: Build = finalBuild(id, run);
const at = (build: Build, wave: number, setup?: Partial<Mods>) => forecastOf(id, boardOf(id, build), wave, setup);
const util = (build: Build, wave: number, kind: ComponentKind, setup?: Partial<Mods>) => at(build, wave, setup).loads[`${kind}-1`]?.util;
/** Bir bağlantı türünü söker, yerine verilenleri çizer. */
const rewire = (board: Board, from: string, to: string, add: [string, string][] = []): Board => ({
  ...board, links: [...board.links.filter((l) => !(l.from.startsWith(from) && l.to.startsWith(to))), ...add.map(([a, z]) => ({ from: a, to: z }))],
});

describe("Sipariş Olayları: yük", () => {
  // 5. dalga: 510 / 10 × 1,2 = 61,2 istek, %30'u sipariş (18,36)
  it("sıralı aramada her sipariş üç çağrı daha açar; olaylarla sunucu yalnız kendi işini yapar", () => {
    // 1. dalga: 14 istek, kampanya sipariş payını %40'a çıkarır; Go ve Node.js payı eşit bölüşür
    expect(util({ envoy: 1, go: 1, node: 1, postgres: 1 }, 1, "node")).toBeCloseTo((14 * (1 + 3 * 0.4)) / 2 / 30, 5);
    expect(util(LAST, 5, "node")).toBeCloseTo(61.2 / 3 / 30, 5);
  });
  it("outbox satırı veritabanına %40 yazma ekler", () => {
    // PostgreSQL: saniyede 65 okuma, 40 yazma. Okumaların %70'i Redis'te bulunur.
    expect(util(LAST, 5, "postgres")).toBeCloseTo((61.2 * 0.7 * 0.3) / 65 + (18.36 * 1.4) / 40, 5);
    expect(util({ ...LAST, "outbox-relay": 0 }, 5, "postgres")).toBeCloseTo((61.2 * 0.7 * 0.3) / 65 + 18.36 / 40, 5);
  });
  it("işçiler dalgadan sonraki 10 saniyede de çalışır; baştan okuma işi %60 artırır", () => {
    expect(util(LAST, 4, "order-worker")).toBeCloseTo((52.8 * 0.3 * 2) / 2 / 2 / 20, 5);
    expect(util(LAST, 5, "order-worker")).toBeCloseTo((18.36 * 2 * 1.6) / 2 / 2 / 20, 5);
  });
  it("hiç dolmayan parçaların yükü de belgedeki formül: istek, olay ve kimlik sayısı", () => {
    expect(util(LAST, 5, "envoy")).toBeCloseTo(61.2 / 300, 5);
    expect(util(LAST, 5, "redis")).toBeCloseTo((61.2 * 0.7) / 600, 5);
    expect(util(LAST, 5, "kafka")).toBeCloseTo((18.36 * 4) / 400, 5);
    expect(util(LAST, 5, "outbox-relay")).toBeCloseTo(18.36 / 80, 5);
    expect(util(LAST, 5, "saga")).toBeCloseTo(18.36 / 100, 5);
    expect(util(LAST, 5, "idem-store")).toBeCloseTo((18.36 * 3) / 500, 5);
  });
});

describe("Sipariş Olayları: kurallar ve bağlantılar", () => {
  const broken = (build: Build) => [1, 2, 3, 4, 5].map((w) => at(build, w).broken);
  it("her kural kendi dalgasında, kendi zararıyla bozulur", () => {
    expect(broken(LAST).flat()).toEqual([]);
    expect(broken({ envoy: 1, go: 1, node: 1, postgres: 1 })).toEqual([[], [0], [1], [2], [3]]);
    expect(broken({ ...LAST, redis: 0 })).toEqual([[], [], [1], [], []]);
    expect(broken({ ...LAST, saga: 0 })).toEqual([[], [], [], [2], []]);
    expect(broken({ ...LAST, "idem-store": 0 })).toEqual([[], [], [], [], [3]]);
    expect(level.rules.map((r) => r.damage)).toEqual(["lost", "down", "wrong", "duplicate"]);
  });
  it("olay yolunda bir halka koparsa arkasındaki parçalar durur: 2. dalga kaybedilir ya da başlatılamaz", () => {
    const whole = boardOf(id, LAST);
    const chain = [["postgres", "outbox-relay"], ["outbox-relay", "kafka"], ["kafka", "order-worker"]] as const;
    chain.forEach(([from, to], i) => {
      // Yerine başka bir parçadan bağlantı çizmek yetmez.
      const other: [string, string][] = to === "order-worker" ? [["outbox-relay-1", "order-worker-1"], ["outbox-relay-1", "order-worker-2"]] : to === "kafka" ? [["go-1", "kafka-1"]] : [];
      const board = rewire(whole, from, to, other);
      const stopped = [...new Set(analyze(board).idle.map((x) => x.replace(/-\d+$/, "")))].sort();
      expect(stopped, `${from} → ${to}`).toEqual([...chain.slice(i).map(([, z]) => z), "idem-store"].sort());
      // Kafka'yı boşaltan kalmazsa dalga zaten başlatılamaz.
      expect(analyze(board).valid, `${from} → ${to}`).toBe(to !== "order-worker");
      if (to !== "order-worker") for (const seed of SEEDS) expect(simulateOf(id, board, 2, seed).survived, `${from} → ${to}, tohum ${seed}`).toBe(false);
    });
  });
  it("ikinci Kafka'yı yalnız veritabanına boşaltmak olmaz: olayları bir sipariş işçisi okumalı", () => {
    const board = boardOf(id, { ...LAST, kafka: 2 });
    expect(analyze(board).valid).toBe(true);
    const dummy = { ...board, links: [...board.links.filter((l) => l.from !== "kafka-2"), { from: "kafka-2", to: "postgres-1" }] };
    expect(analyze(dummy).issues.filter((i) => i.level === "error").map((i) => i.nodes)).toEqual([["kafka-2"]]);
  });
  it("yalnız Kafka'ya bağlı Redis işe yaramaz: siparişin durumunu sunucular sorar", () => {
    const board = rewire(rewire(boardOf(id, LAST), "go", "redis"), "node", "redis", [["kafka-1", "redis-1"]]);
    expect(analyze(board).idle).toEqual(["redis-1"]);
    expect(forecastOf(id, board, 3).broken).toEqual([1]);
  });
  it("Cassandra, siparişi ve olayı aynı işlemde yazamaz: aktarıcı durur, kural bozulur", () => {
    expect(broken({ ...LAST, postgres: 0, cassandra: 1 }).slice(1, 3)).toEqual([[0], [1]]);
  });
});

describe("Sipariş Olayları: kart ve yıldız", () => {
  it("sıkıştırılmış konu yalnız baştan okuma dalgasında, yalnız fazladan işi yarıya indirir", () => {
    const card = { cards: ["compact"] };
    expect(util(LAST, 5, "order-worker", card)).toBeCloseTo((18.36 * 2 * 1.3) / 2 / 2 / 20, 5);
    for (const wave of [1, 2, 3, 4]) expect(at(LAST, wave, card)).toEqual(at(LAST, wave));
    for (const part of ["%60", "%30"]) expect(level.cards[1].benefit).toContain(part);
  });
  it("şema kaydı, söylediği gibi yükü değiştirmez; onun yerine para verir", () => {
    expect(level.cards[0].grant).toEqual({ budget: 20 });
    for (const wave of [1, 2, 3, 4, 5]) expect(at(LAST, wave, { cards: ["schema"] })).toEqual(at(LAST, wave));
  });
  it("kartlar çalışan bir Kafka ister", () => {
    const own = (build: Build) => eligibleCards(boardOf(id, build), []).filter((c) => level.cards.some((x) => x.id === c));
    expect(own({ envoy: 1, go: 1, postgres: 1 })).toEqual([]);
    expect(own(LAST)).toEqual(["schema", "compact"]);
  });
  it("üçüncü yıldız: örnek koşuda işçi %79 dolu; 3. dalgada ikinci, 5. dalgada üçüncü işçi yıldızı getirir ama ikincisini götürür; hibe sunucu ikisini de bırakır", () => {
    const early = run.map((step, i) => (i === 2 ? { ...step, "order-worker": 1 } : step));
    const end = (steps: readonly Build[], seed: number, cards?: string[]) => playRun(id, steps, seed, cards).at(-1)!.run;
    const gift = early.map((step, i) => (i === 3 ? { ...step, node: 0 } : step)); // 4. dalganın sunucusu karttan gelir
    for (const seed of SEEDS) {
      expect(starsOf(end(run, seed))).toEqual([true, true, false]);
      expect(starsOf(end(early, seed))).toEqual([true, false, true]);
      expect(starsOf(end(gift, seed, ["freeServer"]))).toEqual([true, true, true]);
    }
    expect([end(run, 1).spent, end(early, 1).spent, end(gift, 1, ["freeServer"]).spent]).toEqual([350, 370, 340]);
    expect(level.stars.third.text).toContain("%50");
  });
});

describe("Sipariş Olayları: ilk kaybedilen dalga", () => {
  it("belgedeki kaybeden kurulumlar, yazan dalgadan önceki dalgaları geçer", () => {
    for (const { name, build, wave } of designOf(id).loses)
      for (let w = 1; w < wave; w++) expect(forecastOf(id, boardOf(id, build), w).survived, `${name}, dalga ${w}`).toBe(true);
  });
});

describe("Sipariş Olayları: metindeki sayılar", () => {
  it("giriş, dalga verisindeki sayıları söyler", () => {
    const { requests, spike, readShare } = data.waves[4];
    const intro = level.story.intro.map((l) => l.text).join(" ");
    for (const part of [`saniyede ${wholeRate((requests / 10) * spike)} istek`, `$${data.budget}`, `${data.waves.length} dalga`, `${data.latencyGoalMs} ms`]) expect(intro).toContain(part);
    expect(Math.round((1 - readShare) * 10)).toBe(3);
  });
});
