import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { wholeRate } from "@/components/game/levelInfo";
import { cardOffer, type CardId } from "@/lib/game/cards";
import { analyze } from "@/lib/game/board";
import { SPECS, type ComponentKind } from "@/lib/game/components";
import { eventEffect } from "@/lib/game/events";
import { starsOf } from "@/lib/game/levels/stars";
import type { Build, Sym } from "@/lib/game/levels/types";
import { level as built } from "@/lib/game/levels/weather-api";
import { newRun, reduceRun, type Action } from "@/lib/game/run";
import { baseMods, simulate } from "@/lib/game/simulation";
import { boardOf, designOf, playRun, SEEDS } from "./kit";

/** Beklenen sayılar elle hesaplandı: docs/arena/README.md → "How the numbers work". */
const level = built!;
const { data } = level;
const GO = SPECS.go.capacity!;

/** Tasarım belgesindeki semboller: verilen dalga ve tahta için saniyelik yükler. */
function sym(wave: number, build: Build, { dial = "60s", cards = [] as string[] } = {}): Sym {
  const w = data.waves[wave - 1];
  const fx = eventEffect(w.event);
  const n: Sym["n"] = (kind) => build[kind] ?? 0;
  const U = (w.requests / 10) * w.spike;
  const bots = U * fx.botExtra;
  const B = bots * (1 - (n("cdn") ? SPECS.cdn.botFilter! : n("nginx") ? SPECS.nginx.botFilter! : 0));
  const hit = n("redis") ? data.cacheHit + fx.cacheHitDelta + (fx.hotKey ? 0.15 : 0) : 0;
  const edge = n("cdn") ? data.edgeShare * data.cacheHit : 0;
  return { wave, event: w.event, U, B, P: U + B, RAW: U + bots, r: w.readShare, w: 1 - w.readShare, hit, edge, n, x: () => 0, job: (v) => v, dial, card: (id) => cards.includes(id) };
}
const model = (...args: Parameters<typeof sym>) => data.model(sym(...args));
/** Bu dalgada tutmayan kuralların sırası. */
const broken = (...args: Parameters<typeof sym>) => data.rules.flatMap((x, i) => ((x.wave === 0 || x.wave === args[0]) && !x.ok(sym(...args)) ? [i] : []));

const START: Build = { go: 1, sqlite: 1 };
const EDGE: Build = { ...START, cdn: 1 };
const FULL: Build = { ...EDGE, redis: 1 };

describe("Hava Durumu API'si: yük", () => {
  it("örnek koşuda sunucuya belgedeki kadar istek varır", () => {
    const app = [START, EDGE, FULL, FULL, FULL].map((b, i) => model(i + 1, b).app!);
    [15, 10.43, 17.76, 33.14, 30.91].forEach((x, i) => expect(app[i], `dalga ${i + 1}`).toBeCloseTo(x, 1));
  });
  it("Varnish okumaların yarısını, CDN daha çoğunu durdurur; replika sunucunun yükünü azaltmaz", () => {
    // 3. dalga: 57,5 istek, %96 okuma
    expect(model(3, { ...START, varnish: 1 }).app).toBeCloseTo(57.5 * (1 - 0.96 * 0.5), 2);
    expect(model(3, EDGE).app).toBeCloseTo(57.5 * (1 - 0.96 * 0.72), 2);
    expect(model(3, { go: 1, mysql: 1, replica: 1 }).app).toBeCloseTo(57.5, 2);
  });
  it("Redis yalnız veritabanı okumalarını azaltır", () => {
    // 3. dalga: saniyede 57,5 × 0,96 = 55,2 okuma; CDN'den %28'i, Redis'ten onun %20'si geçer
    expect(model(3, EDGE).db!.reads).toBeCloseTo(15.456, 3);
    expect(model(3, FULL).db!.reads).toBeCloseTo(3.0912, 3);
    expect(model(3, FULL).db!.writes).toBeCloseTo(2.3, 5);
  });
  it("CDN ve Varnish yazmaları azaltmaz: hepsi veritabanına iner", () => {
    // 3. dalga: saniyede 57,5 × 0,04 = 2,3 yazma
    for (const build of [START, EDGE, FULL, { ...START, varnish: 1 }]) expect(model(3, build).db!.writes).toBeCloseTo(2.3, 5);
  });
});

describe("Hava Durumu API'si: uzak bölge (1. dalga)", () => {
  it("+60 ms yalnız CDN'in yanıtlamadığı isteklere eklenir; Varnish yolu kısaltmaz", () => {
    const wave = { ...data.waves[0], label: "", seconds: 10 };
    const added = (build: Build) => {
      const at = (event: typeof wave.event | undefined) => simulate(boardOf("weather-api", build), { ...wave, event: event! }, 1, { ...baseMods(data.cacheHit), edgeShare: data.edgeShare, dial: "60s" }, { exact: true }).latencyMs;
      return at("regionLag") - at(undefined);
    };
    expect(Math.abs(added(START) - 60)).toBeLessThanOrEqual(1);
    expect(Math.abs(added({ ...START, varnish: 1 }) - 60)).toBeLessThanOrEqual(1);
    expect(Math.abs(added(EDGE) - 60 * (1 - 0.95 * 0.72))).toBeLessThanOrEqual(1); // 19 ms
  });
});

describe("Hava Durumu API'si: ayar", () => {
  const dial = level.dial!;
  it("süre uzadıkça sunucuya daha az istek iner", () => {
    // 2. dalga: 33 istek, %95 okuma, %80'i saklanabilir
    const app = dial.options.map((o) => model(2, EDGE, { dial: o.id }).app!);
    expect(app[0]).toBeCloseTo(33 * (1 - 0.95 * 0.8 * 0.4), 2);
    expect(app[1]).toBeCloseTo(33 * (1 - 0.95 * 0.8 * 0.9), 2);
    expect(app[2]).toBeCloseTo(33 * (1 - 0.95 * 0.8), 2);
  });
  it("başlangıçtaki 10 saniye 3. dalgada tek sunucuyu taşırır, 60 saniye taşırmaz", () => {
    const capacity = GO * eventEffect("noisyNeighbor").appCapMult;
    expect(dial.initial).toBe("10s");
    expect(model(3, FULL, { dial: dial.initial }).app).toBeGreaterThan(capacity);
    expect(model(3, FULL, { dial: "60s" }).app! / capacity).toBeCloseTo(0.46, 2);
  });
  it("CDN yokken ayarın etkisi yoktur", () => {
    for (const o of dial.options) expect(model(3, START, { dial: o.id })).toEqual(model(3, START));
  });
  it("seçeneklerin yazdığı yüzdeler modeldekiyle aynıdır", () => {
    const share = (id: string) => Math.round(((1 - model(1, EDGE, { dial: id }).app! / 15) / (0.95 * 0.8)) * 100);
    expect(dial.options.map((o) => share(o.id))).toEqual([40, 90, 100]);
    expect(dial.options[0].effect).toContain("%40");
    expect(dial.options[1].effect).toContain("%90");
    expect(dial.options[2].effect).toContain("hepsini");
  });
});

describe("Hava Durumu API'si: kural", () => {
  it("bir saatlik saklama fırtına uyarısından (3. dalga) sona kadar her dalgayı kaybettirir", () => {
    expect([1, 2, 3, 4, 5].map((w) => broken(w, FULL, { dial: "1h" }).length)).toEqual([0, 0, 1, 1, 1]);
    for (const w of [3, 4, 5]) expect(level.rules[broken(w, FULL, { dial: "1h" })[0]].damage).toBe("late");
  });
  it("kısa sürede ya da CDN'siz tahtada kural bozulmaz", () => {
    expect(broken(3, FULL, { dial: "10s" })).toEqual([]);
    expect(broken(3, FULL, { dial: "60s" })).toEqual([]);
    expect(broken(3, START, { dial: "1h" })).toEqual([]);
  });
});

describe("Hava Durumu API'si: kart ve yıldız", () => {
  const cards = ["stale"];
  it("\"Yenilerken eskisini göster\" CDN'in kaçırdığını yarıya indirir", () => {
    // 10 saniyede pay %40'tan %70'e çıkar: 3. dalgada 57,5 · (1 − 0,96 · 0,8 · 0,7)
    expect(model(3, EDGE, { dial: "10s", cards }).app).toBeCloseTo(26.59, 1);
    expect(model(3, START, { cards })).toEqual(model(3, START));
  });
  it("kart soğuk önbelleğin 25 puanlık kaybının yarısını geri verir, başka dalgada vermez", () => {
    const miss = (wave: number, c: string[]) => {
      const m = model(wave, FULL, { cards: c });
      return m.db!.reads / m.parts!.redis!;
    };
    expect(miss(2, [])).toBeCloseTo(0.45, 5);
    expect(miss(2, cards)).toBeCloseTo(0.325, 5);
    expect(miss(3, cards)).toBeCloseTo(miss(3, []), 5);
  });
  it("kart CDN ister", () => expect(level.cards.map((c) => [c.id, c.needs])).toEqual([["stale", ["cdn"]]]));
  // Bölüm kartlarını sunan motor bu dala birleşince çalışır.
  it.runIf(fs.existsSync("src/lib/game/levels/engine.ts"))("kart yalnız CDN tahtadayken sunulur ve ikinci kez gelmez", () => {
    const offers = (kinds: ComponentKind[], picked: string[] = []) => {
      const start = { ...reduceRun(newRun(1), { type: "start", scenario: "weather-api" }), budget: 1000 };
      const { board } = kinds.reduce((run, kind) => reduceRun(run, { type: "place", kind }), start);
      return [1, 2, 3, 4, 5, 6, 7, 8].flatMap((seed) => [0, 1, 2, 3].map((wave) => (cardOffer(board, picked as CardId[], wave, seed) as string[]).includes("stale")));
    };
    expect(offers(["go", "sqlite", "redis"])).not.toContain(true);
    expect(offers(["go", "sqlite", "redis", "cdn"])).not.toContain(false);
    expect(offers(["go", "sqlite", "cdn"], ["stale"])).not.toContain(true);
  });
  it("üçüncü yıldız tek uygulama sunucusu ister", () => {
    const ok = (build: Build) => level.stars.third.ok({ spent: 0, history: [], rightAnswers: 0, cards: [], dial: "60s", n: (k) => build[k] ?? 0 });
    expect([FULL, { node: 1 }, { go: 2 }, { go: 1, node: 1 }].map(ok)).toEqual([true, true, false, false]);
  });
});

it("Hava Durumu API'si: tek sunuculu örnek kurulum, 60 saniyeyle ve her tohumda üç yıldız alır", () => {
  for (const seed of SEEDS) {
    const { run } = playRun("weather-api", designOf("weather-api").run, seed).at(-1)!;
    expect([run.dial, run.spent, starsOf(run)]).toEqual(["60s", 130, [true, true, true]]);
  }
});

describe("Hava Durumu API'si: bağlanmamış parça", () => {
  const start = { ...reduceRun(newRun(1), { type: "start", scenario: "weather-api" }), budget: 1000 };
  const play = (...actions: Action[]) => ({ ...actions.reduce((r, a) => reduceRun(r, a), start), phase: "won" as const });
  const go: Action[] = [{ type: "place", kind: "go" }, { type: "place", kind: "sqlite" }, { type: "connect", from: "client", to: "go-1" }, { type: "connect", from: "go-1", to: "sqlite-1" }];
  const spare: Action = { type: "place", kind: "node" };
  it("bağlanmamış Node.js üçüncü yıldızı götürmez, bağlı ikinci sunucu götürür", () => {
    const idle = play(spare, ...go);
    expect(analyze(idle.board).idle).toEqual(["node-1"]);
    expect(starsOf(idle)?.[2]).toBe(true);
    const both = play(spare, { type: "place", kind: "nginx" }, ...go.slice(0, 2), { type: "connect", from: "client", to: "nginx-1" }, { type: "connect", from: "nginx-1", to: "node-1" }, { type: "connect", from: "nginx-1", to: "go-1" }, { type: "connect", from: "node-1", to: "sqlite-1" }, { type: "connect", from: "go-1", to: "sqlite-1" });
    expect(analyze(both.board).idle).toEqual([]);
    expect(starsOf(both)?.[2]).toBe(false);
  });
});

describe("Hava Durumu API'si: metindeki sayılar", () => {
  const peak = (wave: number) => wholeRate((data.waves[wave - 1].requests / 10) * data.waves[wave - 1].spike);
  it("giriş ve ara soru, dalga verisindeki sayıları söyler", () => {
    const intro = level.story.intro.map((l) => l.text).join(" ");
    for (const part of [`saniyede ${peak(5)} istek`, `$${data.budget}`, `${data.waves.length} dalga`, `${data.latencyGoalMs} ms`]) expect(intro).toContain(part);
    expect(level.story.checkpoints![0].answers[2].reply).toContain(`3. dalgada saniyede ${peak(3)} istek`);
  });
});
