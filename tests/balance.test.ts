/**
 * Oyunun matematiği: her zaman doğru kalması gereken özellikler. Ölçümler scripts/balance.ts, bulgular docs/arena/balance-report.md.
 *
 * Başında kod (B1, B3…) olan sınama, rapordaki o bulgunun düzeltmesini korur. Bulguların hepsi kapandı; yenisi bulunursa `it.fails` ile
 * yazılır: hata düzelince "beklenmedik biçimde geçti" diye uyarır, `.fails` ekini silmek yeter.
 */
import { describe, expect, it } from "vitest";
import { makeT, tTr, type T } from "@/i18n/core";
import { en } from "@/i18n/en";
import { analyze, type Board } from "@/lib/game/board";
import { applyMods, cardOffer, CARD_ORDER, CARDS, eligibleCards, FUNDING, giftServer, type CardId } from "@/lib/game/cards";
import { EDGE_SHARE, QUEUE_BATCH, REPLICA_SHARE, SHOP, SPECS, type ComponentKind } from "@/lib/game/components";
import { eventEffect, EVENTS } from "@/lib/game/events";
import { newRun, reduceRun, refundFor, type Run } from "@/lib/game/run";
import { SCENARIOS } from "@/lib/game/scenario";
import { baseMods, classicReads, forecast, outlookOf, peakRate, simulate, type Mods } from "@/lib/game/simulation";
import { CHECKPOINT_REWARD } from "@/lib/game/story";
import { boardOf, byHand, cheapestPlan, CLASSIC, compareLevels, dice, LEVEL_DATA, LEVEL_IDS, levelPasses, levelPlayer, levelRun, levelWave, planOf, playPlan, randomCase, threeStars, type Parts } from "../scripts/balance";

const cases = (n: number, seed = 1) => {
  const rand = dice(seed);
  return Array.from({ length: n }, () => ({ ...randomCase(rand), seed: 1 + Math.floor(rand() * 3), rand: rand() }));
};
const exact = { exact: true } as const;
const NO_FREE_NODE = CARD_ORDER.filter((c) => c !== "funding" && c !== "freeServer");

describe("motor", () => {
  it("elle hesapla aynı kazananı ve aynı sayıları verir", () => {
    for (const { build, wave, mods, sc, seed } of cases(3000)) {
      const real = simulate(boardOf(build), wave, seed, mods, { latencyGoalMs: sc.latencyGoalMs });
      const mine = byHand(build, wave, mods, (((seed * 17 + wave.requests) % 3) - 1) * 0.02);
      // Oyun kapasiteleri 0,1'e yuvarlar: sınırın hemen dibinde kazanan değişebilir (200.000 tahtada 8 kez, hep oyuncunun lehine).
      const onTheLine = Math.abs(mine.fullest - 1) < 0.002 || Math.abs(mine.latency / sc.latencyGoalMs - 1) < 0.02;
      if (!onTheLine) expect(real.survived).toBe(mine.fullest <= 1 && mine.latency < sc.latencyGoalMs);
      if (mine.fullest === Infinity) continue; // tek sunucu çöktü
      expect(Math.abs(real.bottleneck.util / mine.fullest - 1)).toBeLessThan(0.002);
      expect(Math.abs(real.latencyMs - mine.latency)).toBeLessThan(1 + 0.04 * mine.latency);
    }
  });

  it("yük artınca gecikme ve doluluk hiç düşmez", () => {
    for (const { build, wave, mods } of cases(2000, 2)) {
      const board = boardOf(build);
      const now = simulate(board, wave, 1, mods, exact);
      const more = simulate(board, { ...wave, requests: Math.round(wave.requests * 1.1) }, 1, mods, exact);
      expect(more.latencyMs).toBeGreaterThanOrEqual(now.latencyMs);
      expect(more.bottleneck.util).toBeGreaterThanOrEqual(now.bottleneck.util - 1e-9);
    }
  });

  it("bağlanmamış parça hiçbir sonucu değiştirmez", () => {
    let compared = 0;
    for (const { build, wave, mods, rand } of cases(600, 3)) {
      const board = boardOf(build);
      const kind = SHOP[Math.floor(rand * SHOP.length)];
      const idle: Board = { ...board, nodes: [...board.nodes, { id: `${kind}-99`, kind, at: [8, 5], boughtWave: 0, paid: 0 }] };
      if (!analyze(idle).valid) continue;
      const [a, b] = [simulate(board, wave, 1, mods), simulate(idle, wave, 1, mods)];
      expect([b.latencyMs, b.errors, b.bottleneck.util]).toEqual([a.latencyMs, a.errors, a.bottleneck.util]);
      compared++;
    }
    expect(compared).toBeGreaterThan(300);
  });

  it("aynı tohum aynı sonucu verir; sapma en çok ±%2", () => {
    for (const { build, wave, mods } of cases(300, 4)) {
      const at = (seed: number) => simulate(boardOf(build), wave, seed, mods);
      expect(at(5)).toEqual(at(5));
      for (const seed of [1, 2, 3]) expect(Math.abs(peakRate(wave, seed) / peakRate(wave, seed, true) - 1)).toBeLessThanOrEqual(0.02 + 1e-9);
    }
  });

  // B1: dalga tahminden %2'ye kadar fazla yükle gelebilir. "Kazanır" yalnız her tohumda kazanan, "kıl payı" yalnız bazılarında kaybeden kurulumdur.
  it("B1: tahmini kazanan kurulum hiçbir tohumda kaybetmez, kıl payı olan birinde kaybeder", () => {
    const seen = { wins: 0, close: 0, loses: 0 };
    for (const { build, wave, mods, sc } of cases(6000, 5)) {
      const board = boardOf(build);
      const f = forecast(board, wave, mods, sc.latencyGoalMs)!;
      const lost = [1, 2, 3].filter((seed) => !simulate(board, wave, seed, mods, { latencyGoalMs: sc.latencyGoalMs }).survived).length;
      const outlook = outlookOf(f);
      seen[outlook]++;
      expect(outlook === "wins").toBe(lost === 0);
      if (outlook === "close") expect(lost).toBe(1);
      if (outlook === "loses") expect(lost).toBeGreaterThanOrEqual(2);
    }
    expect(Math.min(seen.wins, seen.loses)).toBeGreaterThan(500);
    expect(seen.close).toBeGreaterThan(30);
  });
});

describe("para", () => {
  const start = (scenario: string) => reduceRun(newRun(1), { type: "start", scenario });
  const wealth = (r: Run) => r.budget + r.board.nodes.reduce((a, n) => a + refundFor(r, n.id), 0);

  it("al ve sat hiçbir zaman para kazandırmaz", () => {
    const rand = dice(6);
    for (const sc of SCENARIOS) {
      let r: Run = { ...start(sc.id), budget: 600 };
      for (let step = 0; step < 120; step++) {
        const before = r;
        const other = r.board.nodes.filter((n) => n.kind !== "client");
        const roll = rand();
        if (roll < 0.5) r = reduceRun(r, { type: "place", kind: SHOP[Math.floor(rand() * SHOP.length)] });
        else if (roll < 0.9 && other.length) r = reduceRun(r, { type: "remove", id: other[Math.floor(rand() * other.length)].id });
        else if (r.waveIndex < sc.waves.length - 1) r = { ...r, waveIndex: r.waveIndex + 1 };
        expect(wealth(r)).toBeLessThanOrEqual(wealth(before));
        expect(r.budget + r.spent).toBe(before.budget + before.spent);
        expect(r.budget).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("bu turda alınan tam, eskiden kalan yarı fiyatına, bedava parça $0'a satılır", () => {
    for (const kind of SHOP) {
      const node = { id: "x-1", kind, at: [3, 3] as [number, number], boughtWave: 0, paid: SPECS[kind].cost };
      const run = (waveIndex: number, paid: number): Run => ({ ...start("blog"), waveIndex, board: { nodes: [{ ...node, paid }], links: [] } });
      expect(refundFor(run(0, node.paid), "x-1")).toBe(node.paid);
      expect(refundFor(run(1, node.paid), "x-1")).toBe(Math.floor(node.paid / 2));
      expect(refundFor(run(1, 0), "x-1")).toBe(0);
    }
  });
});

describe("kartlar", () => {
  it("üç farklı ve alınabilir kart sunulur; sıra tohuma bağlıdır", () => {
    for (const { build, seed, waveIndex } of cases(300, 7)) {
      const board = boardOf(build);
      const offer = cardOffer(board, [], waveIndex, seed);
      expect(offer).toHaveLength(3);
      expect(new Set(offer).size).toBe(3);
      expect(eligibleCards(board, [])).toEqual(expect.arrayContaining(offer));
      expect(cardOffer(board, [], waveIndex, seed)).toEqual(offer);
    }
  });

  it("aynı tahtada hiçbir kart kazanılan dalgayı kaybettirmez", () => {
    for (const { build, wave, sc, seed } of cases(1500, 8)) {
      const goal = { latencyGoalMs: sc.latencyGoalMs };
      const mods = baseMods(sc.cacheHit);
      if (!simulate(boardOf(build), wave, seed, mods, goal).survived) continue;
      for (const card of NO_FREE_NODE) expect(simulate(boardOf(build), wave, seed, applyMods(mods, card), goal).survived, card).toBe(true);
    }
  });

  // Yük eşit bölünür: daha zayıf bir hediye en zayıf halka olur. Hep Node.js gelirken kazanan 19.888 tahtanın 87'si kaybediyordu.
  it("hibe sunucuyu bağlamak dalgayı hiç kötüleştirmez", () => {
    for (const { build, wave, sc } of cases(1500, 9)) {
      if (!build.lb) continue;
      const mods = baseMods(sc.cacheHit);
      const without = simulate(boardOf(build), wave, 1, mods, exact);
      const gift = giftServer(boardOf(build)) as (typeof build.apps)[number];
      const withGift = simulate(boardOf({ ...build, apps: [...build.apps, gift], cached: build.cache && (build.cached ?? build.apps.length) + 1 }), wave, 1, mods, exact);
      if (without.survived) expect([withGift.survived, withGift.bottleneck.util <= without.bottleneck.util + 1e-9]).toEqual([true, true]);
    }
  });
});

/** Metindeki sayılar (işaretsiz). */
const numbers = (text: string) => [...text.matchAll(/\d+/g)].map((x) => Number(x[0]));
describe.each([["tr", tTr], ["en", makeT(en)]] as [string, T][])("metindeki sayılar koddakiyle aynı (%s)", (_, t) => {
  const pct = (x: number) => Math.round(Math.abs(x) * 100);

  it("kartlar", () => {
    const base: Mods = baseMods(0.6);
    const gain = (c: CardId, key: "appBonus" | "dbRead" | "dbWrite") => applyMods(base, c)[key] - base[key];
    const expected: Record<string, number[]> = {
      funding: [FUNDING], freeServer: [], appTune: [gain("appTune", "appBonus")], dbTune: [gain("dbTune", "dbRead"), gain("dbTune", "dbWrite")],
      cacheWarm: [pct(applyMods(baseMods(0.7), "cacheWarm").cacheHit - 0.7), pct(applyMods(baseMods(0.1), "cacheWarm").cacheHit), pct(applyMods(baseMods(0.9), "cacheWarm").cacheHit)],
    };
    for (const c of CARD_ORDER) expect(numbers(t(CARDS[c].benefit)), c).toEqual(expected[c]);
  });

  it("olaylar", () => {
    const e = (id: Parameters<typeof eventEffect>[0]) => eventEffect(id);
    const expected: Record<string, number[]> = {
      campaign: [pct(e("campaign").readShareDelta)], bots: [pct(e("bots").botExtra)], coldCache: [pct(e("coldCache").cacheHitDelta)], hotKey: [15, 15],
      gcPause: [pct(1 - e("gcPause").nodeCapMult), e("gcPause").nodeExtraMs], dbBackup: [pct(1 - e("dbBackup").dbCapMult)], noisyNeighbor: [pct(1 - e("noisyNeighbor").appCapMult)], regionLag: [e("regionLag").extraMs],
    };
    for (const [id, list] of Object.entries(expected)) expect(numbers(t(EVENTS[id as keyof typeof EVENTS].effect)), id).toEqual(list);
  });

  it("araçların kısa değerleri", () => {
    for (const kind of [...SHOP, "varnish"] as ComponentKind[]) {
      const s = SPECS[kind];
      const expected = s.role === "app" ? [s.capacity, s.baseMs] : s.role === "lb" ? [s.capacity, s.baseMs, pct(s.botFilter!)] : s.role === "db" ? [s.readCapacity, s.writeCapacity]
        : s.role === "cache" ? [pct(0.65 + (s.hitDelta ?? 0)), s.capacity] : s.role === "queue" ? [s.capacity, pct(QUEUE_BATCH)] : s.role === "replica" ? [pct(REPLICA_SHARE)]
        : s.pageHit ? [s.capacity, s.baseMs, pct(s.pageHit)] : [pct(s.botFilter!)];
      expect(numbers(t(s.stats)).sort(), kind).toEqual(expected.sort());
    }
  });
});

describe("metin ve davranış", () => {
  it("soru ödülü $10, CDN okumaların isabet × ½ kadarını karşılar", () => {
    expect(CHECKPOINT_REWARD).toBe(10);
    expect(EDGE_SHARE).toBe(0.5);
  });

  // B7: CDN'in yanıtladığı istekler bu gecikmeyi görmez; Varnish sunucuların yanındadır, yolu kısaltmaz.
  it("B7: bölge gecikmesi metindeki gibi yalnız CDN'in yanıtlamadığı isteklere eklenir", () => {
    expect(EVENTS.regionLag.effect).toContain("CDN'in yanıtlamadığı her isteğe");
    const wave = { ...CLASSIC[0].waves[0], requests: 100, spike: 1, readShare: 0.9 };
    const added = (edge?: "cdn" | "varnish") => {
      const board = boardOf({ edge, lb: "haproxy", apps: ["go", "go"], db: "postgres" });
      const at = (event?: "regionLag") => simulate(board, { ...wave, event }, 1, baseMods(0.8), exact).latencyMs;
      return at("regionLag") - at();
    };
    const ms = eventEffect("regionLag").extraMs;
    expect(Math.abs(added() - ms)).toBeLessThanOrEqual(1);
    expect(Math.abs(added("varnish") - ms)).toBeLessThanOrEqual(1);
    expect(Math.abs(added("cdn") - ms * (1 - 0.9 * 0.8 * EDGE_SHARE))).toBeLessThanOrEqual(1);
  });

  // B7: klasik motor okuma payını %5 ile %95 arasında tutar; yük modeli olan bölümde sınır yok.
  it("B7: dalga panosundaki okuma payı motorun kullandığıyla aynı", () => {
    for (const s of CLASSIC)
      for (const w of s.waves) {
        const f = simulate(boardOf({ apps: ["go"], db: "postgres" }), { ...w, event: undefined }, 1, baseMods(s.cacheHit), exact);
        expect(f.readDemand / (f.readDemand + f.writeDemand), `${s.id} ${w.label}`).toBeCloseTo(classicReads(w.readShare), 1);
      }
  });

  it("B7: panelde yazan veritabanı yazması, Kafka'nın azalttığı yazmadır", () => {
    const wave = { ...CLASSIC[0].waves[0], requests: 200, spike: 1, readShare: 0.5, event: undefined };
    const at = (kafka: boolean) => simulate(boardOf({ apps: ["go"], db: "postgres", queues: kafka ? 1 : 0 }), wave, 1, baseMods(), exact);
    expect([at(false).writeDemand, at(false).dbWrites]).toEqual([10, 10]);
    expect([at(true).writeDemand, at(true).dbWrites]).toEqual([10, 10 * QUEUE_BATCH]);
    const f = at(true);
    expect(f.loads["postgres-1"].load).toBeCloseTo(f.dbReads + f.dbWrites, 1);
  });
});

describe("yeni 26 bölüm", () => {
  const ids = LEVEL_IDS;
  const wins = (id: string, plan: readonly Parts[]) => [-0.02, 0, 0.02].map((variation) => levelRun(id, plan, { variation }).ok);

  // B3: pastebin, photo-meta, autocomplete ve release-day'in ilk tasarımdaki koşuları kaybediyordu.
  it.each(ids)("B3: %s: örnek koşu her sapmayla kazanır", (id) => expect(wins(id, planOf(id).run)).toEqual([true, true, true]));

  const survivors = (id: string) => planOf(id).loses.filter((l) => [-0.02, 0, 0.02].some((variation) => levelPasses(id, levelWave(id, l.build, l.wave - 1, { variation })))).map((l) => l.name);
  // B4: video'nun "No CDN at all" kurulumu eskiden üç tohumda kazanıyordu.
  it("B4: kaybetmesi gereken kurulumlar hiçbir sapmayla kazanmaz", () => expect(ids.flatMap(survivors)).toEqual([]));

  it("yük artınca gecikme ve doluluk hiç düşmez", () => {
    for (const id of ids) {
      const have: Parts = { ...(LEVEL_DATA[id].prebuilt as Parts) };
      planOf(id).run.forEach((step, i) => {
        for (const [k, n] of Object.entries(step) as [ComponentKind, number][]) have[k] = (have[k] ?? 0) + n;
        let last = levelWave(id, have, i, { twist: { users: 0.6 } });
        for (const users of [0.8, 1, 1.2, 1.4]) {
          const now = levelWave(id, have, i, { twist: { users } });
          expect(now.latency, `${id} ${i + 1}`).toBeGreaterThanOrEqual(last.latency);
          expect(now.util, `${id} ${i + 1}`).toBeGreaterThanOrEqual(last.util - 1e-9);
          last = now;
        }
      });
    }
  });

  /** Aynı trafikte CDN'li ve CDN'siz veritabanı yazmaları. */
  const writes = (id: string, edge: number) => {
    const d = LEVEL_DATA[id];
    const count = (k: ComponentKind) => (k === "varnish" || (k === "cdn" && !edge) ? 0 : 1);
    return d.model({ wave: 3, U: 100, B: 0, P: 100, RAW: 100, r: 0.8, w: 0.2, hit: 0.5, edge, n: count, x: () => 0, job: (a) => a, dial: "", card: () => false }).db?.writes ?? 0;
  };
  it("CDN yazmaları azaltmaz", () => {
    // autocomplete: buradaki yazma kullanıcı yazması değil, sunucuya ulaşan aramaların kaydıdır; CDN'in yanıtladığı arama kaydedilmez.
    for (const id of ids) if (LEVEL_DATA[id].catalog.includes("cdn") && id !== "autocomplete") expect(writes(id, 0.4), id).toBeCloseTo(writes(id, 0), 6);
  });
  // B6: bu iki modelde yazmalar eskiden CDN'den sonra kalan yükten hesaplanıyordu.
  it.each(["weather-api", "global-launch"])("B6: %s: CDN yazmaları azaltmaz", (id) => expect(writes(id, 0.4)).toBeCloseTo(writes(id, 0), 6));

  // Arama faturayı, başlama kurallarını ve parayı hesaba katar; bulduğu planı oyunun kendisi de aynı paraya kazanır.
  it.each(ids)("%s: en ucuz planın fiyatı bellidir, örnek koşudan pahalı değildir ve oyunda kazanır", (id) => {
    const most = levelRun(id, planOf(id).run).spent;
    const { spent, plan } = cheapestPlan(id, { upTo: most })!;
    expect(Number.isFinite(spent)).toBe(true);
    expect(spent).toBeLessThanOrEqual(most);
    expect(wins(id, plan)).toEqual([true, true, true]);
    for (const seed of [1, 2, 3]) {
      const run = playPlan(id, plan, seed);
      expect([run.phase, run.spent], `tohum ${seed}: ${run.notice?.text}`).toEqual(["won", spent]);
    }
    expect((LEVEL_DATA[id].traps ?? []).filter((k) => plan.some((step) => step[k]))).toEqual([]);
  });
  // CDN faturası ayara bağlı bir fonksiyondur; sayı sanılınca bütün planlar "kazanamaz" çıkıyordu.
  it("video: en ucuz plan CDN'in faturasını da öder", () => {
    const { spent, plan } = cheapestPlan("video")!;
    const parts = plan.flatMap((step) => Object.entries(step) as [ComponentKind, number][]).reduce((sum, [k, n]) => sum + SPECS[k].cost * n, 0);
    expect(plan.some((step) => step.cdn)).toBe(true);
    expect(spent - parts).toBe(12); // 3. ve 4. dalgadan sonra, "Popüler dersler" ayarıyla $6
  });
  it("motor, rastgele tahtada, kartta ve ayarda ayrı hesapla aynı sonucu verir", () => {
    const { boards, carded, dialed, differ } = compareLevels(60);
    expect(differ).toEqual([]);
    expect(Math.min(boards, carded, 4 * dialed)).toBeGreaterThan(300);
  });
  it("hesabın kazanır dediği alım oyunda da kazanır; işe yarayan kartı alan, yalnız sıradaki dalgaya bakan oyuncu her bölümü bitirir", () => {
    for (const id of ids) for (const seed of [1, 2]) expect(levelPlayer(id, "smart", seed), `${id}, tohum ${seed}`).toMatchObject({ won: true, surprise: undefined });
  }, 60_000);
  // global-launch'ta aynı arama 10 saniye sürer; onun yıldızları tests/arena/global-launch.test.ts içinde. ad-clicks iki kart, monolith-split satış ister (kendi sınamaları).
  it("üç yıldız tek koşuda alınabilir: kartsız ya da tek kartla, gerçek oyunda", () => {
    for (const id of ids.filter((x) => !["global-launch", "ad-clicks", "monolith-split"].includes(x))) {
      const { checked, cards } = threeStars(id);
      expect(checked || (cards.length > 0 && cards.every((c) => c.checked)), id).toBe(true);
    }
  }, 60_000);
  it("bedava parça geçme kuralına sayılır: monolith-split'te hediye servis en ucuz planı da ucuzlatır", () => {
    expect(cheapestPlan("monolith-split", { twist: { free: { "module-svc": 1 } } })!.spent).toBeLessThan(cheapestPlan("monolith-split")!.spent);
  });
  // Java'nın tuzak olduğu bölümlerde de hibe sunucu en güçlü sunucunun türünde gelir; tuzak bununla kârlı olmamalı.
  // Öteki bölümlerin sayılarını scripts/balance.ts yazar ("levels").
  it("public-api: hibe sunucuyla bile Java planı Go planından ucuza gelmez", () => {
    const withGift = (kind: ComponentKind) => cheapestPlan("public-api", { twist: { free: { [kind]: 1 } }, strongest: kind })!.spent;
    expect(LEVEL_DATA["public-api"].traps).toContain("java");
    expect(withGift("java")).toBeGreaterThan(withGift("go"));
  });
  // B6'dan önce en ucuz plandı ($390). Yazmaların hepsi veritabanına inince +%2 yükte kaybeder; tuzak artık kazandırmaz.
  it("global-launch: iki Java sunuculu $390'lık plan her yükte kazanamaz", () => {
    const java: Parts[] = [{ java: 1, "region-b": 1, postgres: 1, redis: 1, haproxy: 1 }, { java: 1 }, { "geo-dns": 1 }, { cdn: 1 }, { "x-repl": 1 }, {}, {}];
    expect(wins("global-launch", java)).toContain(false);
  });
});
