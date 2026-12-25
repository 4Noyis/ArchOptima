import { describe, expect, it } from "vitest";
import { applyMods } from "../src/lib/game/cards";
import { type ComponentKind } from "../src/lib/game/components";
import { EVENTS } from "../src/lib/game/events";
import { LEVEL_ORDER } from "../src/lib/game/levels";
import { newRun, reduceRun, scenarioOf, type Action, type Run } from "../src/lib/game/run";
import { scenarioById, SCENARIOS, TIER_ORDER, URL_SHORTENER, type Wave } from "../src/lib/game/scenario";
import { baseMods, forecast } from "../src/lib/game/simulation";
import { autoplay, rewire } from "./autoplay";

const go = (r: Run, ...a: Action[]) => a.reduce(reduceRun, r);
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];

describe("senaryo kataloğu", () => {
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
      expect(inTier.length, t).toBeGreaterThanOrEqual(3);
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

describe("senaryo seçimi koşuya yansır", () => {
  it("başlatınca senaryonun bütçesi, önbellek isabeti ve dalgaları kullanılır", () => {
    const r = go(newRun(1), { type: "start", scenario: "weather-api" });
    expect(r.phase).toBe("build");
    expect(scenarioOf(r).title).toBe("Hava Durumu API'si");
    expect(r.budget).toBe(scenarioById("weather-api").budget);
    expect(r.mods.cacheHit).toBe(0.8);
  });
  it("yeniden oyna aynı senaryoyu baştan kurar; menü seçim ekranına döner ve senaryoyu hatırlar", () => {
    let r = go(newRun(3, "3d"), { type: "start", scenario: "chat" }, { type: "place", kind: "node" });
    r = go(r, { type: "restart" });
    expect(r).toEqual({ ...newRun(3, "3d", "chat"), phase: "build" });
    r = go(r, { type: "menu" });
    expect(r.phase).toBe("select");
    expect(r.scenario).toBe("chat");
    expect(r.view).toBe("3d");
  });
  it("bilinmeyen senaryo kimliği URL kısaltıcıya düşer", () => {
    expect(scenarioById("yok").id).toBe("url-shortener");
  });
  it("gecikme hedefi senaryodan gelir: aynı tahta sıkı hedefte kaybeder", () => {
    const build = (id: string) => rewire(go(newRun(1, "2d", id), { type: "start" }, { type: "place", kind: "node" }, { type: "place", kind: "sqlite" }));
    const wave: Wave = { ...scenarioById("autocomplete").waves[0], event: undefined, requests: 250 };
    const relaxed = build("blog");
    const strict = build("autocomplete");
    expect(forecast(relaxed.board, wave, relaxed.mods, 600)!.survived).toBe(true);
    expect(forecast(strict.board, wave, strict.mods, 200)!.survived).toBe(false);
  });
  it("önbellek ısıtma kartı yüksek isabetli senaryoda isabeti düşürmez", () => {
    expect(applyMods(baseMods(0.85), "cacheWarm").cacheHit).toBeCloseTo(0.95);
    expect(applyMods(baseMods(0.4), "cacheWarm").cacheHit).toBeCloseTo(0.8);
    expect(applyMods(baseMods(), "cacheWarm").warm).toBe(true);
  });
});

describe("yeni olaylar", () => {
  const board = (...kinds: Exclude<ComponentKind, "client">[]) => rewire(go({ ...go(newRun(1), { type: "start" }), budget: 1000 }, ...kinds.map((kind): Action => ({ type: "place", kind })))).board;
  const at = (event: Wave["event"]): Wave => ({ requests: 300, seconds: 10, readShare: 0.8, spike: 1, label: "t", reward: 0, event });
  it("GC duraklaması yalnız Node.js'i yavaşlatır", () => {
    const b = board("haproxy", "node", "go", "postgres");
    const calm = forecast(b, at(undefined), baseMods())!;
    const gc = forecast(b, at("gcPause"), baseMods())!;
    expect(gc.loads["node-1"].capacity).toBeLessThan(calm.loads["node-1"].capacity);
    expect(gc.loads["go-1"].capacity).toBe(calm.loads["go-1"].capacity);
    expect(gc.latencyMs).toBeGreaterThan(calm.latencyMs);
  });
  it("veritabanı yedeği veritabanı doluluğunu, gürültülü komşu sunucu doluluğunu artırır", () => {
    const b = board("haproxy", "go", "go", "postgres");
    const calm = forecast(b, at(undefined), baseMods())!;
    expect(forecast(b, at("dbBackup"), baseMods())!.loads["postgres-1"].util).toBeGreaterThan(calm.loads["postgres-1"].util);
    expect(forecast(b, at("noisyNeighbor"), baseMods())!.loads["go-1"].util).toBeGreaterThan(calm.loads["go-1"].util);
  });
  it("bölgeler arası gecikme her isteğe sabit süre ekler", () => {
    const b = board("haproxy", "go", "go", "postgres");
    expect(forecast(b, at("regionLag"), baseMods())!.latencyMs - forecast(b, at(undefined), baseMods())!.latencyMs).toBe(60);
  });
});

describe("denge: kazanılabilirlik ve artan zorluk (otomatik oyuncular, 8 tohum)", () => {
  const results = SCENARIOS.map((s) => ({
    s,
    smart: SEEDS.filter((seed) => autoplay(s.id, seed).won).length,
    naive: SEEDS.filter((seed) => autoplay(s.id, seed, true).won).length,
  }));
  it("tahmine bakıp kartları düşünerek seçen oyuncu her senaryoyu çoğu tohumda kazanır", () => {
    for (const r of results) expect(r.smart, r.s.id).toBeGreaterThanOrEqual(7);
  });
  it("kartı rastgele (ilk sunulanı) seçen oyuncunun başarısı kademe ilerledikçe düşer", () => {
    const avg = TIER_ORDER.map((t) => {
      const inTier = results.filter((r) => r.s.tier === t);
      return inTier.reduce((a, r) => a + r.naive, 0) / inTier.length;
    });
    avg.slice(1).forEach((v, i) => expect(v, `${TIER_ORDER[i + 1]} < ${TIER_ORDER[i]}`).toBeLessThan(avg[i]));
    expect(results[0].naive).toBe(SEEDS.length); // ilk senaryo herkes için kazanılabilir
  });
});
