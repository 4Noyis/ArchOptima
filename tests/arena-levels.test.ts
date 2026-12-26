/**
 * docs/arena/levels altındaki tasarımlardan oyuna geçmiş bölümler: belge ile kod aynı mı,
 * belgedeki kazanan kurulum gerçek motorda kazanıyor, kaybedenler kaybediyor mu?
 * levels/ altında yazılan her bölüm kendiliğinden sınanır (tests/arena/kit.ts); buraya bir şey eklenmez.
 * Öğretici ile blog ortak motorla oynanır, bu yüzden elle listelenir.
 */
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { en } from "../src/i18n/en";
import { SHOP, SPECS, type ComponentKind } from "../src/lib/game/components";
import { EVENTS } from "../src/lib/game/events";
import { LEVEL_ORDER, LEVELS } from "../src/lib/game/levels";
import { newRun, reduceRun, type Action, type Run } from "../src/lib/game/run";
import { catalogOf, scenarioById, SCENARIOS, TIER_ORDER, URL_SHORTENER } from "../src/lib/game/scenario";
import { baseMods, edgeHitOf, forecast, simulate } from "../src/lib/game/simulation";
import { CHECKPOINT_REWARD, checkpointAfter, storyOf, type Quiz } from "../src/lib/game/story";
import { checkLevel } from "./arena/kit";
import { rewire } from "./autoplay";

type Build = Partial<Record<ComponentKind, number>>;
type Doc = {
  id: string; budget: number; latencyGoalMs: number; cacheHit: number;
  catalog: { new: ComponentKind[]; known: ComponentKind[]; decoys: ComponentKind[] };
  waves: { requests: number; seconds: number; readShare: number; spike: number; reward: number; event: string }[];
  referenceRun: Build[];
};
const CLASSIC = { tutorial: "00-tutorial", blog: "01-blog" } as const;
const docs = Object.entries(CLASSIC).map(([id, file]) => {
  const text = fs.readFileSync(`docs/arena/levels/${file}.md`, "utf8");
  return { id, text, doc: parse(text.split("---")[1]) as Doc };
});
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];
const go = (r: Run, ...a: Action[]) => a.reduce(reduceRun, r);
const start = (id: string, seed = 1) => go(newRun(seed), { type: "start", scenario: id });
const kindsOf = (b: Build) => (Object.entries(b) as [ComponentKind, number][]).flatMap(([k, n]) => Array<ComponentKind>(n).fill(k));
const buy = (r: Run, b: Build) => rewire(kindsOf(b).reduce((x, kind) => {
  const next = go(x, { type: "place", kind });
  expect(next.notice?.tone, `${kind}: ${next.notice?.text}`).toBe("good");
  return next;
}, r));
/** Bütçeden bağımsız, bağlantıları tam bir tahta. */
const boardOf = (id: string, b: Build) => buy({ ...start(id), budget: 1000 }, b).board;

Object.values(LEVELS).forEach(checkLevel);

describe("senaryo listesi", () => {
  it("eski 14 senaryonun hepsi duruyor; kimlikler benzersiz ve tasarımdaki listede", () => {
    expect(SCENARIOS.length).toBeGreaterThanOrEqual(14);
    expect(new Set(SCENARIOS.map((s) => s.id)).size).toBe(SCENARIOS.length);
    expect(SCENARIOS.filter((s) => !(LEVEL_ORDER as readonly string[]).includes(s.id))).toEqual([]);
    expect(SCENARIOS.map((s) => s.id)).toContain(URL_SHORTENER.id);
  });
  it("kolaydan uzmana sıralı; kademe içi sıra 1'den başlar ve artar", () => {
    const tiers = SCENARIOS.map((s) => TIER_ORDER.indexOf(s.tier));
    expect([...tiers].sort((a, b) => a - b)).toEqual(tiers);
    for (const t of TIER_ORDER) {
      const inTier = SCENARIOS.filter((s) => s.tier === t);
      expect(inTier.length, t).toBeGreaterThanOrEqual(1); // yazılan bölüm kademe değiştirebilir; 26 bölüm bitince yeniden 3
      expect(inTier.map((s) => s.stars)).toEqual(inTier.map((_, i) => i + 1));
    }
  });
  it("her dalganın farklı bir konusu var; istekler artar; son dalga ödülsüz", () => {
    for (const s of SCENARIOS) {
      expect(s.waves.every((w) => w.event && EVENTS[w.event]), s.id).toBe(true);
      expect(new Set(s.waves.map((w) => w.event)).size, s.id).toBe(s.waves.length);
      s.waves.slice(1).forEach((w, i) => expect(w.requests, s.id).toBeGreaterThan(s.waves[i].requests));
      expect(s.waves.at(-1)!.reward, s.id).toBe(0);
    }
  });
});

describe("tasarım dosyası ile oyun aynı", () => {
  it.each(docs)("$id: bütçe, hedef, dalgalar ve mağaza", ({ id, doc }) => {
    const sc = scenarioById(id);
    expect([sc.id, sc.budget, sc.latencyGoalMs, sc.cacheHit]).toEqual([doc.id, doc.budget, doc.latencyGoalMs, doc.cacheHit]);
    expect(sc.waves.map(({ requests, seconds, readShare, spike, reward, event }) => ({ requests, seconds, readShare, spike, reward, event }))).toEqual(
      doc.waves.map(({ requests, seconds, readShare, spike, reward, event }) => ({ requests, seconds, readShare, spike, reward, event })),
    );
    expect([...catalogOf(sc)].sort()).toEqual([...new Set([...doc.catalog.new, ...doc.catalog.known, ...doc.catalog.decoys])].sort());
  });

  it.each(docs)("$id: dalga arası sorular belgedeki metin ve sırayla", ({ id, text }) => {
    const dict = en as Record<string, string>;
    const parts = [...text.matchAll(/### Checkpoint after wave (\d+)\n([\s\S]*?)(?=\n##)/g)];
    expect(parts.map((p) => Number(p[1]))).toEqual((storyOf(id).checkpoints ?? []).map((c) => c.after));
    for (const [, after, body] of parts) {
      const q: Quiz = checkpointAfter(id, Number(after) - 1)!;
      const rows = body.split("\n").filter((l) => /^\| (?!Answer|---)/.test(l)).map((l) => l.split("|").slice(1, 4).map((x) => x.trim()));
      expect(body).toContain(`> ${dict[q.intro[0].text]}`);
      expect(q.answers.map((a) => [dict[a.text], a.good ? "✔" : "", dict[a.reply]])).toEqual(rows);
    }
  });

  it.each(docs)("$id: örnek kurulum kartsız ve soru ödülsüz, her tohumda kazanır", ({ id, doc }) => {
    for (const seed of SEEDS) {
      let r = start(id, seed);
      doc.referenceRun.forEach((step, i) => {
        r = go(buy(r, step), { type: "test" });
        expect(r.history.at(-1)!.survived, `${id} #${seed} dalga ${i + 1}: ${r.notice?.text}`).toBe(true);
        // Kart almadan sıradaki dalgaya geç
        if (r.phase !== "won") r = { ...r, phase: "build", waveIndex: r.waveIndex + 1, offer: [] };
      });
      expect(r.phase).toBe("won");
      expect(r.mods).toEqual(baseMods(scenarioById(id).cacheHit));
    }
  });

  it("belgede kaybeden kurulumlar söylenen dalgada kaybeder", () => {
    const losing: [string, number, Build][] = [
      ["tutorial", 2, { nginx: 1, python: 3, sqlite: 1 }],
      ["blog", 3, { nginx: 1, python: 3, sqlite: 1 }],
      ["blog", 4, { nginx: 1, python: 2, sqlite: 1, kafka: 1 }],
    ];
    for (const [id, wave, build] of losing) {
      const sc = scenarioById(id);
      const board = boardOf(id, build);
      const full = build.kafka
        ? go({ ...start(id), board }, { type: "connect", from: "python-1", to: "kafka-1" }, { type: "connect", from: "python-2", to: "kafka-1" }, { type: "connect", from: "kafka-1", to: "sqlite-1" }).board
        : board;
      for (const seed of SEEDS) expect(simulate(full, sc.waves[wave - 1], seed, baseMods(sc.cacheHit), { latencyGoalMs: sc.latencyGoalMs }).survived, `${id} ${JSON.stringify(build)}`).toBe(false);
    }
  });
});

describe("bölüme özel katalog", () => {
  it("bölümde satılmayan parça alınamaz, para gitmez", () => {
    for (const [id, kind] of [["tutorial", "go"], ["blog", "cdn"], ["url-shortener", "varnish"]] as const) {
      const r = start(id);
      const after = go(r, { type: "place", kind });
      expect(after.notice, id).toEqual({ tone: "error", text: "Bu bileşen katalogda yok." });
      expect([after.budget, after.board]).toEqual([r.budget, r.board]);
    }
  });
  it("ortak motorla oynanan her katalog giriş, sunucu ve veritabanı içerir; yalnız dönüştürülmüş bölümlerin kendi kataloğu var", () => {
    for (const s of [scenarioById("tutorial"), ...SCENARIOS]) {
      const roles = new Set(catalogOf(s).map((k) => SPECS[k].role));
      for (const role of ["lb", "app", "db"] as const) expect(!!s.level || roles.has(role), `${s.id} ${role}`).toBe(true);
      expect(catalogOf(s) !== SHOP, s.id).toBe(s.id in CLASSIC || !!s.level);
      expect(new Set(catalogOf(s)).size, s.id).toBe(catalogOf(s).length);
    }
  });
});

describe("Varnish", () => {
  const sc = scenarioById("blog");
  const plain = { ...sc.waves[2], event: undefined };
  const mods = baseMods(sc.cacheHit);
  const bare = forecast(boardOf("blog", { python: 1, sqlite: 1 }), plain, mods)!;
  const fronted = forecast(boardOf("blog", { varnish: 1, python: 1, sqlite: 1 }), plain, mods)!;
  it("okumaların yarısı sunucuya hiç gelmez, yazmaların hepsi gelir", () => {
    expect(fronted.dbReads).toBeCloseTo(bare.dbReads / 2, 0);
    expect(fronted.writeDemand).toBe(bare.writeDemand);
    expect(fronted.loads["python-1"].util).toBeLessThan(bare.loads["python-1"].util);
  });
  it("yeni sürüm sayfaların yarısını boşaltır, ısıtma kartı bunu önler; bot süzmez", () => {
    expect([edgeHitOf("varnish", mods), edgeHitOf("varnish", mods, -0.25)]).toEqual([0.5, 0.25]);
    const board = boardOf("blog", { varnish: 1, python: 1, sqlite: 1 });
    const cold = { ...plain, event: "coldCache" as const };
    expect(forecast(board, cold, mods)!.dbReads).toBeGreaterThan(fronted.dbReads);
    expect(forecast(board, cold, { ...mods, warm: true })!.dbReads).toBe(fronted.dbReads);
    const bots = { ...plain, event: "bots" as const };
    expect(forecast(board, bots, mods)!.botLoad).toBeCloseTo(plain.requests / plain.seconds * plain.spike * 0.35, 0);
  });
});

describe("dalga arası soru", () => {
  /** Blog'un ikinci dalgasını geçmiş, soru bekleyen koşu. */
  const asked = () => {
    const r = go(buy(start("blog"), { python: 1, sqlite: 1 }), { type: "test" });
    expect(r.phase).toBe("cards"); // ilk dalgadan sonra soru yok
    return go(buy({ ...r, phase: "build", waveIndex: 1, offer: [] }, { memcached: 1 }), { type: "test" });
  };
  const { answers } = checkpointAfter("blog", 1)!;
  const good = answers.findIndex((a) => a.good);
  it("doğru cevap bir kez ödül verir; sonra kartlar gelir", () => {
    const r = asked();
    expect(r.phase).toBe("question");
    const right = go(r, { type: "answer", choice: good });
    expect([right.budget - r.budget, right.earned - r.earned, right.phase]).toEqual([CHECKPOINT_REWARD, CHECKPOINT_REWARD, "question"]);
    expect(go(right, { type: "answer", choice: good })).toBe(right);
    const cards = go(right, { type: "continue" });
    expect([cards.phase, cards.offer]).toEqual(["cards", r.offer]);
    expect(go(cards, { type: "answer", choice: good })).toBe(cards);
  });
  it("yanlış cevap ödülü kaçırır ama oyunu durdurmaz; cevapsız da geçilir", () => {
    const r = asked();
    const wrong = go(r, { type: "answer", choice: (good + 1) % 3 });
    expect(wrong.budget).toBe(r.budget);
    expect(go(wrong, { type: "answer", choice: good })).toBe(wrong); // ikinci deneme yalnız öğrenmek için
    for (const x of [wrong, r]) expect(go(x, { type: "continue" }).phase).toBe("cards");
    expect(go(r, { type: "answer", choice: 9 })).toBe(r);
    expect(go(r, { type: "pick", card: r.offer[0] })).toBe(r); // kart, sorudan önce seçilemez
  });
  it("dil değişince soru aşaması korunur; yeniden oynayınca cevaplar sıfırlanır", () => {
    const r = go(asked(), { type: "answer", choice: good });
    const moved = go(newRun(1), { type: "restore", run: JSON.parse(JSON.stringify(r)) });
    expect([moved.phase, moved.answered, moved.budget]).toEqual(["question", { 1: good }, r.budget]);
    expect(go(moved, { type: "answer", choice: good })).toBe(moved);
    expect(go(moved, { type: "restart" }).answered).toEqual({});
  });
});
